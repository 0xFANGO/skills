#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadProject, resolveVideoPath, saveProject } from './editor-project.mjs';

import { waveform } from './editor-waveform.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const uiDir = join(scriptDir, '../editor');
const staticFiles = new Set(['index.html', 'editor.js', 'editor.css']);
const jobsConfig = new Map([
  ['check', ['--check']],
  ['frame', ['--frame', 'frame.png']],
  ['sheet', ['--sheet', 'contact-sheet.jpg']],
  ['audio', ['--audio-preview', 'audio-preview.mp3']],
  ['render', ['--render', 'final.mp4']],
]);
const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime',
  '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.srt': 'application/x-subrip; charset=utf-8',
};
const requestLimit = 8 * 1024 * 1024;
const logLimit = 16384;
const httpError = (status, message) => Object.assign(new Error(message), { status });

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readJson(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    throw httpError(415, '请用 application/json 提交工程。');
  }
  let size = 0;
  const chunks = [];
  if (Number(req.headers['content-length']) > requestLimit) throw httpError(413, '工程数据超过 8 MB。');
  for await (const chunk of req) {
    size += chunk.length;
    if (size > requestLimit) throw httpError(413, '工程数据超过 8 MB。');
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch { /* Send the same validation message for malformed JSON and non-object bodies. */ }
  throw httpError(400, '需要有效的 JSON 对象。');
}

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!match || (!match[1] && !match[2]) || size === 0) return null;
  const first = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const last = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return Number.isSafeInteger(first) && first < size && first <= last ? { start: first, end: last } : null;
}

async function sendFile(req, res, file, sourceMedia = false) {
  let info;
  try { info = await stat(file); } catch (err) {
    if (err.code === 'ENOENT') throw httpError(404, '找不到文件。');
    throw err;
  }
  if (!info.isFile()) throw httpError(404, '找不到文件。');
  const ext = extname(file).toLowerCase();
  const type = (!sourceMedia || ['.mp4', '.mov', '.webm', '.m4v', '.mkv'].includes(ext)) && mimeTypes[ext];
  const headers = { 'Content-Type': type || 'application/octet-stream', 'Accept-Ranges': 'bytes' };
  const range = req.headers.range && byteRange(req.headers.range, info.size);
  if (req.headers.range && !range) {
    res.writeHead(416, { ...headers, 'Content-Range': `bytes */${info.size}` });
    res.end();
    return;
  }
  if (range) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${info.size}`;
  headers['Content-Length'] = range ? range.end - range.start + 1 : info.size;
  res.writeHead(range ? 206 : 200, headers);
  if (req.method === 'HEAD' || !info.size) res.end();
  else await pipeline(createReadStream(file, range || {}), res);
}

async function hasContent(file) {
  if (!file) return false;
  try { const info = await stat(file); return info.isFile() && info.size > 0; }
  catch (err) { if (err.code === 'ENOENT') return false; throw err; }
}

export async function startEditor(episodePath, { port = 0, composeScript = join(scriptDir, 'compose.mjs') } = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('端口必须在 0–65535 之间。');
  const episode = resolve(episodePath);
  await loadProject(episode);
  const jobs = new Map();
  let busy = false;
  let worker = null;
  let url;
  let wave;
  const controller = new AbortController();

  // Check the revision both before and after compose: an agent/CLI can edit outside this server.
  async function run(job, at) {
    const [flag, filename] = jobsConfig.get(job.action);
    const args = [composeScript, episode, flag];
    const addLog = text => { job.log = (job.log + text).slice(-logLimit); };
    try {
      if (filename) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const dir = join(dirname(episode), 'editor-exports', stamp + '-' + job.id);
        await mkdir(dir, { recursive: true });
        job.path = join(dir, filename);
        args.push(job.path);
      }
      if (job.action === 'frame') args.push('--at', String(at));
      await new Promise((done, fail) => {
        worker = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
        for (const stream of [worker.stdout, worker.stderr]) {
          stream.setEncoding('utf8');
          stream.on('data', addLog);
        }
        worker.once('error', fail);
        worker.once('close', (code, signal) => {
          if (code === 0) done();
          else fail(new Error('合成器退出 (' + (signal || code) + ')。'));
        });
      });
      if ((await loadProject(episode)).revision !== job.revision) {
        throw new Error('工作期间工程已由其他程序修改。请重新载入并再试。');
      }
      if (filename) {
        if (!(await hasContent(job.path))) {
          throw new Error(job.action === 'audio' ? '未生成试听文件。请检查混音是否启用及音频库设置。' : '合成器未生成预期文件。');
        }
        const base = '/api/jobs/' + job.id + '/';
        job.url = base + filename;
        if (job.action === 'render') {
          const srt = join(dirname(job.path), 'final.srt');
          if (await hasContent(srt)) {
            job.srtPath = srt;
            job.srtUrl = base + 'final.srt';
          }
        }
      }
      job.state = 'done';
    } catch (err) {
      addLog('\n' + err.message);
      job.state = 'error';
      delete job.path;
    } finally {
      busy = false;
      worker = null;
    }
  }

  const server = createServer(async (req, res) => {
    try {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
      if (req.headers.host !== new URL(url).host || (req.headers.origin && req.headers.origin !== url)) {
        throw httpError(403, '只接受本机编辑器发起的请求。');
      }
      const { pathname } = new URL(req.url, url);
      const reading = req.method === 'GET' || req.method === 'HEAD';
      if (reading && pathname === '/media/source') return await sendFile(req, res, await resolveVideoPath(episode), true);
      if (reading && pathname === '/api/waveform') {
        const project = await loadProject(episode);
        if (!project.hasAudio) return sendJson(res, 200, []);
        const file = await resolveVideoPath(episode);
        const info = await stat(file);
        const key = JSON.stringify([file, info.mtimeMs, info.size, project.duration]);
        if (wave?.key !== key) wave = { key, result: waveform(file, project.duration, { signal: controller.signal }) };
        try { return sendJson(res, 200, await wave.result); }
        catch (error) { if (wave?.key === key) wave = null; throw error; }
      }
      if (reading && pathname === '/api/jobs') {
        const recent = new Map();
        let latest;
        for (const task of jobs.values()) {
          if (task.state === 'done' && task.url) {
            const { log, ...artifact } = task;
            recent.set(task.action, artifact);
          }
          latest = task;
        }
        return sendJson(res, 200, { latest, artifacts: [...recent.values()] });
      }
      if (reading && pathname === '/api/project') return sendJson(res, 200, await loadProject(episode));
      if (req.method === 'PUT' && pathname === '/api/project') {
        const body = await readJson(req);
        if (busy) throw httpError(409, '另一项保存或渲染进行中，请稍后重试。');
        busy = true;
        try { return sendJson(res, 200, await saveProject(episode, body)); }
        finally { busy = false; }
      }
      if (req.method === 'POST' && pathname === '/api/jobs') {
        const { action, revision, at } = await readJson(req);
        if (!jobsConfig.has(action)) throw httpError(400, '未知任务。');
        if (busy) throw httpError(409, '另一项保存或渲染进行中，请稍后重试。');
        busy = true;
        try {
          const current = await loadProject(episode);
          if (revision !== current.revision) throw httpError(409, '工程版本已更新。请重新载入。');
          if (action === 'frame' && (!Number.isFinite(at) || at < 0 || at >= current.duration)) {
            throw httpError(400, '预览时间超出工程时长。');
          }
          const job = { id: randomUUID(), revision, action, ...(action === 'frame' ? { at } : {}), state: 'running', log: '' };
          jobs.set(job.id, job);
          void run(job, at);
          return sendJson(res, 202, { id: job.id });
        } catch (err) {
          busy = false;
          throw err;
        }
      }
      if (reading && pathname.startsWith('/api/jobs/')) {
        const id = pathname.split('/')[3];
        const job = jobs.get(id);
        if (!job) throw httpError(404, '找不到任务。');
        if (pathname === '/api/jobs/' + id) return sendJson(res, 200, job);
        if (job.state === 'done' && pathname === job.url) return await sendFile(req, res, job.path);
        if (job.state === 'done' && pathname === job.srtUrl) return await sendFile(req, res, job.srtPath);
      }
      const asset = pathname === '/' || pathname === '/editor/' ? 'index.html' : pathname.replace(/^\/(editor\/)?/, '');
      if (reading && staticFiles.has(asset)) return await sendFile(req, res, join(uiDir, asset));
      throw httpError(404, '找不到此页面。');
    } catch (err) {
      if (!res.headersSent && !res.destroyed) sendJson(res, err.status || err.statusCode || 500, { error: err.message });
      else if (!res.destroyed) res.destroy();
    }
  });
  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', done);
  });
  url = 'http://127.0.0.1:' + server.address().port;
  async function close() {
    controller.abort();
    if (worker?.pid) {
      try {
        if (process.platform === 'win32') worker.kill();
        else process.kill(-worker.pid, 'SIGTERM');
      } catch (err) { if (err.code !== 'ESRCH') throw err; }
    }
    await new Promise(done => { server.close(done); server.closeAllConnections(); });
  }
  return { server, url, close };
}

export async function launchEditor(episode, options) {
  const editor = await startEditor(episode, options);
  console.log('Fango Cut · ' + basename(episode) + '\n' + editor.url);
  const shutdown = () => { void editor.close(); };
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, shutdown);
  editor.server.once('close', () => {
    for (const signal of ['SIGINT', 'SIGTERM']) process.removeListener(signal, shutdown);
  });
  return editor;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [episode, flag, port, ...extra] = process.argv.slice(2);
  if (!episode || episode.startsWith('--') || extra.length || (flag && (flag !== '--port' || !/^\d+$/.test(port)))) {
    console.error('Usage: node editor-server.mjs <episode.json> [--port <0–65535>]');
    process.exitCode = 1;
  } else {
    try {
      await launchEditor(episode, { port: port ? Number(port) : 0 });
    } catch (err) {
      console.error(err.message);
      process.exitCode = 1;
    }
  }
}

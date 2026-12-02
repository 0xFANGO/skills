#!/usr/bin/env node
import { readProjectAudioLibrary } from './editor-audio-library.mjs';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { constants, createReadStream } from 'node:fs';
import { copyFile, lstat, mkdir, readdir, readFile, realpath, rename, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadProject, resolveProjectImage, resolvePreviewMedia, resolveVideoPath, saveProject } from './editor-project.mjs';
import { collectFontsCss, loadTheme, resolveDefaultThemeId, resolveOrientation } from './compose.mjs';
import { activeCutRanges, retimeCues } from './edit-cuts.mjs';
import { formatSrt, probeVideo } from './subtitles.mjs';
import { waveform } from './editor-waveform.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const uiDir = join(scriptDir, '../editor');
const staticFiles = new Set(['index.html', 'editor.js', 'editor.css', 'live-monitor.js', 'audio-picker.js', 'timeline-edit.js']);
const jobsConfig = new Map([
  ['check', ['--check']],
  ['frame', ['--frame', 'frame.png']],
  ['sheet', ['--sheet', 'contact-sheet.jpg']],
  ['audio', ['--audio-preview', 'audio-preview.mp3']],
  ['render', ['--render', 'final.mp4']],
]);
const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime',
  '.wav': 'audio/wav', '.flac': 'audio/flac', '.m4a': 'audio/mp4', '.aac': 'audio/aac',
  '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.aif': 'audio/aiff', '.aiff': 'audio/aiff',
  '.otf': 'font/otf', '.ttf': 'font/ttf',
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

// A receipt records identity and media metadata only. Files served after restart
// are always derived from the known export directory and fixed basenames.
const exportName = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-([a-f0-9-]{36})$/;
async function regularExport(root, dir, file) {
  const path = join(dir, file);
  try {
    if (!(await lstat(root)).isDirectory() || !(await lstat(dir)).isDirectory() || !(await lstat(path)).isFile()) return null;
    if (dirname(await realpath(path)) !== join(await realpath(root), basename(dir))) return null;
    return await stat(path);
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return null;
    throw err;
  }
}

function checkMovie(project, file, requireAudio) {
  let info;
  try { info = probeVideo(file); }
  catch { throw new Error('成片须包含可读取的视频轨。'); }
  const ranges = activeCutRanges(project.episode.scenes, project.subtitles, project.duration, project.fps);
  const duration = ranges ? ranges.reduce((sum, range) => sum + range.end - range.start, 0) : project.duration;
  if (requireAudio && !info.audio) throw new Error('成片缺少音轨，请传入包含声音的 MP4。');
  if (!Number.isFinite(info.duration) || Math.abs(info.duration - duration) > Math.max(0.05, 1 / project.fps)) {
    throw new Error(`成片时长 ${info.duration.toFixed(3)} 秒，与当前剪辑的 ${duration.toFixed(3)} 秒不符。`);
  }
  return { hasAudio: Boolean(info.audio), duration: info.duration };
}

export async function startEditor(episodePath, { port = 0, previewPath, composeScript = join(scriptDir, 'compose.mjs') } = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('端口必须在 0–65535 之间。');
  const episode = resolve(episodePath);
  const initial = await loadProject(episode);
  const exportRoot = join(dirname(episode), 'editor-exports');
  const jobs = new Map();
  let active = null;
  let waiting = null;
  let worker = null;
  let running;
  let superseded = false;
  let closing = false;
  let url;
  let wave;
  const controller = new AbortController();

  async function exportDir(id) {
    await mkdir(exportRoot, { recursive: true });
    if (!(await lstat(exportRoot)).isDirectory()) throw new Error('导出目录必须为本地目录。');
    const dir = join(exportRoot, new Date().toISOString().replace(/[:.]/g, '-') + '-' + id);
    await mkdir(dir);
    return dir;
  }

  async function finishMovie(job, project, importing = false) {
    const dir = dirname(job.path);
    const media = await regularExport(exportRoot, dir, 'final.mp4');
    if (!media?.size) throw new Error('合成器未生成有效成片。');
    Object.assign(job, checkMovie(project, job.path, importing || project.hasAudio));
    if ((await loadProject(episode)).revision !== job.revision) throw new Error('工程已修改，成片需要更新。');
    const srtPath = join(dir, 'final.srt');
    const base = '/api/jobs/' + job.id + '/';
    if ((await regularExport(exportRoot, dir, 'final.srt'))?.size) Object.assign(job, { srtPath, srtUrl: base + 'final.srt' });
    const receipt = { episode: basename(episode), revision: job.revision, bytes: media.size, mtime: media.mtimeMs };
    await writeFile(join(dir, '.receipt.tmp'), JSON.stringify(receipt), { flag: 'wx' });
    await rename(join(dir, '.receipt.tmp'), join(dir, 'receipt.json'));
    job.url = base + 'final.mp4';
  }

  async function restoreMovie(project) {
    let entries;
    try { entries = await readdir(exportRoot, { withFileTypes: true }); }
    catch (err) { if (err.code === 'ENOENT') return; throw err; }
    for (const name of entries.filter(e => e.isDirectory() && exportName.test(e.name)).map(e => e.name).sort().reverse()) {
      const dir = join(exportRoot, name);
      try {
        const receiptFile = await regularExport(exportRoot, dir, 'receipt.json');
        if (!receiptFile || receiptFile.size > 2048) continue;
        const receipt = JSON.parse(await readFile(join(dir, 'receipt.json'), 'utf8'));
        if (receipt.episode !== basename(episode) || receipt.revision !== project.revision) continue;
        const media = await regularExport(exportRoot, dir, 'final.mp4');
        if (!media || receipt.bytes !== media.size || receipt.mtime !== media.mtimeMs) continue;
        const id = exportName.exec(name)[1];
        const path = join(dir, 'final.mp4'), base = '/api/jobs/' + id + '/';
        const job = { id, revision: project.revision, action: 'render', state: 'done', log: '', path, url: base + 'final.mp4', ...checkMovie(project, path, project.hasAudio) };
        if ((await regularExport(exportRoot, dir, 'final.srt'))?.size) Object.assign(job, { srtUrl: base + 'final.srt', srtPath: join(dir, 'final.srt') });
        jobs.set(id, job);
        return;
      } catch { /* Ignore interrupted exports and receipts for replaced files. */ }
    }
  }

  function stopWorker() {
    if (!worker?.pid) return;
    try {
      if (process.platform === 'win32') worker.kill();
      else process.kill(-worker.pid, 'SIGTERM');
    } catch (err) { if (err.code !== 'ESRCH') throw err; }
  }

  function launch(job, project) {
    active = job;
    delete job.queued;
    superseded = false;
    running = run(job, project);
  }

  function available(revision) {
    return [...jobs.values()].reverse().find(j => j.action === 'render' && j.revision === revision && j.state === 'done');
  }

  function cancelStaleJobs(revision) {
    if (waiting && waiting.project.revision !== revision) {
      waiting.job.state = 'error';
      waiting.job.log = '此版修改已由更新的工程取代。';
      waiting = null;
    }
    if (active && active.revision !== revision && !superseded) {
      superseded = true;
      stopWorker();
    }
  }

  async function requestExport(project) {
    let done = available(project.revision);
    if (!done) {
      // Undo may return to a revision that was exported in a previous session.
      await restoreMovie(project);
      if ((await loadProject(episode)).revision !== project.revision || closing) {
        throw httpError(409, '工程版本已更新。请重新载入。');
      }
      done = available(project.revision);
    }
    cancelStaleJobs(project.revision);
    if (done) return done;
    if (!superseded && active?.action === 'render' && active.revision === project.revision) return active;
    if (waiting) return waiting.job;
    const job = { id: randomUUID(), revision: project.revision, action: 'render', queued: true, state: 'running', log: '' };
    jobs.set(job.id, job);
    waiting = { job, project };
    pump();
    return job;
  }

  function pump() {
    if (closing || active || !waiting) return;
    const next = waiting;
    waiting = null;
    launch(next.job, next.project);
  }

  // Check the revision both before and after compose: an agent/CLI can edit outside this server.
  async function run(job, project) {
    const [flag, filename] = jobsConfig.get(job.action);
    const args = [composeScript, episode, flag];
    const addLog = text => { job.log = (job.log + text).slice(-logLimit); };
    try {
      if (filename) {
        const dir = await exportDir(job.id);
        job.path = join(dir, filename);
        args.push(job.path);
      }
      if ((await loadProject(episode)).revision !== job.revision || closing || superseded) throw new Error('工程已更新。');
      if (job.action === 'frame') args.push('--at', String(job.at));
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
      if (superseded || (await loadProject(episode)).revision !== job.revision) throw new Error('工程已更新。');
      if (filename) {
        if (!(await hasContent(job.path))) {
          throw new Error(job.action === 'audio' ? '未生成试听文件。请检查混音是否启用及音频库设置。' : '合成器未生成预期文件。');
        }
        if (job.action === 'render') await finishMovie(job, project);
        else job.url = '/api/jobs/' + job.id + '/' + filename;
      }
      if (superseded || (await loadProject(episode)).revision !== job.revision) throw new Error('工程已更新。');
      job.state = 'done';
    } catch (err) {
      addLog('\n' + (superseded ? '此版修改已由更新的工程取代。' : err.message));
      delete job.url;
      delete job.srtUrl;
      job.state = 'error';
      delete job.path;
    } finally {
      active = null;
      worker = null;
      pump();
    }
  }

  if (previewPath) {
    const file = resolve(previewPath);
    if (extname(file).toLowerCase() !== '.mp4') throw new Error('请提供 MP4 格式的成片。');
    checkMovie(initial, file, true);
    const job = { id: randomUUID(), revision: initial.revision, action: 'render', state: 'done', log: '' };
    const dir = await exportDir(job.id);
    job.path = join(dir, 'final.mp4');
    await copyFile(file, job.path, constants.COPYFILE_FICLONE);
    const cues = initial.subtitles.filter(cue => cue.omitted !== true);
    const ranges = activeCutRanges(initial.episode.scenes, initial.subtitles, initial.duration, initial.fps);
    const srt = formatSrt(ranges ? retimeCues(cues, ranges) : cues);
    if (srt.trim()) await writeFile(join(dir, 'final.srt'), srt);
    await finishMovie(job, initial, true);
    jobs.set(job.id, job);
  } else await restoreMovie(initial);

  const themePack = loadTheme(resolveDefaultThemeId(initial.episode, resolveOrientation(initial.episode)));
  const templatesDir = join(scriptDir, '../templates');
  const previewResources = new Map([
    ['/preview/scenes.js', join(themePack.themeDir, 'scenes.js')],
    ['/themes/framed-ip/scenes.js', join(scriptDir, '../themes/framed-ip/scenes.js')],
    ['/preview/image-layers.mjs', join(scriptDir, 'image-layers.mjs')],
    ['/preview/opening-card.js', join(templatesDir, 'opening-card.js')],
    ['/preview/theme.css', join(themePack.themeDir, 'theme.css')],
    ['/preview/float-visual.css', join(templatesDir, 'float-visual.css')],
  ]);
  let stageHtml;
  async function previewStage() {
    const html = await readFile(join(templatesDir, 'editorial-stage.html'), 'utf8');
    const css = collectFontsCss(null, file => {
      const url = '/preview/font/' + createHash('sha256').update(file).digest('hex');
      previewResources.set(url, file);
      return url;
    });
    return html.replace('/* FANGO_FONTS */', () => css).replace('/* FANGO_THEME */', () => themePack.themeCss);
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
      if (reading && pathname === '/preview/stage.html') {
        stageHtml ??= await previewStage();
        res.setHeader('Content-Security-Policy', "frame-ancestors 'self'");
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(req.method === 'HEAD' ? undefined : stageHtml);
      }
      if (reading && previewResources.has(pathname)) return await sendFile(req, res, previewResources.get(pathname));
      if (reading && pathname.startsWith('/media/preview/')) {
        const path = resolvePreviewMedia(episode, pathname);
        res.setHeader('Cache-Control', 'private, max-age=3600');
        return await sendFile(req, res, path);
      }
      if (reading && pathname === '/api/audio-library') return sendJson(res, 200, readProjectAudioLibrary(episode).listing);
      if (reading && pathname.startsWith('/media/library/')) {
        const file = readProjectAudioLibrary(episode).media.get(pathname);
        if (!file) throw httpError(404, '找不到这个音频素材。');
        res.setHeader('Cache-Control', 'private, max-age=3600');
        return await sendFile(req, res, file);
      }
      if (reading && pathname === '/editor-audio.mjs') return await sendFile(req, res, join(scriptDir, 'editor-audio.mjs'));
      if (reading && pathname === '/edit-cuts.mjs') return await sendFile(req, res, join(scriptDir, 'edit-cuts.mjs'));
      if (reading && pathname === '/media/source') return await sendFile(req, res, await resolveVideoPath(episode), true);
      if (reading && pathname.startsWith('/media/image/')) {
        const path = resolveProjectImage(episode, pathname);
        // The theme recreates image nodes while animating. A versioned URL
        // lets the browser reuse the decoded asset across frames.
        res.setHeader('Cache-Control', 'private, max-age=3600');
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
        return await sendFile(req, res, path);
      }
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
        const revision = (await loadProject(episode)).revision;
        const preview = available(revision) || null;
        return sendJson(res, 200, { latest, artifacts: [...recent.values()], preview });
      }
      if (reading && pathname === '/api/project') return sendJson(res, 200, await loadProject(episode));
      if (req.method === 'PUT' && pathname === '/api/project') {
        const body = await readJson(req);
        const saved = await saveProject(episode, body);
        if (saved.revision !== body.revision) cancelStaleJobs(saved.revision);
        return sendJson(res, 200, saved);
      }
      if (req.method === 'POST' && pathname === '/api/jobs') {
        const { action, revision, at } = await readJson(req);
        if (!jobsConfig.has(action)) throw httpError(400, '未知任务。');
        const current = await loadProject(episode);
        if (revision !== current.revision) throw httpError(409, '工程版本已更新。请重新载入。');
        if (action === 'render') return sendJson(res, 202, { id: (await requestExport(current)).id });
        if (action === 'frame' && (!Number.isFinite(at) || at < 0 || at >= current.duration)) {
          throw httpError(400, '预览时间超出工程时长。');
        }
        if (active) throw httpError(409, '另一项渲染进行中，请稍后重试。');
        const job = { id: randomUUID(), revision, action, ...(action === 'frame' ? { at } : {}), state: 'running', log: '' };
        jobs.set(job.id, job);
        launch(job, current);
        return sendJson(res, 202, { id: job.id });
      }
      if (reading && pathname.startsWith('/api/jobs/')) {
        const id = pathname.split('/')[3];
        const job = jobs.get(id);
        if (!job) throw httpError(404, '找不到任务。');
        if (pathname === '/api/jobs/' + id) return sendJson(res, 200, job);
        const output = pathname === job.url ? job.path : pathname === job.srtUrl ? job.srtPath : null;
        if (job.state === 'done' && output && await regularExport(exportRoot, dirname(output), basename(output))) {
          return await sendFile(req, res, output);
        }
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
    closing = true;
    controller.abort();
    stopWorker();
    await Promise.all([running, new Promise(done => { server.close(done); server.closeAllConnections(); })]);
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
  try {
    const [episode, ...flags] = process.argv.slice(2);
    const options = {};
    if (!episode || episode.startsWith('--')) throw new Error('缺少工程路径。');
    for (let i = 0; i < flags.length; i += 2) {
      const value = flags[i + 1];
      if (!value || value.startsWith('--')) throw new Error('参数缺少值。');
      if (flags[i] === '--port' && /^\d+$/.test(value)) options.port = Number(value);
      else if (flags[i] === '--preview') options.previewPath = value;
      else throw new Error('未知参数。');
    }
    await launchEditor(episode, options);
  } catch (err) {
    console.error(err.message + '\nUsage: node editor-server.mjs <episode.json> [--preview <finished.mp4>] [--port <0–65535>]');
    process.exitCode = 1;
  }
}

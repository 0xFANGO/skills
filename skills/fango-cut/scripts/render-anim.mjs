#!/usr/bin/env node
// Render theme demos with HyperFrames and tile labelled snapshots for review.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inspectHtml, packageHtml, sourceStage } from './html-source.mjs';
import { renderProject, snapshotProject, writeProject } from './hyperframes.mjs';

const scripts = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const get = (flag, fallback) => args.includes(flag) ? args[args.indexOf(flag) + 1] : fallback;
const positive = (flag, fallback, integer = false) => {
  const value = Number(get(flag, fallback));
  if (!Number.isFinite(value) || value <= 0 || (integer && !Number.isInteger(value))) throw new Error('Invalid ' + flag);
  return value;
};
if (!args[0] || !fs.statSync(args[0], { throwIfNoEntry: false })?.isFile()) {
  throw new Error('Usage: node render-anim.mjs <demo.html> [--out out.mp4] [--gif out.gif] [--strip strip.jpg] [--project dir]');
}
const input = path.resolve(args[0]);
const width = positive('--width', 1080, true), height = positive('--height', 1920, true);
const fps = positive('--fps', 30), gifFps = positive('--gif-fps', 12);
const gifWidth = positive('--gif-width', width > height ? 540 : 360, true);
const step = positive('--step', 0.5);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fango-demo-'));
const project = get('--project') ? path.resolve(get('--project')) : path.join(temp, 'project');
const site = path.join(temp, 'source');
const file = path.join(site, path.basename(input));

try {
  fs.mkdirSync(path.join(site, 'fonts'), { recursive: true });
  // The original demos import these two modules and fonts from their site root.
  // Keep sibling resources available while inspecting the source.
  for (const entry of fs.readdirSync(path.dirname(input))) {
    if ([path.basename(input), 'motion.js', 'fango-actor.js', 'fonts'].includes(entry)) continue;
    fs.symlinkSync(path.join(path.dirname(input), entry), path.join(site, entry));
  }
  for (const name of ['motion.js', 'fango-actor.js']) fs.symlinkSync(path.join(scripts, name), path.join(site, name));
  for (const face of ['LXGWMarkerGothic-Regular.ttf', 'NotoSansCJKsc-Bold.otf', 'NotoSansCJKsc-Regular.otf',
    'NotoSerifCJKsc-Bold.otf', 'MapleMono-NF-CN-Bold.ttf', 'MapleMono-NF-CN-Regular.ttf']) {
    const candidates = [
      path.join(os.homedir(), '.cache/fango-fonts/marker-gothic/LxgwMarkerGothic-v1.012/fonts/ttf', face),
      path.join(os.homedir(), 'Library/Fonts', face),
      path.join(path.dirname(input), 'fonts', face),
    ];
    const source = candidates.find(candidate => fs.existsSync(candidate));
    if (source) fs.symlinkSync(source, path.join(site, 'fonts', face));
  }

  const extraFonts = path.join(path.dirname(input), 'fonts');
  if (fs.existsSync(extraFonts)) {
    for (const name of fs.readdirSync(extraFonts)) {
      const dest = path.join(site, 'fonts', name);
      if (!fs.existsSync(dest)) fs.symlinkSync(path.join(extraFonts, name), dest);
    }
  }

  const ready = `<script>
    window.ready = new Promise((resolve, reject) => {
      let ready = false;
      Object.defineProperty(window, 'READY', {
        get: () => ready,
        set: value => { ready = value; if (ready) resolve(); }
      });
      window.addEventListener('error', event => reject(new Error(event.message)), { once:true });
    }).then(() => Promise.all(Array.from(document.fonts, face => face.load())));
  </script>`;
  const source = fs.readFileSync(input, 'utf8');
  const insertion = /<head\b[^>]*>/i.test(source) ? /<head\b[^>]*>/i : /^(?:\s*<!doctype[^>]*>)?/i;
  fs.writeFileSync(file, source.replace(insertion, tag => tag + ready));
  const { page, browser, files, errors } = await inspectHtml(file, { root: site, width, height });
  let duration;
  try {
    await page.waitForFunction(() => window.READY && typeof window.render === 'function', null, { timeout: 15000 });
    await page.evaluate(() => window.ready);
    if (errors.length) throw new Error(errors.join('\n'));
    duration = await page.evaluate(() => window.DUR);
  } finally { await browser.close(); }

  if (!Number.isFinite(duration) || duration <= 0) throw new Error('window.DUR must be a positive duration in seconds');
  const src = packageHtml({ file, files, root: site, projectDir: project });
  function composition(dir, outputWidth, frameRate, timestamps) {
    const scale = outputWidth / width;
    let html = sourceStage(src, width, height, scale);
    let seek = "document.getElementById('source').contentWindow.render(time)";
    if (timestamps) {
      html = html.replace('</iframe>', '</iframe><span id="stamp" style="position:absolute;top:16px;left:16px;padding:8px 18px;border-radius:10px;background:#141414c7;color:white;font:700 34px/1 monospace"></span>');
      seek = "(" + seek + ", document.getElementById('stamp').textContent=time.toFixed(1)+'s')";
    }
    if (dir !== project) {
      fs.mkdirSync(dir, { recursive: true });
      fs.cpSync(path.join(project, 'source'), path.join(dir, 'source'), { recursive: true, mode: fs.constants.COPYFILE_FICLONE });
    }
    const projectDuration = timestamps ? duration : Math.max(1, Math.round(duration * frameRate)) / frameRate;
    writeProject({ projectDir: dir, html, duration: projectDuration, fps: frameRate, width: outputWidth, height: Math.round(height * scale),
      ready: 'window.sourceReady', seek });
  }

  composition(project, width, fps, false);
  if (get('--out')) await renderProject(project, get('--out'), { fps, format: 'mp4' });
  if (get('--gif')) {
    const dir = path.join(temp, 'gif');
    composition(dir, gifWidth, gifFps, false);
    await renderProject(dir, get('--gif'), { fps: gifFps, format: 'gif' });
  }
  if (get('--strip')) {
    const dir = path.join(temp, 'strip');
    composition(dir, width, fps, true);
    const times = Array.from({ length: Math.floor(duration / step + 1e-6) + 1 }, (_, i) => Math.min(i * step, Math.max(0, duration - 0.001)));
    const frames = await snapshotProject(dir, times, path.join(temp, 'frames'));
    frames.forEach((frame, index) => fs.copyFileSync(frame, path.join(temp, 'f-' + String(index).padStart(5, '0') + '.png')));
    const cols = width > height ? 4 : 5;
    const rows = Math.ceil(frames.length / cols), cell = width > height ? 480 : 300;
    fs.mkdirSync(path.dirname(path.resolve(get('--strip'))), { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(temp, 'f-%05d.png'), '-vf',
      `scale=${cell}:-2,tile=${cols}x${rows}:margin=8:padding=8:color=0x222222`, '-frames:v', '1', '-q:v', '3', get('--strip')]);
    console.log('STRIP OK: ' + get('--strip'));
  }
} finally { fs.rmSync(temp, { recursive: true, force: true }); }

import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, extname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);

// Content-addressed URLs keep an exported project portable and invalidate edited assets.
export function copyAsset(projectDir, source) {
  const hash = createHash('sha256');
  const fd = openSync(source, 'r');
  const buf = Buffer.allocUnsafe(256 * 1024);
  try {
    let size;
    while ((size = readSync(fd, buf)) > 0) hash.update(buf.subarray(0, size));
  } finally { closeSync(fd); }
  const url = 'assets/' + hash.digest('hex') + extname(source).toLowerCase();
  const dest = join(projectDir, url);
  mkdirSync(dirname(dest), { recursive: true });
  if (!existsSync(dest)) {
    const tmp = dest + '.' + randomUUID();
    try {
      copyFileSync(source, tmp, constants.COPYFILE_FICLONE);
      renameSync(tmp, dest);
    } finally { rmSync(tmp, { force: true }); }
  }
  return url;
}

function frameRate(fps) {
  if (!Number.isFinite(fps) || fps < 1 || fps > 240) throw new Error('fps must be between 1 and 240');
  if (Number.isInteger(fps)) return String(fps);
  for (const numerator of [24000, 30000, 60000, 120000]) {
    if (Math.abs(fps - numerator / 1001) < 0.0001) return numerator + '/1001';
  }
  return Math.round(fps * 1000000) + '/1000000';
}

export function writeProject({ projectDir, html, width, height, fps, duration, ready = 'Promise.resolve()', seek, stageId = 'stage' }) {
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0) || !Number.isFinite(duration) || duration <= 0) {
    throw new Error('HyperFrames requires positive dimensions and duration');
  }
  if (!/^[\w-]+$/.test(stageId) || !seek) throw new Error('Missing stage ID or seek expression');
  const tag = new RegExp(`<[a-z][\\w-]*\\b[^<>]*?\\sid=["']${stageId}["'][^<>]*>`, 'i');
  if (!tag.test(html) || !/<\/body\s*>/i.test(html)) throw new Error('Missing composition stage or closing body');
  const attrs = `data-composition-id="fango-cut" data-no-timeline data-start="0" data-width="${width}" data-height="${height}" data-duration="${duration}" data-fps="${frameRate(fps)}"`;
  html = html.replace(tag, match => match.slice(0, -1) + ' ' + attrs + '>');
  // Module scripts (including the stage initializer) finish before DOMContentLoaded.
  // The frame source shares one clock for playback, scrubbing and export.
  const bridge = `<script>
(() => {
  const loaded = document.readyState === 'loading'
    ? new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }))
    : Promise.resolve();
  const prepared = loaded.then(() => ${ready});
  const paint = async time => { await (${seek}); await document.fonts.ready; };
  function register() {
    const runtime = window.__hyperframes;
    if (!runtime) return false;
    runtime.registerFrameSource({ element: document.getElementById('${stageId}'), ready: prepared, render: paint });
    return true;
  }
  if (!register()) loaded.then(() => { if (!register()) prepared.then(() => paint(0)); });
})();
</script>`;
  mkdirSync(projectDir, { recursive: true });
  const index = resolve(projectDir, 'index.html');
  const tmp = index + '.' + randomUUID();
  try {
    writeFileSync(tmp, html.replace(/<\/body\s*>/i, () => bridge + '\n</body>'));
    renameSync(tmp, index);
  } finally { rmSync(tmp, { force: true }); }
  return index;
}

function runCli(args) {
  let manifest;
  try { manifest = require.resolve('hyperframes/package.json'); }
  catch { throw new Error('HyperFrames is not installed. Run "npm install" in the fango-cut skill directory.'); }
  const cli = join(dirname(manifest), 'bin/hyperframes.mjs');
  return new Promise((resolveRun, reject) => {
    // Keep the calling command's stdout available for its result (e.g. --check JSON).
    const child = spawn(process.execPath, [cli, ...args], { stdio: ['inherit', process.stderr, 'inherit'] });
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code === 0) resolveRun();
      else reject(new Error(`hyperframes ${args[0]} failed (${signal ?? code})`));
    });
  });
}

// Each encoded image covers the whole canvas. Clear it before the next image:
// otherwise FFmpeg's default "leave in place" for opaque frames leaks pixels
// when a later frame reveals transparency.
function clearGifBetweenFrames(file) {
  const bytes = readFileSync(file);
  const tableSize = flags => (flags & 0x80) ? 3 * (2 << (flags & 7)) : 0;
  let offset = 13 + tableSize(bytes[10]);
  let control;
  while (offset < bytes.length) {
    const block = bytes[offset++];
    if (block === 0x3b) break;
    if (block === 0x21) {
      if (bytes[offset++] === 0xf9) control = offset + 1;
    } else if (block === 0x2c) {
      const localTableSize = tableSize(bytes[offset + 8]);
      if (control !== undefined) {
        if (!localTableSize && !(bytes[control] & 1)) {
          bytes[control] |= 1;
          bytes[control + 3] = 255; // palettegen's reserved transparent entry
        }
        bytes[control] = (bytes[control] & ~0x1c) | 0x08;
        control = undefined;
      }
      offset += 10 + localTableSize; // image descriptor, local table and LZW code size
    } else {
      throw new Error('Unrecognized GIF block in ' + file);
    }
    while (offset < bytes.length && bytes[offset]) offset += 1 + bytes[offset];
    offset++; // sub-block terminator
  }
  writeFileSync(file, bytes);
}

async function renderGif(project, output, fps, work) {
  const frames = join(work, 'frames');
  await runCli(['render', project, '--format', 'png-sequence', '--fps', fps, '--output', frames]);
  const input = ['-v', 'error', '-y', '-framerate', fps, '-reinit_filter', '0', '-i', join(frames, 'frame_%06d.png')];
  const palette = join(work, 'palette.png');
  // HyperFrames 0.9.88 uses stats_mode=diff, which loses a new colour after held frames.
  execFileSync('ffmpeg', [...input, '-vf', 'format=rgba,palettegen=stats_mode=full:reserve_transparent=1',
    '-frames:v', '1', palette]);
  execFileSync('ffmpeg', [...input, '-i', palette, '-lavfi', 'format=rgba[x];[x][1:v]paletteuse=alpha_threshold=128',
    '-gifflags', '0', '-loop', '0', output]);
  clearGifBetweenFrames(output);
}

export async function renderProject(projectDir, outputPath, { fps, format = extname(outputPath).slice(1) }) {
  if (!['mov', 'mp4', 'webm', 'gif'].includes(format)) throw new Error('Unsupported video format: ' + format);
  const dest = resolve(outputPath);
  mkdirSync(dirname(dest), { recursive: true });
  const tmp = mkdtempSync(join(dirname(dest), '.hf-render-'));
  try {
    const pending = join(tmp, basename(dest));
    const rate = frameRate(fps);
    if (format === 'gif') await renderGif(resolve(projectDir), pending, rate, tmp);
    else await runCli(['render', resolve(projectDir), '--format', format, '--fps', rate, '--output', pending]);
    renameSync(pending, dest);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  return dest;
}

export async function snapshotProject(projectDir, times, outDir) {
  if (!times.length) return [];
  if (times.some(t => !Number.isFinite(t) || t < 0)) throw new Error('Invalid snapshot time');
  const dir = resolve(outDir);
  mkdirSync(dir, { recursive: true });
  await runCli(['snapshot', resolve(projectDir), '--at', [...new Set(times)].join(','), '--no-end', '--keep', '--output', dir]);
  return times.map(time => {
    const path = join(dir, `at-${Number(time.toFixed(3))}s.png`);
    if (!existsSync(path)) throw new Error('Missing HyperFrames snapshot: ' + path);
    return path;
  });
}

export function previewProject(projectDir, { port = 4173 } = {}) {
  return runCli(['preview', resolve(projectDir), '--port', String(port), '--foreground', '--no-open']);
}

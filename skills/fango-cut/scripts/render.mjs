#!/usr/bin/env node
// render.mjs: inspect, check, preview and render a fango-cut HTML page (templates/b-roll.html).
//
// Usage:
//   node render.mjs page.html --check                     # pixel & timing audit (cover opacity, 9:16 zones, text bounds, rhythm)
//   node render.mjs page.html shot --stills 2s,10s        # full frames over the recording (--zones / --face outlines safe zones)
//   node render.mjs page.html sheet.jpg --sheet 1         # contact sheet, one frame every N seconds (--from s --to s)
//   node render.mjs page.html film.mp4                    # finished film with original sound
//   node render.mjs page.html b-roll.mov                  # ProRes 4444 alpha layer (for Jianying top track at 0s)
//   node render.mjs page.html b-roll.webm                 # VP9 alpha layer
//
// Add --project DIR to keep the composition for HyperFrames Studio.

import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { resolve, join, parse, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { copyAsset, writeProject, renderProject, snapshotProject } from './hyperframes.mjs';
import { inspectHtml, packageHtml, sourceStage } from './html-source.mjs';

export function resolveZones(rawZones, rawFace, width, height) {
  const portrait = height > width;
  const fallbackFace = portrait ? [0.24, 0.14, 0.76, 0.56] : [0.34, 0.08, 0.66, 0.64];
  const zones = {};
  if (rawZones && typeof rawZones === 'object') {
    for (const [k, v] of Object.entries(rawZones)) {
      if (Array.isArray(v) && v.length === 4) zones[k] = v;
    }
  }
  if (!zones.face) zones.face = Array.isArray(rawFace) && rawFace.length === 4 ? rawFace : fallbackFace;
  if (portrait) {
    if (!('subtitle' in (rawZones || {}))) zones.subtitle = [0.0, 0.72, 1.0, 1.0];
    if (!('rail' in (rawZones || {}))) zones.rail = [0.84, 0.42, 1.0, 0.88];
  }
  return zones;
}

export function boxesOverlapRatio(a, b) {
  const ix = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const iy = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  if (ix <= 0 || iy <= 0) return 0;
  const areaA = Math.max(1e-9, (a[2] - a[0]) * (a[3] - a[1]));
  const areaB = Math.max(1e-9, (b[2] - b[0]) * (b[3] - b[1]));
  return (ix * iy) / Math.min(areaA, areaB);
}

function probeVideo(file) {
  const j = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'stream=codec_type,width,height,codec_name:stream_side_data=rotation:format=duration',
    '-of', 'json',
    file,
  ]).toString());
  const v = j.streams.find(s => s.codec_type === 'video');
  const a = j.streams.find(s => s.codec_type === 'audio');
  let w = v.width, h = v.height;
  const rot = Math.abs(Number(v.side_data_list?.find(d => d.rotation !== undefined)?.rotation || 0));
  if (rot === 90 || rot === 270) [w, h] = [h, w];
  return { w, h, duration: Number(j.format.duration), audio: a?.codec_name || null };
}

async function main() {
  const args = process.argv.slice(2);
  const opt = name => {
    const i = args.indexOf(name);
    return i < 0 ? undefined : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true);
  };
  const pagePath = args[0];
  const outArg = args[1] && !args[1].startsWith('--') ? args[1] : null;
  const mode = opt('--check') ? 'check' : opt('--stills') ? 'stills' : opt('--sheet') ? 'sheet' : 'video';
  if (!pagePath || (mode !== 'check' && !outArg)) {
    console.error('usage: node render.mjs page.html <film.mp4|b-roll.mov|b-roll.webm|name> [--check] [--stills 2s,10s [--zones|--face]] [--sheet N [--from s --to s]]');
    process.exit(1);
  }

  const file = resolve(pagePath);
  const query = { render: '1' };
  const { page, browser, files, errors, fontWarnings } = await inspectHtml(file, { query });
  const tmp = mkdtempSync(join(tmpdir(), 'fango-br-'));
  try {
    await processPage({ page, files, errors, fontWarnings, file, query, tmp, outArg, mode, opt });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    await browser.close();
  }
}

async function processPage({ page, files, errors, fontWarnings, file, query, tmp, outArg, mode, opt }) {
  await page.evaluate(() => Promise.resolve(window.ready));
  const meta = await page.evaluate(() => ({
    IN: window.IN ?? 0.45,
    OUT: window.OUT ?? 0.35,
    FRAMES: window.FRAMES,
    FPS: window.FPS,
    VIDEO: window.VIDEO,
    FACE: window.FACE,
    ZONES: window.ZONES,
    SCENES: window.SCENES,
    W: window.W,
    H: window.H,
    hasDraw: typeof window.draw === 'function',
  }));
  if (!meta.hasDraw || !meta.FRAMES || !meta.FPS || !Array.isArray(meta.SCENES)) {
    throw new Error('page must expose window.draw(frame), FRAMES, FPS, SCENES (start from templates/b-roll.html) ' + errors.join('; '));
  }
  const videoPath = resolve(dirname(file), meta.VIDEO);
  if (!existsSync(videoPath)) throw new Error(`VIDEO = '${meta.VIDEO}' not found next to page (${videoPath})`);

  const vid = probeVideo(videoPath);
  if (Math.abs(vid.w / vid.h - meta.W / meta.H) > 0.02) {
    throw new Error(`page is ${meta.W}x${meta.H} but video is ${vid.w}x${vid.h}: align W and H to the recording aspect ratio`);
  }
  const scale = vid.w / meta.W;
  if (Math.abs(meta.FRAMES / meta.FPS - vid.duration) > 0.5) {
    console.warn(`⚠ DURATION is ${(meta.FRAMES / meta.FPS).toFixed(2)} s while video is ${vid.duration.toFixed(2)} s: set DURATION from transcribe.mjs`);
  }
  if (scale !== 1) {
    query.scale = String(scale);
    const url = new URL(page.url());
    url.search = new URLSearchParams(query);
    await page.goto(url.href);
    await page.evaluate(() => window.ready);
  }

  const VW = Math.round(meta.W * scale);
  const VH = Math.round(meta.H * scale);
  const zones = resolveZones(meta.ZONES, meta.FACE, meta.W, meta.H);
  const at = v => String(v).trim().endsWith('s') ? Math.round(parseFloat(v) * meta.FPS) : Number(v);
  const secs = f => (f / meta.FPS).toFixed(2) + 's';
  const videoFrame = (f, width) => {
    const file = join(tmp, `v${f}.jpg`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(f / meta.FPS), '-i', videoPath, '-frames:v', '1', '-vf', `scale=${width}:-2`, '-q:v', '3', file]);
    return 'data:image/jpeg;base64,' + readFileSync(file).toString('base64');
  };

  await page.evaluate(() => {
    window.__over = async (bg, layer, label, width, drawZones) => {
      const src = document.querySelector('canvas');
      const img = new Image(); img.src = bg; await img.decode();
      const c = document.createElement('canvas');
      c.width = width;
      c.height = Math.round(width * src.height / src.width);
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0, c.width, c.height);
      if (layer) {
        const overlay = new Image(); overlay.src = layer; await overlay.decode();
        x.drawImage(overlay, 0, 0, c.width, c.height);
      }
      if (drawZones) {
        const palette = { face: '#ff2d55', subtitle: '#f59e0b', rail: '#2563eb' };
        for (const [name, box] of Object.entries(drawZones)) {
          if (!box) continue;
          const [a, b, r, d] = box;
          const col = palette[name] || '#10b981';
          x.save();
          x.setLineDash([12, 8]);
          x.lineWidth = Math.max(2, Math.round(c.width / 320));
          x.strokeStyle = col;
          x.strokeRect(a * c.width, b * c.height, (r - a) * c.width, (d - b) * c.height);
          x.fillStyle = col;
          x.font = `700 ${Math.max(14, Math.round(c.width / 42))}px monospace`;
          x.fillText(name.toUpperCase(), a * c.width + 10, b * c.height + Math.max(22, Math.round(c.width / 32)));
          x.restore();
        }
      }
      if (label) {
        const s = Math.round(Math.max(16, c.width / 32));
        x.font = `700 ${Math.round(s * 0.72)}px monospace`;
        const w = x.measureText(label).width + s * 0.6;
        x.fillStyle = 'rgba(0,0,0,0.74)';
        x.fillRect(0, 0, w, s * 1.35);
        x.fillStyle = '#fff';
        x.textBaseline = 'middle';
        x.fillText(label, s * 0.3, s * 0.68);
      }
      return c.toDataURL('image/jpeg', 0.9).split(',')[1];
    };
  });

  const kindAt = f => meta.SCENES.find(s => f / meta.FPS >= s.from && f / meta.FPS < s.to)?.kind || 'speaker';
  const over = async (f, layer, width, label, drawZones) => Buffer.from(
    await page.evaluate(args => window.__over(...args),
      [videoFrame(f, width), layer && 'data:image/png;base64,' + readFileSync(layer).toString('base64'), label, width, drawZones]),
    'base64'
  );
  const tile = (cols, rows, width, out) => execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-i', join(tmp, 'f%04d.jpg'),
    '-vf', `scale=${width}:-2,tile=${cols}x${rows}:padding=6:color=white`,
    '-frames:v', '1', out,
  ]);

  if (mode === 'check') {
    const problems = [], warnings = [], notes = [];
    const S = meta.SCENES.slice().sort((a, b) => a.from - b.from);
    const dur = meta.FRAMES / meta.FPS;

    S.forEach((s, i) => {
      if (!['overlay', 'cover'].includes(s.kind)) problems.push(`scene ${i} (${s.from}–${s.to}s) has invalid kind '${s.kind}'`);
      if (!(s.to > s.from)) problems.push(`scene ${i} ends before it starts (${s.from}–${s.to}s)`);
      if (s.from < 0 || s.to > dur + 0.01) problems.push(`scene ${i} (${s.from}–${s.to}s) runs outside video (0–${dur.toFixed(2)}s)`);
      if (i && s.from < S[i - 1].to - 0.001) problems.push(`scenes ${i - 1} and ${i} overlap`);
    });

    const r = await page.evaluate((zonesMap) => {
      const src = document.querySelector('canvas');
      const Wd = 270;
      const Hd = Math.round(Wd * src.height / src.width);
      const c = document.createElement('canvas'); c.width = Wd; c.height = Hd;
      const x = c.getContext('2d', { willReadFrequently: true });
      const zPx = Object.entries(zonesMap).map(([name, box]) => [
        name,
        Math.round(box[0] * Wd), Math.round(box[1] * Hd),
        Math.round(box[2] * Wd), Math.round(box[3] * Hd),
      ]);
      const out = [];
      for (let f = 0; f < window.FRAMES; f++) {
        window.__texts = [];
        window.draw(f);
        const texts = window.__texts;
        window.__texts = null;
        x.clearRect(0, 0, Wd, Hd);
        x.drawImage(src, 0, 0, Wd, Hd);
        const d = x.getImageData(0, 0, Wd, Hd).data;
        let any = 0, opaque = 0;
        const zoneHits = Object.fromEntries(zPx.map(([n]) => [n, 0]));
        for (let i = 3, p = 0; i < d.length; i += 4, p++) {
          const a = d[i];
          if (a > 12) {
            any++;
            if (a > 60) {
              const px = p % Wd, py = (p / Wd) | 0;
              for (const [name, x0, y0, x1, y1] of zPx) {
                if (px >= x0 && px < x1 && py >= y0 && py < y1) zoneHits[name]++;
              }
            }
          }
          if (a >= 250) opaque++;
        }
        const zoneRatios = {};
        for (const [name, x0, y0, x1, y1] of zPx) {
          zoneRatios[name] = zoneHits[name] / Math.max(1, (x1 - x0) * (y1 - y0));
        }
        out.push({ any: any / (Wd * Hd), opaque: opaque / (Wd * Hd), zones: zoneRatios, texts });
      }
      return out;
    }, zones);

    for (const [i, s] of S.entries()) {
      const f0 = Math.ceil(s.from * meta.FPS);
      const f1 = Math.min(r.length, Math.ceil(s.to * meta.FPS));
      const fr = r.slice(f0, f1);
      if (!fr.length) continue;
      if (s.kind === 'cover') {
        const h0 = f0 + Math.ceil((meta.IN + 0.1) * meta.FPS);
        const h1 = f1 - Math.ceil((meta.OUT + 0.1) * meta.FPS);
        if (h1 > h0) {
          const leak = r.slice(h0, h1).findIndex(x => x.opaque < 0.985);
          if (leak >= 0) {
            problems.push(`cover ${s.from}–${s.to}s: at ${secs(h0 + leak)} only ${(r[h0 + leak].opaque * 100).toFixed(0)}% is opaque (speaker shows through)`);
          }
        }
      } else if (s.kind === 'overlay') {
        for (const zName of Object.keys(zones)) {
          const worst = fr.reduce((m, x, k) => (x.zones[zName] > m.v ? { v: x.zones[zName], k } : m), { v: 0, k: 0 });
          const limit = zName === 'face' ? 0.03 : 0.02;
          if (worst.v > limit) {
            problems.push(`overlay ${s.from}–${s.to}s: at ${secs(f0 + worst.k)} it enters ${zName.toUpperCase()} (${(worst.v * 100).toFixed(1)}%). Inspect with --stills --zones.`);
          }
        }
        const big = fr.findIndex(x => x.opaque > 0.985);
        if (big >= 0) problems.push(`overlay ${s.from}–${s.to}s paints full frame at ${secs(f0 + big)}: mark as 'cover' or shrink it`);
        let run = 0, worstRun = 0, runAt = 0;
        fr.forEach((x, k) => {
          if (x.any > 0.002 && !x.texts.length) {
            run++;
            if (run > worstRun) { worstRun = run; runAt = k - run + 1; }
          } else run = 0;
        });
        if (worstRun / meta.FPS > 0.6 && fr.some(x => x.texts.length)) {
          warnings.push(`overlay ${s.from}–${s.to}s shows an empty shape for ${(worstRun / meta.FPS).toFixed(1)}s from ${secs(f0 + runAt)}`);
        }
        const peak = Math.max(...fr.map(x => x.any));
        if (peak > 0.35) warnings.push(`overlay ${s.from}–${s.to}s covers ${(peak * 100).toFixed(0)}% of the frame: heavy for an overlay`);
      }
      if (fr.every(x => x.any === 0)) problems.push(`scene ${i} (${s.from}–${s.to}s) draws nothing`);
    }

    const seen = new Set();
    r.forEach((x, f) => {
      for (const tx of x.texts) {
        const [a, b, c, d] = tx.box;
        const m = 0.03 * Math.min(meta.W, meta.H);
        const off = a < -2 || b < -2 || c > meta.W + 2 || d > meta.H + 2;
        if (off && !seen.has('off' + tx.text)) {
          seen.add('off' + tx.text);
          problems.push(`at ${secs(f)} text "${tx.text.slice(0, 36)}" runs off frame (${meta.W}x${meta.H})`);
        } else if (!off && (a < m || b < m || c > meta.W - m || d > meta.H - m) && !seen.has('edge' + tx.text)) {
          seen.add('edge' + tx.text);
          warnings.push(`at ${secs(f)} text "${tx.text.slice(0, 36)}" sits within 3% of frame edge`);
        }
      }
      for (let i = 0; i < x.texts.length; i++) {
        for (let j = i + 1; j < x.texts.length; j++) {
          if (x.texts[i].text === x.texts[j].text) continue;
          const ratio = boxesOverlapRatio(x.texts[i].box, x.texts[j].box);
          const key = 'ov' + x.texts[i].text + '|' + x.texts[j].text;
          if (ratio > 0.15 && !seen.has(key)) {
            seen.add(key);
            problems.push(`at ${secs(f)} text "${x.texts[i].text.slice(0, 28)}" overlaps "${x.texts[j].text.slice(0, 28)}"`);
          }
        }
      }
    });

    const strays = r.map((x, f) => (x.any > 0 && kindAt(f) === 'speaker' ? f : -1)).filter(f => f >= 0);
    if (strays.length) problems.push(`stray pixels drawn outside scenes, first at ${secs(strays[0])}`);

    const tp = opt('--transcript') && opt('--transcript') !== true
      ? opt('--transcript')
      : join(dirname(file), 'transcript.json');
    let words = null;
    if (existsSync(tp)) ({ words } = JSON.parse(readFileSync(tp, 'utf8')));
    else warnings.push(`no transcript.json at ${tp}: speech anchor check skipped`);

    if (words) {
      for (const s of S) {
        for (const [edge, b] of [['starts', s.speechFrom ?? s.from], ['ends', s.speechTo ?? s.to]]) {
          if (b <= 0.01 || b >= dur - 0.01) continue;
          const w = words.find(w => b > w.start + 0.05 && b < w.end - 0.05);
          if (w) problems.push(`${s.kind} ${s.from}–${s.to}s ${edge} at ${b}s inside word "${w.text}" (${w.start}–${w.end}s)`);
        }
      }
    }

    const stretches = [];
    let cur = 0;
    for (const s of S) {
      if (s.from > cur + 0.01) stretches.push({ kind: 'speaker', from: cur, to: s.from });
      stretches.push({ ...s });
      cur = s.to;
    }
    if (cur < dur - 0.01) stretches.push({ kind: 'speaker', from: cur, to: dur });
    if (stretches[0]?.kind !== 'speaker') warnings.push('film does not open on speaker');
    if (stretches.at(-1)?.kind !== 'speaker') warnings.push('film does not close on speaker');
    stretches.forEach((s, i) => {
      const len = s.to - s.from;
      if (s.kind === 'speaker' && i > 0 && i < stretches.length - 1 && len < 1) {
        warnings.push(`only ${len.toFixed(2)}s speaker gap (${s.from.toFixed(2)}–${s.to.toFixed(2)}s): reads as flicker`);
      }
      if (s.kind === 'speaker' && len > 8.5) warnings.push(`${len.toFixed(1)}s speaker stretch (${s.from.toFixed(2)}–${s.to.toFixed(2)}s): consider an overlay or cover`);
      if (s.kind === 'cover' && (len < 2.5 || len > 8.5)) warnings.push(`cover ${s.from}–${s.to}s lasts ${len.toFixed(1)}s (target 3–8s)`);
      if (s.kind === 'cover' && stretches[i + 1]?.kind === 'cover') warnings.push(`covers ${s.from}–${s.to}s and ${stretches[i + 1].from}–${stretches[i + 1].to}s run back to back`);
    });

    const said = (a, b) => words ? words.filter(w => w.start >= a - 0.05 && w.start < b - 0.05).map(w => w.text).join('') : '';
    const share = k => stretches.filter(s => s.kind === k).reduce((n, s) => n + s.to - s.from, 0);
    notes.push(`${vid.w}x${vid.h}, ${dur.toFixed(2)}s @ ${meta.FPS}fps · speaker ${share('speaker').toFixed(1)}s, overlay ${share('overlay').toFixed(1)}s, cover ${share('cover').toFixed(1)}s`);
    notes.push(`checked zones: ${Object.keys(zones).join(', ')}`);
    for (const s of stretches) notes.push(`${s.from.toFixed(2).padStart(6)}–${s.to.toFixed(2).padStart(6)}  ${s.kind.padEnd(7)}  ${said(s.from, s.to).slice(0, 80)}`);

    notes.forEach(n => console.log('  ' + n));
    warnings.forEach(w => console.log('⚠ ' + w));
    fontWarnings.forEach(f => problems.push(`${f}: rendered in fallback font`));
    errors.forEach(e => problems.push(`page error: ${e}`));
    problems.forEach(p => console.log('✗ ' + p));
    console.log(problems.length ? `${problems.length} problem(s)` : '✓ covers opaque, overlays respect safe zones, anchors between words, text clean');
    process.exitCode = problems.length ? 2 : 0;
    return;
  }

  const projectDir = opt('--project') ? resolve(opt('--project')) : join(tmp, 'project');
  const ext = parse(outArg).ext.toLowerCase();
  const film = mode === 'video' && ext === '.mp4';
  const duration = film ? vid.duration : meta.FRAMES / meta.FPS;
  const src = packageHtml({ file, files, projectDir, query, css: `
    html, body, #stage { margin:0; display:block; width:100%; height:100%; background:transparent !important }
    #stage video, #bar, #scrub { display:none }
    #stage canvas { width:100%; height:100% }
  ` });
  let html = sourceStage(src, VW, VH);
  if (film) {
    const recording = copyAsset(projectDir, videoPath);
    const video = `<video id="recording" src="${recording}" ${vid.audio ? 'data-has-audio="true"' : 'muted'} data-start="0" data-duration="${duration}" data-track-index="0"
      style="position:absolute;inset:0;width:100%;height:100%"></video>`;
    html = html.replace('<iframe id="source"', video + '<iframe style="position:relative" id="source"');
  }
  writeProject({ projectDir, html, width: VW, height: VH, fps: meta.FPS, duration,
    ready: 'window.sourceReady',
    seek: "document.getElementById('source').contentWindow.draw(Math.round(time * " + meta.FPS + "))" });
  if (opt('--project')) console.log('HyperFrames 工程 ' + projectDir);

  if (mode === 'stills') {
    const showZ = Boolean(opt('--zones') || opt('--face'));
    const frames = String(opt('--stills')).split(',').map(at).map(f => Math.max(0, Math.min(f, meta.FRAMES - 1)));
    const images = showZ ? [] : await snapshotProject(projectDir, frames.map(f => f / meta.FPS), join(tmp, 'stills'));
    for (const [i, f] of frames.entries()) {
      const out = `${outArg}-${secs(f)}.jpg`;
      const label = showZ ? 'ZONES ' + secs(f) : secs(f) + ' ' + kindAt(f);
      writeFileSync(out, await over(f, images[i], 1080, label, showZ ? zones : null));
      console.log(out);
    }
  } else if (mode === 'sheet') {
    const every = opt('--sheet') === true ? 1 : Number(opt('--sheet'));
    const from = opt('--from') !== undefined ? parseFloat(opt('--from')) : 0;
    const to = opt('--to') !== undefined ? parseFloat(opt('--to')) : meta.FRAMES / meta.FPS;
    const frames = [];
    for (let s = from + (opt('--from') !== undefined ? 0 : every / 2); s < to && frames.length < 80; s += every) {
      frames.push(Math.min(meta.FRAMES - 1, Math.round(s * meta.FPS)));
    }
    if (!frames.length || every <= 0) throw new Error('Empty sheet time range or invalid interval');
    const images = await snapshotProject(projectDir, frames.map(f => f / meta.FPS), join(tmp, 'stills'));
    const portrait = meta.H > meta.W;
    const cols = portrait ? 6 : 4;
    const width = portrait ? 320 : 640;
    for (const [i, f] of frames.entries()) {
      writeFileSync(join(tmp, `f${String(i).padStart(4, '0')}.jpg`), await over(f, images[i], width, `${secs(f)} ${kindAt(f)}`, null));
    }
    tile(Math.min(cols, frames.length), Math.ceil(frames.length / cols), width, outArg);
    console.log(`${frames.length} frames ${secs(frames[0])}–${secs(frames.at(-1))}, every ${every}s -> ${outArg}`);
  } else {
    if (!['.mp4', '.webm', '.mov'].includes(ext)) throw new Error('output must end in .mp4, .mov, or .webm');
    if (ext !== '.mov' && (VW % 2 || VH % 2)) throw new Error(`video is ${VW}x${VH}: H.264/VP9 requires even dimensions`);
    const started = Date.now();
    await renderProject(projectDir, outArg, { fps: meta.FPS });
    const took = ((Date.now() - started) / 1000).toFixed(1);
    if (ext === '.mp4') {
      const o = probeVideo(outArg);
      console.log(`rendered ${o.w}x${o.h}, ${o.duration.toFixed(2)}s, audio: ${o.audio || 'none'} (${took}s) -> ${outArg}`);
      if (!o.audio && vid.audio) throw new Error('recording has audio but rendered film lost audio');
    } else {
      const pOut = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=pix_fmt:stream_tags=alpha_mode', '-of', 'default=nw=1', outArg]).toString();
      if (!(ext === '.webm' ? /alpha_mode=1/i.test(pOut) : /pix_fmt=yuva/.test(pOut))) {
        throw new Error(`${outArg} missing alpha channel`);
      }
      console.log(`rendered alpha layer ${VW}x${VH} (${took}s) -> ${outArg} (drop onto top track in Jianying at 00:00)`);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}

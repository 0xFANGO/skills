#!/usr/bin/env node
// subtitles.mjs (fango-cut): word-aligned smart-wrapped custom-font subtitles for talking-head videos.
// Supports standalone burn-in (.mp4), ProRes 4444 alpha (.mov), .srt export, and PiP avoidance.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, parse, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collectFontsCss as findLocalFontsCss } from './fonts.mjs';
import { renderProject, writeProject } from './hyperframes.mjs';

export { findLocalFontsCss };

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = resolve(SCRIPT_DIR, '..');

export function loadPreset(presetArg = 'f1-cream-round') {
  const path = existsSync(presetArg)
    ? resolve(presetArg)
    : join(SKILL_DIR, 'presets', presetArg.endsWith('.json') ? presetArg : `${presetArg}.json`);
  if (!existsSync(path)) throw new Error(`Subtitle preset not found: ${presetArg}`);
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function applyCorrections(text, fixes = []) {
  let out = String(text || '');
  for (const rule of fixes) {
    if (!rule || !rule.from) continue;
    const flags = rule.caseInsensitive ? 'gi' : 'g';
    const re = rule.regex ? new RegExp(rule.from, flags) : new RegExp(escapeRegex(rule.from), flags);
    out = out.replace(re, rule.to ?? '');
  }
  return out;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function visualWeight(str) {
  // CJK chars count as 1, spaces as 0.25, ASCII chars as 0.52 so mixed lines balance nicely.
  let n = 0;
  for (const ch of str) {
    if (ch === " ") n += 0.25;
    else if (/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch)) n += 1;
    else n += 0.52;
  }
  return n;
}

// Rejoin adjacent words and apply multi-word corrections while preserving approximate timing spans.
export function normalizeWords(rawWords, fixes = []) {
  const words = (rawWords || [])
    .map(w => ({
      text: String(w.text || '').trim(),
      start: Number(w.start),
      end: Number(w.end),
    }))
    .filter(w => w.text && Number.isFinite(w.start) && Number.isFinite(w.end));

  if (!fixes.length || !words.length) return words;

  // Apply single-token replacements first, then sliding-window multi-token replacements (up to 6 tokens).
  const out = words.map(w => ({ ...w, text: applyCorrections(w.text, fixes) }));

  for (const rule of fixes) {
    if (!rule?.from || rule.regex) continue;
    const needle = rule.caseInsensitive ? rule.from.toLowerCase() : rule.from;
    let i = 0;
    while (i < out.length) {
      let matched = false;
      for (let len = 1; len <= 6 && i + len <= out.length; len++) {
        const joined = out.slice(i, i + len).map(w => w.text).join('');
        const hay = rule.caseInsensitive ? joined.toLowerCase() : joined;
        const idx = hay.indexOf(needle);
        const firstLen = out[i].text.length;
        const lastLen = out[i + len - 1].text.length;
        if (idx !== -1 && idx < firstLen && idx + rule.from.length > joined.length - lastLen) {
          const before = joined.slice(0, idx);
          const after = joined.slice(idx + rule.from.length);
          const replaced = `${before}${rule.to ?? ''}${after}`;
          const start = out[i].start;
          const end = out[i + len - 1].end;
          out.splice(i, len, { text: replaced, start, end });
          matched = true;
          break;
        }
      }
      i += matched ? 1 : 1;
    }
  }
  return out.filter(w => w.text.trim());
}

function joinTokens(tokens) {
  let s = '';
  for (const t of tokens) {
    if (!s) {
      s = t;
      continue;
    }
    const prevAscii = /[A-Za-z0-9._-]$/.test(s);
    const nextAscii = /^[A-Za-z0-9._-]/.test(t);
    const prevCjk = /[\u4e00-\u9fff]$/.test(s);
    const nextCjk = /^[\u4e00-\u9fff]/.test(t);
    if ((prevAscii && nextAscii) || (prevCjk && nextAscii) || (prevAscii && nextCjk)) {
      // Avoid inserting space right before `.md` or punctuation
      if (/^[.,!?;:，。！？、）)]/.test(t) || /^\.[A-Za-z0-9]+$/.test(t)) {
        s += t;
      } else {
        s += ' ' + t;
      }
    } else {
      s += t;
    }
  }
  return s.replace(/\s+([，。！？、,.!?;:])/g, '$1').trim();
}

export function segmentWords(words, { maxChars = 12, pauseGap = 0.28, maxDuration = 3.2, minLeadBreak = 5 } = {}) {
  if (!words?.length) return [];
  const cues = [];
  let bucket = [];

  const flush = () => {
    if (!bucket.length) return;
    const text = joinTokens(bucket.map(w => w.text)).replace(/[，。！？、,.!?;:]+$/, '').trim();
    if (text) {
      cues.push({
        start: Number(bucket[0].start.toFixed(3)),
        end: Number(Math.max(bucket.at(-1).end, bucket[0].start + 0.35).toFixed(3)),
        text,
      });
    }
    bucket = [];
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (bucket.length) {
      const gap = w.start - bucket.at(-1).end;
      const curText = joinTokens(bucket.map(x => x.text));
      const nextText = joinTokens([...bucket.map(x => x.text), w.text]);
      const span = w.end - bucket[0].start;
      const endedPunct = /[。！？!?.]$/.test(bucket.at(-1).text);
      const commaPunct = /[，、,;；]$/.test(bucket.at(-1).text) && visualWeight(curText) >= minLeadBreak;

      const nextIsBoundary =
        i === words.length - 1 ||
        (words[i + 1].start - w.end) >= pauseGap ||
        /[。！？!?.，、,;；]$/.test(w.text);
      const isTinyOrphan = nextIsBoundary && visualWeight(w.text) <= 2.5 && visualWeight(nextText) <= maxChars + 2.5;

      if (
        gap >= pauseGap ||
        endedPunct ||
        commaPunct ||
        (visualWeight(nextText) > maxChars && !isTinyOrphan) ||
        span > maxDuration
      ) {
        flush();
      }
    }
    bucket.push(w);
  }
  flush();

  // Prevent overlap and close tiny visual flickers (< 0.14s) between adjacent cues.
  for (let i = 0; i < cues.length - 1; i++) {
    const gap = cues[i + 1].start - cues[i].end;
    if (gap < 0) cues[i].end = cues[i + 1].start;
    else if (gap < 0.14) cues[i].end = cues[i + 1].start;
  }
  return cues;
}


// Align manually or semantically broken subtitle lines onto normalized word timestamps.
// Guarantees clean Chinese clause breaks (never splitting "明明" or "好多人") with exact spoken timing.
export function alignLinesToWords(words, lines) {
  const norm = str => String(str || "").toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, "");
  const stream = [];
  for (const w of words || []) {
    const chars = Array.from(norm(w.text));
    if (!chars.length) continue;
    const dur = Math.max(0.02, w.end - w.start);
    chars.forEach((ch, idx) => {
      stream.push({
        ch,
        start: w.start + (dur * idx) / chars.length,
        end: w.start + (dur * (idx + 1)) / chars.length,
      });
    });
  }
  const cues = [];
  let cursor = 0;
  for (const rawLine of lines || []) {
    const text = String(rawLine || "").trim();
    if (!text) continue;
    const target = Array.from(norm(text));
    if (!target.length || !stream.length) continue;

    // Locate first matching char near cursor (window of 18 chars to tolerate minor edits)
    let startIdx = cursor;
    const searchLimit = Math.min(stream.length - 1, cursor + 18);
    for (let k = cursor; k <= searchLimit; k++) {
      if (stream[k].ch === target[0]) { startIdx = k; break; }
    }

    let pos = startIdx;
    let lastMatch = startIdx;
    for (let ti = 0; ti < target.length && pos < stream.length; ti++) {
      const ch = target[ti];
      const lookMax = Math.min(stream.length - 1, pos + 6);
      let found = -1;
      for (let k = pos; k <= lookMax; k++) {
        if (stream[k].ch === ch) { found = k; break; }
      }
      if (found !== -1) {
        lastMatch = found;
        pos = found + 1;
      }
    }
    const start = Number(stream[Math.min(startIdx, stream.length - 1)].start.toFixed(3));
    const end = Number(Math.max(stream[Math.min(lastMatch, stream.length - 1)].end, start + 0.35).toFixed(3));
    cues.push({ start, end, text });
    cursor = Math.min(stream.length - 1, lastMatch + 1);
  }

  for (let i = 0; i < cues.length - 1; i++) {
    const gap = cues[i + 1].start - cues[i].end;
    if (gap < 0 || gap < 0.14) cues[i].end = cues[i + 1].start;
  }
  return cues;
}

export function formatSrtTime(sec) {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(r).padStart(3, '0')}`;
}

export function formatSrt(cues) {
  return cues
    .map((c, idx) => `${idx + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${c.text}\n`)
    .join('\n');
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Wrap ASCII tech tokens (AGENTS.md, WorkBuddy, .md, AI, Git) in <code> for automatic mono styling.
export function formatSubtitleHtml(text) {
  const re = /([A-Za-z0-9_./-]*[A-Za-z][A-Za-z0-9_./-]*|\.[A-Za-z0-9]+)/g;
  let out = '';
  let last = 0;
  for (const m of text.matchAll(re)) {
    out += escapeHtml(text.slice(last, m.index));
    out += `<code>${escapeHtml(m[0])}</code>`;
    last = m.index + m[0].length;
  }
  out += escapeHtml(text.slice(last));
  return out;
}

export function pipModeForCue(scenes, cue) {
  if (!Array.isArray(scenes) || !cue) return 'none';
  const votes = { left: 0, right: 0, none: 0 };
  for (const sc of scenes) {
    const ov = Math.min(cue.end, sc.to) - Math.max(cue.start, sc.from);
    if (ov > 0) {
      const m = sc.pip === 'left' || sc.pip === 'right' ? sc.pip : 'none';
      votes[m] += ov;
    }
  }
  const best = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > 0 ? best[0] : pipModeAtTime(scenes, (cue.start + cue.end) / 2);
}

export function pipModeAtTime(scenes, t) {
  if (!Array.isArray(scenes)) return 'none';
  for (const sc of scenes) {
    if (t >= sc.from && t < sc.to) {
      if (sc.pip === 'left' || sc.pip === 'right') return sc.pip;
      return 'none';
    }
  }
  return 'none';
}

function isLightScene(sc) {
  if (!sc) return false;
  if (typeof sc.lightBg === 'boolean') return sc.lightBg;
  if (sc.template === 'chatMockup') {
    const variant = String(sc.variant || 'prompt').toLowerCase();
    const backdrop = sc.backdrop || (variant === 'workbench' ? 'blueprint' : 'paper');
    return backdrop !== 'blueprint';
  }
  return sc.mode === 'broll-full';
}

export function lightModeAtTime(scenes, t) {
  if (!Array.isArray(scenes)) return false;
  for (const sc of scenes) {
    if (t >= sc.from && t < sc.to) return isLightScene(sc);
  }
  return false;
}

export function lightModeForCue(scenes, cue) {
  if (!Array.isArray(scenes) || !cue) return false;
  let lightDur = 0;
  let darkDur = 0;
  for (const sc of scenes) {
    const ov = Math.min(cue.end, sc.to) - Math.max(cue.start, sc.from);
    if (ov > 0) {
      if (isLightScene(sc)) lightDur += ov;
      else darkDur += ov;
    }
  }
  if (lightDur + darkDur > 0) return lightDur > darkDur;
  return lightModeAtTime(scenes, (cue.start + cue.end) / 2);
}


const FULL_TYPO_TEMPLATES = new Set(['irisSignoff', 'frostedBeat', 'circleAvatar', 'tiltAside']);

function dominantSceneForCue(scenes, cue) {
  if (!Array.isArray(scenes) || !cue) return null;
  let best = null;
  let bestOv = 0;
  for (const sc of scenes) {
    const ov = Math.min(cue.end, sc.to) - Math.max(cue.start, sc.from);
    if (ov > bestOv) {
      bestOv = ov;
      best = sc;
    }
  }
  if (best) return best;
  const mid = (cue.start + cue.end) / 2;
  return scenes.find(sc => mid >= sc.from && mid < sc.to) || null;
}

function shouldHideSubtitleForScene(sc) {
  if (!sc) return false;
  if (typeof sc.hideSubtitles === 'boolean') return sc.hideSubtitles;
  if (FULL_TYPO_TEMPLATES.has(sc.template)) return true;
  if ((sc.template === 'framePullback' || sc.template === 'cornerChars') && Boolean(sc.bottomText)) return true;
  return false;
}

export function subtitleHiddenAtTime(scenes, t) {
  if (!Array.isArray(scenes)) return false;
  const sc = scenes.find(s => t >= s.from && t < s.to);
  return shouldHideSubtitleForScene(sc);
}

export function subtitleHiddenForCue(scenes, cue) {
  const sc = dominantSceneForCue(scenes, cue);
  return shouldHideSubtitleForScene(sc);
}

export function subtitleYRatioForCue(scenes, cue, baseYRatio = 0.722, { isLandscape = false } = {}) {
  if (isLandscape) return baseYRatio;
  const sc = dominantSceneForCue(scenes, cue);
  if (!sc) return baseYRatio;
  if (typeof sc.subtitleYRatio === 'number') return sc.subtitleYRatio;
  if (sc.template === 'splitStage') {
    if (sc.ratio === 'screen-heavy') return Math.max(baseYRatio, baseYRatio < 0.65 ? 0.614 : 0.755);
    return Math.max(baseYRatio, baseYRatio < 0.65 ? 0.588 : 0.755);
  }
  if (sc.template === 'visualFlow' && baseYRatio < 0.72) return 0.785;
  if (sc.template === 'framePullback' || sc.template === 'cornerChars') return baseYRatio < 0.65 ? 0.588 : 0.745;
  return baseYRatio;
}

export function sliceCuesByScenes(cues, scenes, { baseYRatio = 0.722, isLandscape = false } = {}) {
  if (!Array.isArray(cues) || !cues.length) return [];
  if (!Array.isArray(scenes) || !scenes.length) return cues;
  const cuts = [...new Set(scenes.flatMap(s => [Number(s.from), Number(s.to)]).filter(Number.isFinite))].sort((a, b) => a - b);
  const out = [];
  for (const cue of cues) {
    const start = Number(cue.start);
    const end = Number(cue.end);
    if (!(end > start)) continue;
    const pts = [start, ...cuts.filter(c => c > start + 1e-4 && c < end - 1e-4), end];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (b - a < 1e-4) continue;
      const mid = (a + b) / 2;
      if (subtitleHiddenAtTime(scenes, mid)) continue;
      const prev = out[out.length - 1];
      const prevMid = prev ? (prev.start + prev.end) / 2 : 0;
      if (prev && prev.text === cue.text && Math.abs(prev.end - a) < 1e-4
          && pipModeAtTime(scenes, prevMid) === pipModeAtTime(scenes, mid)
          && lightModeAtTime(scenes, prevMid) === lightModeAtTime(scenes, mid)
          && subtitleYRatioForCue(scenes, { start: prev.start, end: prev.end }, baseYRatio, { isLandscape })
             === subtitleYRatioForCue(scenes, { start: a, end: b }, baseYRatio, { isLandscape })) {
        prev.end = Number(b.toFixed(4));
      } else {
        out.push({ ...cue, start: Number(a.toFixed(4)), end: Number(b.toFixed(4)) });
      }
    }
  }
  return out;
}

export function subtitleAtTime(cues, t) {
  for (const c of cues) {
    if (t >= c.start && t < c.end) return c;
  }
  return null;
}

export function probeVideo(file) {
  const j = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'stream=codec_type,width,height,r_frame_rate,codec_name:stream_side_data=rotation:format=duration',
    '-of', 'json',
    file,
  ]).toString());
  const v = j.streams.find(s => s.codec_type === 'video');
  const a = j.streams.find(s => s.codec_type === 'audio');
  let w = v.width, h = v.height;
  const rot = Math.abs(Number(v.side_data_list?.find(d => d.rotation !== undefined)?.rotation || 0));
  if (rot === 90 || rot === 270) [w, h] = [h, w];
  const [num, den = 1] = String(v.r_frame_rate || '30/1').split('/').map(Number);
  return { w, h, fps: Math.round(num / den), duration: Number(j.format.duration), audio: a?.codec_name || null };
}

export function resolveSubtitlePreset(preset, { width = 1080, height = 1920 } = {}) {
  if (!preset || typeof preset !== 'object') return preset;
  if (width > height && preset.landscape) {
    return {
      ...preset,
      ...preset.landscape,
      onLight: preset.landscape.onLight
        ? { ...(preset.onLight || {}), ...preset.landscape.onLight }
        : preset.onLight,
      pipOffset: preset.landscape.pipOffset || preset.pipOffset,
    };
  }
  return preset;
}

function subtitleProjectHtml({ projectDir, width: W, height: H, cues, scenes, preset }) {
  const eff = resolveSubtitlePreset(preset, { width: W, height: H });
  const fontSize = Math.round(W * (eff.fontSizeRatio || 0.036));
  const monoSize = Math.round(fontSize * (eff.monoScale || 0.92));
  const strokeRatio = eff.strokeWidthRatio === undefined ? 0.0056 : eff.strokeWidthRatio;
  const strokeW = strokeRatio > 0 ? Math.max(1, Number((W * strokeRatio).toFixed(1))) : 0;
  const lightSpec = eff.onLight || null;
  const lightStrokeRatio = lightSpec ? (lightSpec.strokeWidthRatio === undefined ? strokeRatio : lightSpec.strokeWidthRatio) : 0;
  const lightStrokeW = lightStrokeRatio > 0 ? Math.max(1, Number((W * lightStrokeRatio).toFixed(1))) : 0;
  const yPx = Math.round(H * (eff.yRatio || 0.735));

  const isLandscape = W > H;
  const effectiveCues = sliceCuesByScenes(cues, scenes, { baseYRatio: eff.yRatio || 0.735, isLandscape });
  const lines = effectiveCues
    .filter(cue => !subtitleHiddenAtTime(scenes, (Number(cue.start) + Number(cue.end)) / 2))
    .map(cue => {
      const mode = pipModeForCue(scenes, cue);
      const box = eff.pipOffset?.[mode] || { left: 0.06, right: 0.06 };
      const light = lightSpec && lightModeForCue(scenes, cue);
      const cueYRatio = subtitleYRatioForCue(scenes, cue, eff.yRatio || 0.735, { isLandscape });
      const topStyle = Math.round(H * cueYRatio) !== yPx ? `;top:${Math.round(H * cueYRatio)}px` : '';
      const text = formatSubtitleHtml(cue.text);
      const content = eff.backingColor && text ? `<span class="backing">${text}</span>` : text;
      return `<div hidden class="line${light ? ' on-light' : ''}" data-from="${Number(cue.start)}" data-to="${Number(cue.end)}"
        style="left:${Math.round(W * box.left)}px;right:${Math.round(W * box.right)}px${topStyle}">${content}</div>`;
    });
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${findLocalFontsCss(projectDir)}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: ${W}px; height: ${H}px; background: transparent; overflow: hidden; }
    .line {
      position: absolute;
      top: ${yPx}px;
      text-align: center;
      font-family: ${eff.fontFamily};
      font-weight: ${eff.fontWeight || 700};
      font-size: ${fontSize}px;
      line-height: 1.32;
      color: ${eff.color || '#FFF9EB'};
      letter-spacing: ${eff.letterSpacing || '0.04em'};
      -webkit-text-stroke: ${strokeW}px ${eff.strokeColor || '#2B221B'};
      paint-order: stroke fill;
      text-shadow: ${eff.shadow || '0 4px 14px rgba(20,15,10,0.52)'};
      white-space: pre-wrap;
      word-break: keep-all;
    }
    ${lightSpec ? `.line.on-light {
      color: ${lightSpec.color || '#2B2520'};
      -webkit-text-stroke: ${lightStrokeW}px ${lightSpec.strokeColor || 'rgba(255,251,248,0.9)'};
      text-shadow: ${lightSpec.shadow || '0 2px 8px rgba(255,251,248,0.85)'};
    }` : ''}
    ${eff.backingColor ? `.line > .backing {
      display: inline-block;
      vertical-align: top;
      max-width: 100%;
      padding: 0.15em 0.36em;
      border-radius: 0.23em;
      background-color: ${eff.backingColor};
      word-break: normal;
      overflow-wrap: anywhere;
    }` : ''}
    .line code {
      font-family: ${eff.monoFamily};
      font-weight: 700;
      font-size: ${monoSize}px;
      padding: 0 ${Math.round(fontSize * 0.08)}px;
    }
  </style></head><body><div id="stage">${lines.join('')}</div>
  <script>
    const lines = Array.from(document.querySelectorAll('.line'));
    let active;
    window.__render = time => {
      const next = lines.find(line => time >= line.dataset.from && time < line.dataset.to);
      if (next === active) return;
      if (active) active.hidden = true;
      if (next) {
        next.hidden = false;
        // Start font loading before the frame source waits for document.fonts.ready.
        next.getBoundingClientRect();
      }
      active = next;
    };
  </script></body></html>`;
}

export async function renderSubtitleLayer({ videoPath, cues, preset, outPath, scenes = [], width, height, fps, duration }) {
  const ext = parse(outPath).ext.toLowerCase();
  if (!['.mp4', '.mov'].includes(ext)) throw new Error(`Unsupported output extension: ${ext} (use .mp4 or .mov)`);
  if (ext === '.mp4' && !videoPath) throw new Error('Burning subtitles into .mp4 requires an input video');
  const video = videoPath ? probeVideo(videoPath) : {};
  width ??= video.w;
  height ??= video.h;
  fps ??= video.fps || 30;
  duration ??= video.duration;
  const projectDir = mkdtempSync(join(tmpdir(), 'fango-cut-subtitles-'));
  try {
    const html = subtitleProjectHtml({ projectDir, width, height, cues, scenes, preset });
    writeProject({
      projectDir, html, width, height, fps, duration, stageId: 'stage',
      seek: 'window.__render(time)',
    });
    const alpha = ext === '.mov' ? resolve(outPath) : join(projectDir, 'subtitles.mov');
    await renderProject(projectDir, alpha, { fps, format: 'mov' });
    if (ext === '.mp4') {
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-i', videoPath, '-i', alpha,
        '-filter_complex', `[0:v]scale=${width}:${height},setsar=1,fps=${fps}[base];[base][1:v]overlay=format=auto:eof_action=pass,format=yuv420p[v]`,
        '-map', '[v]', '-map', '0:a?', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-profile:v', 'high',
        ...(video.audio === 'aac' ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k']),
        '-movflags', '+faststart', '-t', String(duration), outPath,
      ]);
    }
    const uniqueStates = new Set(cues.map(cue => JSON.stringify([cue.text, pipModeForCue(scenes, cue), lightModeForCue(scenes, cue)]))).size;
    return { uniqueStates, frames: Math.round(duration * fps), outPath };
  } finally {
    rmSync(projectDir, { recursive: true, force: true });
  }
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const opt = name => {
    const i = args.indexOf(name);
    return i < 0 ? undefined : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true);
  };

  if (cmd === 'plan') {
    const transcriptPath = args[1];
    if (!transcriptPath) {
      console.error('usage: node subtitles.mjs plan <transcript.json> [--fixes fixes.json] [--out cues.json] [--srt out.srt] [--max-chars 12]');
      process.exit(1);
    }
    const tr = JSON.parse(readFileSync(resolve(transcriptPath), 'utf8'));
    const fixes = opt('--fixes') ? JSON.parse(readFileSync(resolve(opt('--fixes')), 'utf8')) : [];
    const presetNameInit = typeof opt('--preset') === 'string' ? opt('--preset') : 'f1-cream-round';
    const orientArg = String(opt('--orientation') || '').toLowerCase();
    const isLandscapePlan = orientArg === 'landscape' || orientArg === '16:9' || orientArg === 'horizontal' || orientArg === 'standard' || orientArg === '4:3' || orientArg === '4x3';
    const loadedPreset = loadPreset(presetNameInit);
    const effPlanPreset = resolveSubtitlePreset(loadedPreset, isLandscapePlan ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 });
    const maxChars = opt('--max-chars') ? Number(opt('--max-chars')) : (effPlanPreset.maxCharsPerLine || (isLandscapePlan ? 22 : 12));
    const words = normalizeWords(tr.words, fixes);
    const cues = segmentWords(words, { maxChars });
    const outJson = opt('--out') ? resolve(opt('--out')) : join(dirname(resolve(transcriptPath)), 'subtitles.json');
    const outSrt = opt('--srt') ? resolve(opt('--srt')) : join(dirname(resolve(transcriptPath)), 'subtitles.srt');
    mkdirSync(dirname(outJson), { recursive: true });
    const presetName = typeof opt('--preset') === 'string' ? opt('--preset') : 'f1-cream-round';
    writeFileSync(outJson, JSON.stringify({ preset: presetName, cues }, null, 2));
    writeFileSync(outSrt, formatSrt(cues));
    console.log(`${cues.length} subtitle cues -> ${outJson} & ${outSrt}`);
    return;
  }

  if (cmd === 'align') {
    const transcriptPath = args[1];
    const linesPath = args[2];
    if (!transcriptPath || !linesPath) {
      console.error('usage: node subtitles.mjs align <transcript.json> <lines.txt> [--fixes fixes.json] [--out subtitles.json] [--srt subtitles.srt]');
      process.exit(1);
    }
    const tr = JSON.parse(readFileSync(resolve(transcriptPath), 'utf8'));
    const fixes = opt('--fixes') ? JSON.parse(readFileSync(resolve(opt('--fixes')), 'utf8')) : [];
    const words = normalizeWords(tr.words, fixes);
    const lines = readFileSync(resolve(linesPath), 'utf8').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const cues = alignLinesToWords(words, lines);
    const outJson = opt('--out') ? resolve(opt('--out')) : join(dirname(resolve(transcriptPath)), 'subtitles.json');
    const outSrt = opt('--srt') ? resolve(opt('--srt')) : join(dirname(resolve(transcriptPath)), 'subtitles.srt');
    mkdirSync(dirname(outJson), { recursive: true });
    const presetName = typeof opt('--preset') === 'string' ? opt('--preset') : 'f1-cream-round';
    writeFileSync(outJson, JSON.stringify({ preset: presetName, cues }, null, 2));
    writeFileSync(outSrt, formatSrt(cues));
    console.log(`${cues.length} aligned subtitle cues -> ${outJson} & ${outSrt}`);
    return;
  }

  if (cmd === 'render') {
    const videoPath = args[1];
    const cuesPath = args[2];
    const outPath = args[3];
    if (!videoPath || !cuesPath || !outPath) {
      console.error('usage: node subtitles.mjs render <video.mp4> <subtitles.json> <out.mp4|out.mov> [--preset f1-cream-round] [--scenes episode.json]');
      process.exit(1);
    }
    const data = JSON.parse(readFileSync(resolve(cuesPath), 'utf8'));
    const cues = Array.isArray(data) ? data : data.cues;
    const preset = loadPreset(opt('--preset') || data.preset || 'f1-cream-round');
    const scenes = opt('--scenes') ? (JSON.parse(readFileSync(resolve(opt('--scenes')), 'utf8')).scenes || []) : [];
    const started = Date.now();
    const res = await renderSubtitleLayer({
      videoPath: resolve(videoPath),
      cues,
      preset,
      outPath: resolve(outPath),
      scenes,
    });
    const took = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`rendered ${res.frames} frames (${res.uniqueStates} unique cues) in ${took}s -> ${res.outPath}`);
    return;
  }

  console.error('usage: node subtitles.mjs <plan|render> ...');
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}

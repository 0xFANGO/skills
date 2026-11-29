#!/usr/bin/env node
// transcribe.mjs: word-timed transcript of a talking-head recording (Chinese & English), plus video geometry.
//
// Usage:
//   node transcribe.mjs talk.mp4 [transcript.json] [--engine whisper|elevenlabs] [--language zh|en|auto]
//
// Writes transcript.json:
//   { video: { file, width, height, fps, duration }, engine, words: [{ text, start, end }], lines: [{ start, end, text }] }
//
// Local-first: auto-detects `whisper-cli` / `whisper-cpp` and models in:
//   $WHISPER_MODEL, ~/.cache/whisper-cpp, ~/.cache/whisper, ~/.cache/whisper.cpp, /opt/homebrew/share/whisper-cpp
// Needs: node >= 18, ffmpeg, ffprobe.

import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { pathToFileURL } from 'node:url';

const SENTENCE_END_RE = /[。？！.?!…]["”’')\]】》]*$/;
const CLAUSE_PUNCT_RE = /[，、；：,:;—]["”’')\]】》]*$/;
const EN_ABBREV_RE = /^(Mr|Mrs|Ms|Dr|St|vs|etc|e\.g|i\.e)\.$/i;
const CJK_CHAR_RE = /[\u3400-\u9fff\uf900-\ufaff]/;

export function punctWeight(text) {
  const s = String(text || '').trim();
  if (SENTENCE_END_RE.test(s) && !EN_ABBREV_RE.test(s)) return 1.0;
  if (CLAUSE_PUNCT_RE.test(s)) return 0.6;
  return 0;
}

export function joinTokens(tokens) {
  let out = '';
  for (const raw of tokens) {
    const t = String(raw || '').trim();
    if (!t) continue;
    if (!out) { out = t; continue; }
    const prevLast = out[out.length - 1];
    const currFirst = t[0];
    const noSpace =
      CJK_CHAR_RE.test(prevLast) && CJK_CHAR_RE.test(currFirst) ||
      /^[，。？！、；：”’）】》.,!?;:)\]]/.test(currFirst) ||
      /[“‘（【《(\[]$/.test(prevLast);
    out += (noSpace ? '' : ' ') + t;
  }
  return out;
}


const SPECIAL_TOKEN_RE = /^\[.*\]$|^\(.*\)$/;
const STANDALONE_PUNCT_RE = /^[，。？！、；：”’）】》,.!?;:)\]—…]+$/;
const LATIN_CONT_RE = /^[A-Za-z0-9_.'-]+$/;

export function extractWhisperTokens(transcription) {
  const words = [];
  for (const seg of transcription || []) {
    const tokens = Array.isArray(seg.tokens) && seg.tokens.length
      ? seg.tokens
      : [{ text: seg.text, offsets: seg.offsets }];
    for (const tok of tokens) {
      const raw = String(tok.text ?? '');
      const trimmed = raw.trim();
      if (!trimmed || SPECIAL_TOKEN_RE.test(trimmed)) continue;
      const start = (tok.offsets?.from ?? 0) / 1000;
      const end = Math.max(start, (tok.offsets?.to ?? tok.offsets?.from ?? 0) / 1000);
      const prev = words[words.length - 1];
      if (prev && STANDALONE_PUNCT_RE.test(trimmed)) {
        prev.text += trimmed;
        prev.end = Math.max(prev.end, end);
        continue;
      }
      // Glue BPE Latin subwords when token does not start with whitespace (e.g. "AGENTS" + ".md")
      if (prev && !/^\s/.test(raw) && LATIN_CONT_RE.test(trimmed) && /[A-Za-z0-9_.\-]$/.test(prev.text)) {
        prev.text += trimmed;
        prev.end = Math.max(prev.end, end);
        continue;
      }
      words.push({ text: trimmed, start, end });
    }
  }
  return words;
}

export function splitLines(words, { pauseGap = 1.0 } = {}) {
  const lines = [];
  let cur = [];
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i + 1];
    const text = String(w.text || '').trim();
    const sentenceEnd = SENTENCE_END_RE.test(text) && !EN_ABBREV_RE.test(text);
    const clauseBreak = CLAUSE_PUNCT_RE.test(text) && (w.end - cur[0].start >= 1.8);
    const longPause = next && (next.start - w.end > pauseGap);
    if (!next || sentenceEnd || clauseBreak || longPause) {
      lines.push({
        start: cur[0].start,
        end: w.end,
        text: joinTokens(cur.map(x => x.text)),
      });
      cur = [];
    }
  });
  return lines;
}

export function findWhisperModel(envModel = process.env.WHISPER_MODEL) {
  if (envModel && existsSync(envModel)) return envModel;
  const dirs = [
    join(homedir(), '.cache', 'whisper-cpp'),
    join(homedir(), '.cache', 'whisper'),
    join(homedir(), '.cache', 'whisper.cpp'),
    '/opt/homebrew/share/whisper-cpp',
    '/usr/local/share/whisper-cpp',
  ];
  const rank = f => {
    const order = ['large-v3-turbo', 'large', 'medium', 'small', 'base', 'tiny'];
    const idx = order.findIndex(s => f.includes(s));
    return idx < 0 ? order.length : idx;
  };
  const found = [];
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      if (/^ggml-.*\.bin$/.test(f) && !/silero|vad/.test(f)) found.push(join(dir, f));
    }
  }
  found.sort((a, b) => rank(basename(a)) - rank(basename(b)));
  return found[0] || null;
}

export function warpWordsBySilences(words, quiet, duration) {
  if (!words.length) return [];
  let states = new Map([[-1, { cost: 0, pick: [] }]]);
  for (const [a, b] of quiet) {
    if (a < 0.05 || b > duration - 0.05) continue;
    const m = (a + b) / 2;
    const next = new Map(states);
    const cands = [];
    for (let i = 0; i < words.length - 1; i++) {
      const d = Math.abs(words[i].end - m);
      if (d < 1.5) cands.push([i, d - punctWeight(words[i].text) - 0.5]);
    }
    for (const [last, st] of states) {
      for (const [i, c] of cands) {
        if (i <= last) continue;
        const cost = st.cost + c;
        const prev = next.get(i);
        if (!prev || cost < prev.cost) next.set(i, { cost, pick: [...st.pick, [i, a, b]] });
      }
    }
    states = next;
  }
  const picks = [...states.values()].sort((x, y) => x.cost - y.cost)[0].pick;
  const head = quiet.find(([a]) => a < 0.05)?.[1] ?? words[0].start;
  const tail = quiet.find(([, b]) => b > duration - 0.05)?.[0] ?? words.at(-1).end;
  const first = words[0].start;
  const last = words.at(-1).end;
  const anchors = [
    { xe: first, xs: first, left: head, right: head },
    ...picks.map(([i, a, b]) => ({ xe: words[i].end, xs: words[i + 1].start, left: a, right: b })),
    { xe: last, xs: last, left: tail, right: tail },
  ];
  const warp = (x, isEnd) => {
    const k = anchors.findIndex(p => x < p.xs || (isEnd && x <= p.xe));
    const lo = anchors[k === -1 ? anchors.length - 1 : k - 1];
    const hi = k === -1 ? null : anchors[k];
    if (hi && x > hi.xe) return hi.left;
    if (!hi) return lo.right + (x - lo.xs);
    if (!lo) return Math.max(0, hi.left - (hi.xe - x));
    return lo.right + (x - lo.xs) * (hi.left - lo.right) / Math.max(1e-6, hi.xe - lo.xs);
  };
  return words.map(w => {
    const start = warp(w.start, false);
    const end = Math.max(start, warp(w.end, true));
    return { text: w.text, start, end };
  });
}

async function main() {
  const args = process.argv.slice(2);
  const opt = name => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
  const positional = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
  const [input, out = 'transcript.json'] = positional;
  if (!input) {
    console.error('usage: node transcribe.mjs talk.mp4 [transcript.json] [--engine whisper|elevenlabs] [--language zh|en|auto]');
    process.exit(1);
  }
  if (!existsSync(input)) { console.error(`${input} not found`); process.exit(1); }

  const probe = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'stream=codec_type,width,height,avg_frame_rate:stream_side_data=rotation:format=duration',
    '-of', 'json',
    input,
  ]).toString());
  const vs = probe.streams.find(s => s.codec_type === 'video');
  if (!probe.streams.some(s => s.codec_type === 'audio')) {
    console.error(`${input} has no audio track: nothing to transcribe`);
    process.exit(1);
  }
  let width = vs?.width, height = vs?.height;
  const rot = Math.abs(Number(vs?.side_data_list?.find(d => d.rotation !== undefined)?.rotation || 0));
  if (rot === 90 || rot === 270) [width, height] = [height, width];
  const [n, d] = String(vs?.avg_frame_rate || '30/1').split('/').map(Number);
  const fps = Math.round((n / (d || 1)) * 100) / 100;
  const duration = Number(probe.format.duration);

  const tmp = mkdtempSync(join(tmpdir(), 'fango-tr-'));
  const wav = join(tmp, 'a.wav');
  const mp3 = join(tmp, 'a.mp3');
  const has = cmd => spawnSync('which', [cmd]).status === 0;
  const whisperBin = ['whisper-cli', 'whisper-cpp'].find(has);
  const modelPath = findWhisperModel();
  const available = {
    whisper: Boolean(whisperBin && modelPath),
    elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY),
  };
  const engine = opt('--engine') || Object.keys(available).find(k => available[k]);
  if (!engine || !available[engine]) {
    console.error([
      engine ? `engine "${engine}" is not available.` : 'no transcription engine available.',
      '  local whisper.cpp: brew install whisper-cpp, place ggml-*.bin in ~/.cache/whisper-cpp/ (or set WHISPER_MODEL)',
      '  ElevenLabs:        export ELEVENLABS_API_KEY=...',
    ].join('\n'));
    rmSync(tmp, { recursive: true, force: true });
    process.exit(1);
  }

  let words = [];
  try {
    if (engine === 'whisper') {
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', input, '-vn', '-ar', '16000', '-ac', '1', wav]);
      const lang = opt('--language') || (/\.en\.bin$/.test(modelPath) ? 'en' : 'zh');
      execFileSync(whisperBin, [
        '-m', modelPath, '-f', wav, '-l', lang, '-ojf', '-of', join(tmp, 'w'), '-np',
      ], { stdio: ['ignore', 'ignore', 'pipe'] });
      const j = JSON.parse(readFileSync(join(tmp, 'w.json'), 'utf8'));
      words = extractWhisperTokens(j.transcription);
      const log = spawnSync('ffmpeg', ['-v', 'info', '-i', wav, '-af', 'silencedetect=noise=-35dB:d=0.18', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
      const quiet = [...log.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]);
      words = warpWordsBySilences(words, quiet, duration);
    } else if (engine === 'elevenlabs') {
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', input, '-vn', '-ac', '1', '-b:a', '96k', mp3]);
      const form = new FormData();
      form.append('model_id', 'scribe_v2');
      form.append('file', new Blob([readFileSync(mp3)], { type: 'audio/mpeg' }), 'audio.mp3');
      form.append('timestamps_granularity', 'word');
      const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
        method: 'POST',
        headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY },
        body: form,
        signal: AbortSignal.timeout(300_000),
      });
      if (!res.ok) throw new Error(`elevenlabs -> ${res.status} ${(await res.text()).slice(0, 300)}`);
      const j = await res.json();
      words = (j.words || []).filter(w => w.type === 'word').map(w => ({ text: w.text.trim(), start: w.start, end: w.end }));
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  if (!words.length) { console.error('no speech found in the recording'); process.exit(1); }
  const r2 = v => Math.round(v * 100) / 100;
  words = words.map(w => ({ text: w.text, start: r2(Math.max(0, w.start)), end: r2(Math.min(duration, w.end)) }));
  const lines = splitLines(words);

  writeFileSync(out, JSON.stringify({
    video: { file: basename(input), width, height, fps, duration: r2(duration) },
    engine,
    model: engine === 'whisper' ? basename(modelPath) : 'scribe_v2',
    words,
    lines,
  }, null, 2));

  const fmtT = s => s.toFixed(2).padStart(6);
  console.log(`${basename(input)}: ${width}x${height}, ${fps} fps, ${duration.toFixed(2)} s · ${words.length} words, ${lines.length} lines (${engine}) -> ${resolve(out)}`);
  for (const l of lines) console.log(`${fmtT(l.start)} -> ${fmtT(l.end)}  ${l.text}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}

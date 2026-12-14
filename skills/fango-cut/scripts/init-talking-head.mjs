#!/usr/bin/env node
// init-talking-head.mjs: One-command standardized talking-head workflow scaffold.
// Prepares a production-ready framed-ip episode directory with unified output layout:
//   <outputDir>/<slug>/
//     ├── <slug>.mp4            # Final rendered video (deliverable root)
//     ├── <slug>.srt            # Matching subtitle file
//     └── _work/                # Intermediate editing workspace (or flat with --flat)
//         ├── episode.json
//         ├── transcript.json
//         ├── fixes.json
//         └── assets/

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkTopWave } from './portrait-plan.mjs';
import { probeVideo } from './subtitles.mjs';
import { resolveEpisodeDirs, resolveMascotSetting } from './config.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = resolve(SCRIPT_DIR, '..');
const TEMPLATE_DIR = join(SKILL_DIR, 'templates', 'talking-head-standard');
const SENTENCE_END_RE = /[。？！.?!…]$/;

export function collectSentenceBoundaries(transcript) {
  const bounds = [];
  if (Array.isArray(transcript?.words) && transcript.words.length) {
    for (const w of transcript.words) {
      const text = String(w?.text || '').trim();
      const end = Number(w?.end);
      if (text && Number.isFinite(end) && end > 0.2 && SENTENCE_END_RE.test(text)) {
        bounds.push(Number(end.toFixed(3)));
      }
    }
  }
  if (!bounds.length && Array.isArray(transcript?.lines)) {
    for (const line of transcript.lines) {
      const end = Number(line?.end);
      if (Number.isFinite(end) && end > 0.2) {
        bounds.push(Number(end.toFixed(3)));
      }
    }
  }
  return [...new Set(bounds)].sort((a, b) => a - b);
}

export function computeHookEnd(transcript, duration) {
  const dur = Math.max(0.05, Number(duration || 36));
  const bounds = collectSentenceBoundaries(transcript);
  const hit = bounds.find(t => t >= 1.3 && t <= 3.6);
  if (hit !== undefined && hit <= Math.max(0, dur - 0.15)) {
    return Number(hit.toFixed(2));
  }
  return Number(Math.min(2.2, Math.max(0.05, dur * 0.35)).toFixed(2));
}

function snapCut(targetSec, bounds, { min = 0, max }) {
  if (!bounds.length) return Number(Math.max(min, Math.min(max, targetSec)).toFixed(2));
  let best = null;
  let bestDist = Infinity;
  for (const b of bounds) {
    if (b < min || b > max) continue;
    const d = Math.abs(b - targetSec);
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  if (best !== null && bestDist <= 2.4) return Number(best.toFixed(2));
  return Number(Math.max(min, Math.min(max, targetSec)).toFixed(2));
}

export function buildTalkingHeadSkeleton({
  title = 'Untitled Episode',
  palette = 'Y1',
  mood = 'workflow',
  beauty = 'natural',
  handle = '',
  cta = '',
  mascot = undefined,
  sticker = undefined,
  avatar = undefined,
  videoRel = './talk.mp4',
  transcriptRel = './transcript.json',
  fixesRel = './fixes.json',
  duration = 36,
  topWave = undefined,
  transcript = null,
} = {}) {
  const tpl = JSON.parse(readFileSync(join(TEMPLATE_DIR, 'episode.template.json'), 'utf8'));
  const dur = Math.max(0.05, Number(duration || 36));
  const bounds = collectSentenceBoundaries(transcript);
  const bgmEnterAt = computeHookEnd(transcript, dur);

  let scenes;
  if (dur < 2.8) {
    scenes = [
      { id: 'S01', from: 0, to: Number(dur.toFixed(2)), mode: 'speaker' },
    ];
  } else if (dur < 18) {
    const c1 = snapCut(Math.min(dur - 0.8, Math.max(1.2, bgmEnterAt + 0.4)), bounds, { min: 0.8, max: dur - 0.8 });
    scenes = [
      { id: 'S01', from: 0, to: c1, mode: 'speaker' },
      { id: 'S02', from: c1, to: Number(dur.toFixed(2)), mode: 'speaker' },
    ];
  } else if (dur < 24) {
    const c1 = snapCut(Math.max(2.2, bgmEnterAt + 0.5), bounds, { min: 1.6, max: dur * 0.30 });
    const c2 = snapCut(dur * 0.48, bounds, { min: c1 + 2.0, max: dur * 0.65 });
    const c3 = snapCut(c2 + 2.4, bounds, { min: c2 + 1.4, max: dur - 2.0 });
    scenes = [
      { id: 'S01', from: 0, to: c1, mode: 'speaker' },
      { id: 'S02', from: c1, to: c2, mode: 'speaker' },
      { id: 'S03', from: c2, to: c3, mode: 'speaker', template: 'frostedBeat', num: '01.', title: '', bgmPause: true },
      { id: 'S04', from: c3, to: Number(dur.toFixed(2)), mode: 'speaker' },
    ];
  } else {
    const c1 = snapCut(Math.max(2.4, bgmEnterAt + 0.6), bounds, { min: 1.8, max: dur * 0.24 });
    const c2 = snapCut(dur * 0.46, bounds, { min: c1 + 2.5, max: dur * 0.62 });
    const c3 = snapCut(c2 + 2.6, bounds, { min: c2 + 1.5, max: dur - 4.5 });
    const c4 = snapCut(dur - 2.5, bounds, { min: c3 + 2.0, max: dur - 1.8 });
    scenes = [
      { id: 'S01', from: 0, to: c1, mode: 'speaker' },
      { id: 'S02', from: c1, to: c2, mode: 'speaker' },
      { id: 'S03', from: c2, to: c3, mode: 'speaker', template: 'frostedBeat', num: '01.', title: '', bgmPause: true },
      { id: 'S04', from: c3, to: c4, mode: 'speaker' },
      { id: 'S05', from: c4, to: Number(dur.toFixed(2)), mode: 'speaker', template: 'irisSignoff', ...(handle ? { handle } : {}), ...(cta ? { cta } : {}) },
    ];
  }

  const episode = {
    title,
    theme: 'framed-ip',
    orientation: 'portrait',
    palette,
    beauty: beauty === false || String(beauty).toLowerCase() === 'off' ? 'off' : String(beauty || 'natural').toLowerCase(),
    autoReframe: true,
    backgroundBokeh: true,
    backgroundStyle: 'studio-warm',
    ...(handle ? { handle } : {}),
    ...(cta ? { cta } : {}),
    ...(mascot !== undefined ? { mascot } : (sticker !== undefined ? { sticker } : {})),
    ...(avatar !== undefined ? { avatar } : {}),
    video: videoRel,
    transcript: transcriptRel,
    fixes: fixesRel,
    audio: {
      ...tpl.audio,
      mood,
      bgmEnterAt,
    },
    scenes,
  };
  if (topWave !== undefined) {
    const issues = checkTopWave(topWave, dur);
    if (issues.length) throw new Error(issues.join(' / '));
    episode.topWave = topWave;
    episode.subtitlePreset = 's4-top-wave';
    // Start with clean speech. Add a licensed bed explicitly after the cut.
    episode.audio = { bgm: false, sfx: false };
    episode.scenes = [{ id: 'S01', from: 0, to: dur, mode: 'speaker' }];
  }
  return episode;
}

export function scaffoldTalkingHeadEpisode(videoPath, {
  outDir = null,
  slug = null,
  title = null,
  palette = null,
  mood = null,
  beauty = undefined,
  handle = undefined,
  cta = undefined,
  mascot = undefined,
  sticker = undefined,
  avatar = undefined,
  topWave = undefined,
  transcriptPath = null,
  cleanNoise = false,
  skipTranscribe = false,
  flat = false,
  language = 'zh',
  cwd = process.cwd(),
  env = process.env,
} = {}) {
  const absVideo = resolve(videoPath);
  if (!existsSync(absVideo)) throw new Error(`Video not found: ${videoPath}`);

  const resolvedTitle = title || basename(absVideo).replace(/\.[^.]+$/, '');
  const { config, epDir, workDir, renderPath } = resolveEpisodeDirs({
    outDir,
    slug: slug || resolvedTitle,
    flat,
    cwd,
    env,
  });

  mkdirSync(epDir, { recursive: true });
  mkdirSync(workDir, { recursive: true });
  mkdirSync(join(workDir, 'assets'), { recursive: true });

  let activeVideo = absVideo;
  if (cleanNoise) {
    const cleanedPath = join(workDir, `${basename(absVideo, '.mp4')}-clean.mp4`);
    const cleanScript = join(SCRIPT_DIR, 'clean-mouth-noise.py');
    execFileSync(config.python, [cleanScript, '--input', absVideo, '--output', cleanedPath], { stdio: 'inherit' });
    activeVideo = cleanedPath;
  }

  const targetTranscript = join(workDir, 'transcript.json');
  if (transcriptPath) {
    const absTr = resolve(transcriptPath);
    if (!existsSync(absTr)) throw new Error(`Transcript not found: ${transcriptPath}`);
    if (absTr !== targetTranscript) copyFileSync(absTr, targetTranscript);
  } else if (!skipTranscribe && !existsSync(targetTranscript)) {
    const trScript = join(SCRIPT_DIR, 'transcribe.mjs');
    execFileSync('node', [trScript, activeVideo, targetTranscript, '--language', language], { stdio: 'inherit' });
  }

  const fixesPath = join(workDir, 'fixes.json');
  if (!existsSync(fixesPath)) {
    copyFileSync(join(TEMPLATE_DIR, 'fixes.template.json'), fixesPath);
  }

  const vid = probeVideo(activeVideo);
  const transcript = existsSync(targetTranscript)
    ? JSON.parse(readFileSync(targetTranscript, 'utf8'))
    : null;

  const relVideo = relative(workDir, activeVideo);
  const videoRel = relVideo.startsWith('..') ? relVideo : `./${relVideo}`;

  const episode = buildTalkingHeadSkeleton({
    topWave,
    title: resolvedTitle,
    palette: palette || config.palette,
    mood: mood || config.mood,
    beauty: beauty !== undefined ? beauty : config.beauty,
    handle: handle !== undefined ? handle : config.handle,
    cta: cta !== undefined ? cta : config.cta,
    mascot: mascot !== undefined ? mascot : (sticker !== undefined ? undefined : config.mascot),
    sticker: mascot === undefined ? sticker : undefined,
    avatar: avatar !== undefined ? avatar : config.avatar,
    videoRel,
    transcriptRel: existsSync(targetTranscript) ? './transcript.json' : undefined,
    fixesRel: './fixes.json',
    duration: vid.duration,
    transcript,
  });

  if (!episode.transcript) delete episode.transcript;
  if (activeVideo !== absVideo) episode.sourceVideo = relative(workDir, absVideo);

  const epPath = join(workDir, 'episode.json');
  writeFileSync(epPath, JSON.stringify(episode, null, 2) + '\n');

  return {
    epDir,
    workDir,
    epPath,
    renderPath,
    transcriptPath: existsSync(targetTranscript) ? targetTranscript : null,
    fixesPath,
    videoPath: activeVideo,
    duration: vid.duration,
    bgmEnterAt: episode.audio.bgmEnterAt ?? 0,
    sceneCount: episode.scenes.length,
    usesDemoMascot: resolveMascotSetting(episode) === undefined || episode.avatar === undefined,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const videoArg = args.find(a => !a.startsWith('--'));
  const has = f => args.includes(f);
  const opt = f => {
    const i = args.indexOf(f);
    return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
  };
  if (!videoArg || has('--help') || has('-h')) {
    console.error([
      'usage: node init-talking-head.mjs <talk.mp4> [options]',
      '',
      'options:',
      '  --out-dir <dir>         Episode output directory (overrides FANGO_CUT_OUTPUT_DIR and .fango-cut.json)',
      '  --slug <name>           Folder and deliverable filename under outputDir (defaults to --title or video stem)',
      '  --title "<text>"        Episode cover title',
      '  --top-wave <file>       Portrait chapter JSON [{at,label}, ...], high contrast captions, explicit music',
      '  --palette <Y1..Y6>      framed-ip frame palette (default: config or Y1)',
      '  --beauty <preset|off>   Portrait beauty preset: natural | warm | off (default: config or natural)',
      '  --no-beauty             Disable FFmpeg beauty filter when raw footage is already beauty-filtered',
      '  --mood <name>           Audio bed mood (default: config or workflow)',
      '  --handle "<@name>"      Creator handle for signoff card (default: config or empty)',
      '  --cta "<text>"          Signoff CTA label (default: config or empty)',
      '  --mascot <path|false>   Custom progress-bar mascot image path, or false to disable',
      '  --sticker <path|false>  Legacy alias for --mascot',
      '  --avatar <path|false>   Custom signoff avatar image path, or false to disable',
      '  --no-mascot             Disable built-in demo mascot and avatar (clean text progress bar)',
      '  --transcript <path>     Reuse an existing transcript.json',
      '  --clean-noise           Run mouth-noise cleanup before scaffolding',
      '  --skip-transcribe       Skip Whisper ASR',
      '  --edit                  Launch the visual editor when the first cut is ready',
      '  --flat                  Keep work files at episode root instead of _work/',
      '  --language <zh|en|auto> ASR language (default: zh)',
    ].join('\n'));
    process.exit(has('--help') || has('-h') ? 0 : 1);
  }
  const parseAssetFlag = (flag) => {
    if (has('--no-mascot')) return false;
    const val = opt(flag);
    if (val === null) return undefined;
    if (['false', 'off', 'none'].includes(val.trim().toLowerCase())) return false;
    return val;
  };
  if (has('--edit')) {
    const title = opt('--title') || basename(resolve(videoArg)).replace(/\.[^.]+$/, '');
    const { workDir } = resolveEpisodeDirs({ outDir: opt('--out-dir'), slug: opt('--slug') || title, flat: has('--flat') });
    const existing = join(workDir, 'episode.json');
    if (existsSync(existing)) {
      const episode = JSON.parse(readFileSync(existing, 'utf8'));
      const requested = realpathSync(resolve(videoArg));
      const matches = [episode.video, episode.sourceVideo].some(file => {
        if (typeof file !== 'string') return false;
        const candidate = resolve(workDir, file);
        return existsSync(candidate) && realpathSync(candidate) === requested;
      });
      if (!matches) throw new Error('This output directory already contains an edit for different footage. Choose another --out-dir, or open the existing episode.json with editor-server.mjs.');
      console.log('Opening existing edit: ' + existing);
      const { launchEditor } = await import('./editor-server.mjs');
      await launchEditor(existing);
      return;
    }
  }
  const res = scaffoldTalkingHeadEpisode(videoArg, {
    outDir: opt('--out-dir'),
    slug: opt('--slug'),
    title: opt('--title'),
    palette: opt('--palette'),
    topWave: opt('--top-wave') ? JSON.parse(readFileSync(opt('--top-wave'), 'utf8')) : undefined,
    mood: opt('--mood'),
    beauty: has('--no-beauty') ? 'off' : (opt('--beauty') !== null ? opt('--beauty') : undefined),
    handle: opt('--handle') !== null ? opt('--handle') : undefined,
    cta: opt('--cta') !== null ? opt('--cta') : undefined,
    mascot: parseAssetFlag('--mascot'),
    sticker: opt('--mascot') === null && !has('--no-mascot') ? parseAssetFlag('--sticker') : undefined,
    avatar: parseAssetFlag('--avatar'),
    transcriptPath: opt('--transcript'),
    cleanNoise: has('--clean-noise'),
    skipTranscribe: has('--skip-transcribe'),
    flat: has('--flat'),
    language: opt('--language') || 'zh',
  });
  if (has('--edit')) {
    const { launchEditor } = await import('./editor-server.mjs');
    await launchEditor(res.epPath);
    return;
  }
  const quoteArg = value => "'" + value.replaceAll("'", "'\\''") + "'";
  console.log(JSON.stringify({
    ...res,
    beautyCheck: 'Inspect raw footage before rendering: if camera/app beauty smoothing is already sufficient, set beauty to "off" (or pass --no-beauty) to avoid double-smoothing.',
    ...(res.usesDemoMascot ? {
      mascotCheck: 'framed-ip currently falls back to the built-in 0xFANGO demo mascot/avatar (demo use only). Before publishing, ask the user whether to plug in their own IP/logo (--mascot/--avatar or .fango-cut.json) or disable them (--no-mascot / "mascot": false, "avatar": false).',
    } : {}),
    nextSteps: [
      `node ${quoteArg(join(SCRIPT_DIR, 'editor-server.mjs'))} ${quoteArg(res.epPath)}`,
      `node ${quoteArg(join(SCRIPT_DIR, 'compose.mjs'))} ${quoteArg(res.epPath)} --check`,
      `node ${quoteArg(join(SCRIPT_DIR, 'compose.mjs'))} ${quoteArg(res.epPath)} --audio-preview ${quoteArg(join(res.workDir, 'audio-preview.mp3'))}`,
      `node ${quoteArg(join(SCRIPT_DIR, 'compose.mjs'))} ${quoteArg(res.epPath)} --sheet ${quoteArg(join(res.workDir, 'sheet.jpg'))}`,
      `node ${quoteArg(join(SCRIPT_DIR, 'compose.mjs'))} ${quoteArg(res.epPath)} --render ${quoteArg(res.renderPath)}`,
    ],
  }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(err => { console.error(err.message); process.exitCode = 1; });
}

#!/usr/bin/env node
// audio-mix.mjs: Automatic music bed + restrained editorial SFX mixer & license QA for fango-cut.
// Consumes a local audio-library catalog.json (CC0-1.0 / Apache-2.0 / MIT / verified commercial).
// Enforces:
//   - Hard rejection of non-commercial / forbidden licenses (CC-BY-NC, BBC RemArc, Apple SLA, etc.)
//   - Plain A-roll speaker jump cuts receive ZERO SFX
//   - Restraint-first SFX scheduling (`framed-editorial` <= 5 auto cues/min, >= 0.85s spacing)
//   - Surgical vocal-pocket EQ + gentle optical sidechain ducking + subtractive muteRanges
//   - Two-pass linear EBU R128 loudnorm (-14 LUFS portrait, -16 LUFS landscape, TP <= -1.0 dBTP)

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProjectConfig } from './config.mjs';

function resolveDefaultAudioLibraryDir() {
  try {
    const cfg = loadProjectConfig();
    if (cfg.audioLibrary) return cfg.audioLibrary;
  } catch {
    // Ignore invalid cwd config during module import; explicit callers can validate separately.
  }
  const xdgDefault = join(homedir(), '.local', 'share', 'fango-cut', 'audio-library');
  if (existsSync(xdgDefault)) return xdgDefault;
  const legacyDir = join(homedir(), 'LocalServices', 'audio-library');
  if (existsSync(legacyDir)) return legacyDir;
  return xdgDefault;
}

export const DEFAULT_AUDIO_LIBRARY_DIR = resolveDefaultAudioLibraryDir();

export const ALLOWED_LICENSES = new Set([
  'CC0-1.0',
  'Apache-2.0',
  'MIT',
  'Pixabay Content License',
  'Sonniss GDC Royalty-Free',
  'Mixkit Sound Effects Free License',
]);

export const BLOCKED_LICENSE_RE = /(cc-by-nc|non-?commercial|remarc|apple\s*sla|research-only|wavcaps)/i;

const VALID_SFX_DENSITIES = new Set(['normal', 'minimal', 'off']);
const VALID_SFX_PACKS = new Set(['zine-foley', 'warm-minimal', 'framed-editorial', 'broadcast-chime', 'landscape-screencast', 'tactile-explainer', 'variety-emotion', 'studio-tactile', 'off']);

const DEFAULT_MOOD_PRESETS = {
  workflow: 'focus-tech/lofi-rhodes-boombap-86bpm',
  default: 'focus-tech/lofi-rhodes-boombap-86bpm',
  story: 'warm-story/acoustic-warm-bass-84bpm',
  personal: 'warm-story/acoustic-warm-bass-84bpm',
  chat: 'warm-story/neosoul-guitar-brush-78bpm',
  chill: 'warm-story/neosoul-guitar-brush-78bpm',
  jazz: 'warm-story/cafe-jazz-piano-90bpm',
  acoustic: 'focus-tech/clean-acoustic-shaker-92bpm',
  tech: 'focus-tech/warm-synth-pulse-98bpm',
  deep: 'focus-tech/warm-synth-pulse-98bpm',
  curious: 'tension-curious/marimba-pluck-inquiry-90bpm',
  pitfall: 'tension-curious/marimba-pluck-inquiry-90bpm',
  groove: 'upbeat-groove/rhodes-workbench-96bpm',
  demo: 'upbeat-groove/rhodes-workbench-96bpm',
};

const DISCOURAGED_AUTO_BGM = new Set([
  'upbeat-groove/indie-electro-breeze-108bpm',
]);

export function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

export function isCommercialSafeLicense(license) {
  if (!license || typeof license !== 'string') return false;
  const trimmed = license.trim();
  if (!trimmed || BLOCKED_LICENSE_RE.test(trimmed)) return false;
  return ALLOWED_LICENSES.has(trimmed);
}

export function loadAudioCatalog(libraryDir = DEFAULT_AUDIO_LIBRARY_DIR) {
  const libDir = resolve(libraryDir || DEFAULT_AUDIO_LIBRARY_DIR);
  const catPath = join(libDir, 'catalog.json');
  if (!existsSync(catPath)) return null;
  const raw = JSON.parse(readFileSync(catPath, 'utf8'));
  const bgmById = new Map();
  for (const item of raw.bgm || []) {
    if (item?.id) bgmById.set(item.id, item);
    for (const a of item?.aliases || []) {
      if (a && !bgmById.has(a)) bgmById.set(a, item);
    }
  }
  const sfxById = new Map();
  for (const item of raw.sfx || []) {
    if (item?.id) sfxById.set(item.id, item);
    for (const a of item?.aliases || []) {
      if (a && !sfxById.has(a)) sfxById.set(a, item);
    }
  }
  return { libraryDir: libDir, catPath, raw, bgmById, sfxById };
}

export function normalizeMuteRanges(rawRanges) {
  const errors = [];
  const out = [];
  if (!rawRanges) return { ranges: out, errors };
  if (!Array.isArray(rawRanges)) {
    return { ranges: out, errors: ['audio.muteRanges must be an array'] };
  }
  for (let i = 0; i < rawRanges.length; i++) {
    const r = rawRanges[i];
    let from, to, snap = false;
    if (Array.isArray(r) && r.length >= 2) {
      from = Number(r[0]);
      to = Number(r[1]);
    } else if (r && typeof r === 'object') {
      from = Number(r.from);
      to = Number(r.to);
      snap = Boolean(r.snap);
    } else {
      errors.push(`audio.muteRanges[${i}] must be [from, to] or { from, to }`);
      continue;
    }
    if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from) {
      errors.push(`audio.muteRanges[${i}] invalid range [${from}, ${to}]`);
      continue;
    }
    out.push({ from, to, snap });
  }
  out.sort((a, b) => a.from - b.from);
  return { ranges: out, errors };
}

function isHorizontalOrientation(orientation) {
  return orientation === 'landscape' || orientation === 'standard';
}

function defaultPackForTheme(themeJson, orientation) {
  if (isHorizontalOrientation(orientation)) return 'landscape-screencast';
  if (themeJson?.id === 'framed-ip') return 'framed-editorial';
  if (themeJson?.id === 'warm-grid') return 'warm-minimal';
  return 'framed-editorial';
}

export function resolveAudioConfig(episode, themeJson = {}, orientation = 'portrait', { epDir = process.cwd() } = {}) {
  const errors = [];
  const epAudio = episode?.audio;
  if (epAudio === false || epAudio === 'off' || (epAudio && epAudio.enabled === false)) {
    return {
      config: { enabled: false },
      errors,
    };
  }

  const horiz = isHorizontalOrientation(orientation);
  const explicit = Boolean(epAudio && typeof epAudio === 'object');
  const rawThemeBase = themeJson?.audio || {};
  const { portrait: themePortraitAudio, landscape: themeLandscapeAudio, standard: themeStandardAudio, ...themeBase } = rawThemeBase;
  const themeInlineOrientBase = (orientation === 'standard'
    ? (themeStandardAudio || themeLandscapeAudio)
    : (orientation === 'landscape' ? themeLandscapeAudio : themePortraitAudio)) || {};
  const orientBase = themeJson?.orientations?.[orientation]?.audio
    || (orientation === 'standard' ? themeJson?.orientations?.landscape?.audio : null)
    || {};
  // Continuous narration bed. Only use an explicitly selected, licensed track.
  const bed = episode?.topWave && themeJson.id === 'framed-ip' && orientation === 'portrait'
    ? { bgm: false, fallbackMoods: [], bgmEnterAt: 0, autoMuteOnBeats: false,
        bgmUnderVoiceDb: -21, duckingDb: 2, bgmFadeInSec: 0.5, bgmFadeOutSec: 1.3 }
    : {};
  const merged = { ...themeBase, ...themeInlineOrientBase, ...orientBase, ...bed, ...(epAudio || {}) };

  const libraryDir = merged.libraryDir
    ? (isAbsolute(merged.libraryDir) ? merged.libraryDir : resolve(epDir, merged.libraryDir))
    : DEFAULT_AUDIO_LIBRARY_DIR;

  const epObj = epAudio && typeof epAudio === 'object' ? epAudio : null;
  const explicitSfxOff = Boolean(
    merged.sfx === false ||
    (epObj && (epObj.sfx === false || epObj.sfxPack === false || epObj.sfxPack === 'off' || epObj.sfxDensity === 'off'))
  );
  const defaultPack = defaultPackForTheme(themeJson, orientation);
  const epWantsSfxPack = Boolean(epObj && typeof epObj.sfxPack === 'string' && epObj.sfxPack !== 'off');
  const epWantsSfxDensity = Boolean(epObj && typeof epObj.sfxDensity === 'string' && epObj.sfxDensity !== 'off');
  const epWantsSfx = Boolean(epObj && (epObj.sfx === true || epWantsSfxPack || epWantsSfxDensity));

  let sfxPack;
  let sfxDensity;
  if (explicitSfxOff) {
    sfxPack = 'off';
    sfxDensity = 'off';
  } else if (epWantsSfx) {
    const rawPack = epObj.sfxPack !== undefined
      ? epObj.sfxPack
      : (merged.sfxPack && merged.sfxPack !== 'off' ? merged.sfxPack : defaultPack);
    sfxPack = rawPack === false ? 'off' : rawPack;
    const fallbackDensity = (sfxPack === 'landscape-screencast' || themeJson?.id === 'warm-grid') ? 'minimal' : 'normal';
    sfxDensity = epObj.sfxDensity !== undefined
      ? epObj.sfxDensity
      : (merged.sfxDensity && merged.sfxDensity !== 'off' ? merged.sfxDensity : fallbackDensity);
  } else {
    // Voice-first clean default: automatic SFX stays off unless episode or theme explicitly enables a pack.
    const themePack = merged.sfxPack === false ? 'off' : (merged.sfxPack ?? 'off');
    const fallbackDensity = (themePack === 'landscape-screencast' || themeJson?.id === 'warm-grid') ? 'minimal' : 'normal';
    const themeDensity = merged.sfxDensity ?? (themePack === 'off' ? 'off' : fallbackDensity);
    sfxPack = themeDensity === 'off' ? 'off' : themePack;
    sfxDensity = sfxPack === 'off' ? 'off' : themeDensity;
  }

  if (!VALID_SFX_DENSITIES.has(sfxDensity)) {
    errors.push(`audio.sfxDensity "${sfxDensity}" invalid (expected normal|minimal|off)`);
  }
  if (!VALID_SFX_PACKS.has(sfxPack)) {
    errors.push(`audio.sfxPack "${sfxPack}" invalid (expected zine-foley|warm-minimal|framed-editorial|broadcast-chime|landscape-screencast|tactile-explainer|variety-emotion|studio-tactile|off)`);
  }

  const targetLufs = Number(merged.targetLufs ?? (horiz ? -16 : -14));
  if (!Number.isFinite(targetLufs) || targetLufs < -30 || targetLufs > -6) {
    errors.push(`audio.targetLufs ${merged.targetLufs} out of safe range [-30, -6]`);
  }

  const truePeakDb = Number(merged.truePeakDb ?? -1.5);
  if (!Number.isFinite(truePeakDb) || truePeakDb < -9 || truePeakDb > -0.5) {
    errors.push(`audio.truePeakDb ${merged.truePeakDb} out of safe range [-9, -0.5]`);
  }

  const bgmEnterAt = Number(merged.bgmEnterAt ?? 0);
  if (!Number.isFinite(bgmEnterAt) || bgmEnterAt < 0) {
    errors.push(`audio.bgmEnterAt must be >= 0 (got ${merged.bgmEnterAt})`);
  }

  const bgmFadeInSec = Number(merged.bgmFadeInSec ?? (themeJson?.id === 'framed-ip' ? 0.85 : 0.45));
  const bgmFadeOutSec = Number(merged.bgmFadeOutSec ?? (themeJson?.id === 'framed-ip' ? 1.4 : 1.2));
  const bgmUnderVoiceDb = Number(merged.bgmUnderVoiceDb ?? (horiz ? -16.5 : -15.5));
  const duckingDb = Number(merged.duckingDb ?? 4.0);
  if (!Number.isFinite(duckingDb) || duckingDb < 0 || duckingDb > 24) {
    errors.push(`audio.duckingDb must be in [0, 24] (got ${merged.duckingDb})`);
  }

  const { ranges: manualMuteRanges, errors: muteErrors } = normalizeMuteRanges(merged.muteRanges);
  errors.push(...muteErrors);

  // Auto-add subtle beat-drop mutes on frostedBeat / bgmPause scenes if enabled
  const autoMuteOnBeats = merged.autoMuteOnBeats ?? (themeJson?.id === 'framed-ip');
  const muteRanges = [...manualMuteRanges];
  if (autoMuteOnBeats && Array.isArray(episode?.scenes)) {
    for (const sc of episode.scenes) {
      if (!sc || typeof sc !== 'object') continue;
      const shouldPause = sc.bgmPause === true || (sc.template === 'frostedBeat' && sc.bgmPause !== false);
      if (!shouldPause || typeof sc.from !== 'number' || typeof sc.to !== 'number') continue;
      const mFrom = Math.max(0, sc.from);
      const mTo = Math.min(sc.to - 0.05, sc.from + 0.85);
      if (mTo <= mFrom + 0.2) continue;
      const overlapsManual = muteRanges.some(r => !(mTo <= r.from || mFrom >= r.to));
      if (!overlapsManual) {
        muteRanges.push({ from: Number(mFrom.toFixed(3)), to: Number(mTo.toFixed(3)), snap: false, auto: true });
      }
    }
    muteRanges.sort((a, b) => a.from - b.from);
  }

  const moodPresets = { ...DEFAULT_MOOD_PRESETS, ...(merged.moodPresets || {}) };
  const bgmDisabled = merged.bgm === false || merged.bgm === 'off' || merged.bgm === 'none' || merged.bgm === null;

  let resolvedBgmReq = null;
  let explicitBgm = false;
  if (!bgmDisabled) {
    const epHasBgm = Boolean(epAudio && Object.prototype.hasOwnProperty.call(epAudio, 'bgm'));
    const epMood = epAudio && typeof epAudio === 'object' && typeof epAudio.mood === 'string' ? epAudio.mood.trim().toLowerCase() : '';
    if (!epHasBgm && epMood) {
      resolvedBgmReq = moodPresets[epMood] || epAudio.mood.trim();
    } else if (typeof merged.bgm === 'string' && merged.bgm.trim()) {
      const key = merged.bgm.trim();
      resolvedBgmReq = moodPresets[key.toLowerCase()] || key;
      explicitBgm = epHasBgm;
    } else if (typeof merged.mood === 'string' && merged.mood.trim()) {
      const mKey = merged.mood.trim().toLowerCase();
      resolvedBgmReq = moodPresets[mKey] || null;
    } else if (merged.bgm !== undefined) {
      resolvedBgmReq = merged.bgm || null;
    }
  }

  return {
    config: {
      enabled: true,
      explicit,
      explicitSfx: Object.keys(episode?.sfxReplacements || {}).length > 0 || Object.keys(episode?.sfxTimings || {}).length > 0,
      explicitBgm,
      explicitBgmValue: explicitBgm ? epAudio.bgm.trim() : null,
      explicitLibraryDir: Boolean(epAudio && typeof epAudio === 'object' && epAudio.libraryDir),
      libraryDir,
      orientation,
      bgm: bgmDisabled ? null : resolvedBgmReq,
      bgmLicense: merged.bgmLicense || null,
      bgmSha256: merged.bgmSha256 || null,
      fallbackMoods: Array.isArray(merged.fallbackMoods) ? merged.fallbackMoods : ['focus-tech', 'warm-story', 'upbeat-groove'],
      useBedStem: merged.useBedStem ?? (themeJson?.id === 'framed-ip' ? false : true),
      bgmEnterAt,
      bgmFadeInSec: Number.isFinite(bgmFadeInSec) && bgmFadeInSec >= 0 ? bgmFadeInSec : 0.65,
      bgmFadeOutSec: Number.isFinite(bgmFadeOutSec) && bgmFadeOutSec >= 0 ? bgmFadeOutSec : 1.2,
      bgmUnderVoiceDb: Number.isFinite(bgmUnderVoiceDb) ? bgmUnderVoiceDb : -15.5,
      duckingDb,
      autoMuteOnBeats,
      muteRanges,
      explicitSfxOff,
      sfxPack: sfxDensity === 'off' ? 'off' : sfxPack,
      sfxDensity,
      sfxMasterGainDb: Number.isFinite(Number(merged.sfxMasterGainDb)) ? Number(merged.sfxMasterGainDb) : 0,
      maxAutoSfxPerMin: Number.isFinite(Number(merged.maxAutoSfxPerMin))
        ? Number(merged.maxAutoSfxPerMin)
        : (sfxPack === 'framed-editorial' ? 5 : (sfxPack === 'broadcast-chime' ? 14 : 16)),
      targetLufs,
      truePeakDb,
    },
    errors,
  };
}

// Projects that rely entirely on theme defaults can still render dry without a library.
export function shouldMixEpisodeAudio(episode, themeJson, orientation, epDir) {
  const { config } = resolveAudioConfig(episode, themeJson, orientation, { epDir });
  return config.enabled && (config.explicit || config.explicitSfx || Boolean(config.bgm && episode.bgmTiming) ||
    existsSync(join(config.libraryDir, 'catalog.json')));
}

function asTimes(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return [val];
  if (Array.isArray(val)) return val.filter(v => typeof v === 'number' && Number.isFinite(v));
  return [];
}

function selectSceneSfxEvents(episode, audioCfg, { duration = null } = {}) {
  const errors = [];
  const scenes = Array.isArray(episode?.scenes) ? episode.scenes : [];
  if (!audioCfg?.enabled || audioCfg.explicitSfxOff) {
    return { events: [], errors };
  }
  const autoSfxEnabled = audioCfg.sfxDensity !== 'off' && audioCfg.sfxPack !== 'off';

  const maxT = duration ?? Math.max(0, ...scenes.map(s => Number(s?.to || 0)));
  const rawEvents = [];
  const occurrences = new Map();
  const pack = audioCfg.sfxPack;
  const isNormal = audioCfg.sfxDensity === 'normal';

  const pushEv = (id, at, { sceneId, reason, priority = 2, gainOffsetDb = 0, explicit = false, leadIn = false } = {}) => {
    if (typeof at !== 'number' || !Number.isFinite(at)) return;
    // Template events follow their scene when it moves. Authored cues retain
    // their absolute source timestamp even if another cue is inserted earlier.
    const source = JSON.stringify([sceneId ?? null, id, reason ?? id, explicit ? at : null]);
    const occurrence = occurrences.get(source) || 0;
    occurrences.set(source, occurrence + 1);
    if (at < 0 || (maxT > 0 && at > maxT - 0.04)) return;
    const key = 'sfx-' + createHash('sha256').update(JSON.stringify([source, occurrence])).digest('hex').slice(0, 24);
    rawEvents.push({
      key, id,
      at: Number(at.toFixed(3)),
      sceneId: sceneId || null,
      reason: reason || id,
      priority,
      gainOffsetDb,
      explicit,
      leadIn: Boolean(leadIn),
    });
  };

  // Deterministic round-robin picker so repeated tactile clicks/keys sound natural, never robotic
  const rrCounters = new Map();
  const pickRR = (poolName, pool) => {
    const idx = rrCounters.get(poolName) || 0;
    rrCounters.set(poolName, idx + 1);
    return pool[idx % pool.length];
  };
  const TACTILE_KEY_POOL = ['tactile/key-thock-01', 'tactile/key-thock-02', 'tactile/key-thock-03', 'tactile/key-thock-04'];
  const TACTILE_CLICK_POOL = ['tactile/click-mouse-01', 'tactile/click-mouse-02', 'tactile/click-ui-minimal'];
  const TACTILE_POP_POOL = ['tactile/pop-dry-soft', 'tactile/pop-explainer-crisp'];
  const TACTILE_TYPING_POOL = ['tactile/typing-burst-short', 'tactile/typing-burst-creamy'];

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    if (!sc || typeof sc !== 'object') continue;
    const scId = sc.id || `S${String(i + 1).padStart(2, '0')}`;
    const prev = i > 0 ? scenes[i - 1] : null;

    if (sc.sfx === false) continue;

    // Explicit per-scene custom SFX events
    const customList = Array.isArray(sc.sfx) ? sc.sfx : (Array.isArray(sc.sfxEvents) ? sc.sfxEvents : null);
    if (customList) {
      for (let j = 0; j < customList.length; j++) {
        const cev = customList[j];
        if (!cev || typeof cev !== 'object' || typeof cev.id !== 'string' || typeof cev.at !== 'number') {
          errors.push(`${scId}.sfx[${j}] requires { id: string, at: number }`);
          continue;
        }
        pushEv(cev.id, cev.at, {
          sceneId: scId,
          reason: cev.reason || 'custom',
          priority: 10,
          gainOffsetDb: typeof cev.gainOffsetDb === 'number' ? cev.gainOffsetDb : 0,
          explicit: true,
        });
      }
      if (sc.sfxReplace === true) continue;
    }

    if (!autoSfxEnabled) continue;

    // Opening keyPoints card (floatVisual overlaid on S01)
    if (i === 0 && sc.opening?.card && typeof sc.opening.card.from === 'number') {
      pushEv('ui-tech/ui-pop-warm', sc.opening.card.from, {
        sceneId: scId,
        reason: 'opening.card',
        priority: 4,
      });
    }

    // STRICT RULE: Plain A-roll speaker jump cuts get ZERO SFX
    if (sc.mode === 'speaker' && !sc.template) {
      continue;
    }

    const cues = sc.cues || {};
    const showFrom = typeof sc.showFrom === 'number' ? sc.showFrom : sc.from;

    if (pack === 'tactile-explainer') {
      // High-density tech/knowledge explainer pack (100% pure tactile/* real-recorded desk & UI foley):
      // ultra-short, pitchless mechanical keys (round-robin), short typing bursts, real mouse/UI clicks,
      // dry crisp pops, micro air whooshes, warm paper slides & camera shutters — ZERO loud variety SFX.
      const explicitTimes = [];
      if (Array.isArray(sc.sfx)) {
        for (const cev of sc.sfx) {
          if (typeof cev?.at === 'number') explicitTimes.push(cev.at);
        }
      }

      // Layer 1 (80%): Tactile mechanical keyboard, mouse/UI clicks, dry pops, paper & shutter
      const tactileCueHandlers = [
        ['keyAt',      () => pickRR('key', TACTILE_KEY_POOL),         6,  0.0],
        ['stepAt',     () => pickRR('key', TACTILE_KEY_POOL),         6,  0.0],
        ['enterAt',    () => 'tactile/key-space-settle',              7,  0.5],
        ['settleAt',   () => 'tactile/key-space-settle',              7,  0.5],
        ['softKeyAt',  () => 'tactile/key-topre-soft',                6,  0.0],
        ['typeAt',     () => pickRR('typing', TACTILE_TYPING_POOL),   7,  0.0],
        ['typingAt',   () => pickRR('typing', TACTILE_TYPING_POOL),   7,  0.0],
        ['typeStart',  () => pickRR('typing', TACTILE_TYPING_POOL),   7,  0.0],
        ['clickAt',    () => pickRR('click', TACTILE_CLICK_POOL),     6,  0.0],
        ['popAt',      () => pickRR('pop', TACTILE_POP_POOL),         6,  0.0],
        ['cardAt',     () => pickRR('pop', TACTILE_POP_POOL),         6,  0.0],
        ['highlightAt',() => 'tactile/click-ui-minimal',              6, -0.5],
        ['spotlightAt',() => 'tactile/click-ui-minimal',              6, -0.5],
        ['whooshAt',   () => 'tactile/whoosh-air-micro',              5, -0.5],
        ['paperAt',    () => 'tactile/paper-slide-warm',              5, -0.5],
        ['shutterAt',  () => 'tactile/shutter-focus',                 6, -0.5],
        ['focusAt',    () => 'tactile/shutter-focus',                 6, -0.5],
      ];
      for (const [cueKey, pickId, prio, gOff] of tactileCueHandlers) {
        for (const t of asTimes(cues[cueKey])) {
          explicitTimes.push(t);
          pushEv(pickId(), t, {
            sceneId: scId,
            reason: `cues.${cueKey}`,
            priority: prio,
            gainOffsetDb: gOff,
            explicit: true,
          });
        }
      }

      // Semantic beat cues mapped strictly onto quiet, pitchless tactile/* foley (ZERO loud variety-show SFX)
      const semanticTactileMap = [
        ['hookAt',      () => 'tactile/paper-slide-warm',            6, -0.5],
        ['questionAt',  () => 'tactile/key-topre-soft',              6,  0.0],
        ['problemAt',   () => 'tactile/key-topre-soft',              6,  0.0],
        ['tipAt',       () => pickRR('pop', TACTILE_POP_POOL),       6, -0.5],
        ['twistAt',     () => 'tactile/key-space-settle',            7,  0.0],
        ['contrastAt',  () => 'tactile/key-space-settle',            7,  0.0],
        ['attentionAt', () => 'tactile/key-space-settle',            7,  0.0],
        ['correctAt',   () => 'tactile/key-topre-soft',              6,  0.0],
        ['resolveAt',   () => 'tactile/key-topre-soft',              6,  0.0],
        ['goodAt',      () => pickRR('pop', TACTILE_POP_POOL),       6, -0.5],
        ['revealAt',    () => pickRR('pop', TACTILE_POP_POOL),       6, -0.5],
        ['wrongAt',     () => 'tactile/key-space-settle',            7,  0.0],
        ['strikeAt',    () => 'tactile/key-space-settle',            7,  0.0],
        ['badAt',       () => 'tactile/key-space-settle',            7,  0.0],
        ['suspenseAt',  () => 'tactile/whoosh-air-micro',            5, -1.0],
        ['setupAt',     () => 'tactile/paper-slide-warm',            6, -0.5],
        ['shockAt',     () => 'tactile/shutter-focus',               7,  0.0],
        ['ideaAt',      () => pickRR('pop', TACTILE_POP_POOL),       6, -0.5],
      ];
      for (const [cueKey, pickId, prio, gOff] of semanticTactileMap) {
        for (const t of asTimes(cues[cueKey])) {
          explicitTimes.push(t);
          pushEv(pickId(), t, {
            sceneId: scId,
            reason: `cues.${cueKey}`,
            priority: prio,
            gainOffsetDb: gOff,
            explicit: true,
          });
        }
      }

      const hasExplicitNear = (t, win = 0.8) => explicitTimes.some(et => Math.abs(et - t) <= win);
      const tpl = sc.template;

      // Restrained tactile auto-scheduling only when no explicit cue sits nearby
      if (sc.mode === 'chapter-lead' || tpl === 'chapterLead') {
        if (!hasExplicitNear(showFrom, 0.8)) {
          pushEv('tactile/key-space-settle', showFrom, {
            sceneId: scId,
            reason: 'tactile-chapter',
            priority: 5,
            gainOffsetDb: -0.5,
          });
        }
      } else if (tpl === 'frostedBeat' || tpl === 'framePullback' || tpl === 'tiltAside') {
        if (!hasExplicitNear(sc.from + 0.03, 0.8)) {
          pushEv('tactile/key-space-settle', sc.from + 0.03, {
            sceneId: scId,
            reason: `${tpl}-settle`,
            priority: 5,
            gainOffsetDb: -0.5,
          });
        }
      } else if (tpl === 'cornerNote' || tpl === 'ruleSlip') {
        if (!hasExplicitNear(sc.from + 0.05, 0.8)) {
          pushEv(pickRR('pop', TACTILE_POP_POOL), sc.from + 0.05, {
            sceneId: scId,
            reason: `${tpl}-pop`,
            priority: 4,
            gainOffsetDb: -1.0,
          });
        }
      } else if (sc.mode === 'screen-focus' || tpl === 'screenFocus') {
        const wantsZoom = Boolean(sc.focus?.crop && (sc.focus?.zoomInSec ?? 0.32) > 0);
        if (wantsZoom && !explicitTimes.length && isNormal) {
          pushEv('tactile/click-ui-minimal', sc.from, {
            sceneId: scId,
            reason: 'tactile-focus-zoom',
            priority: 3,
            gainOffsetDb: -1.5,
          });
        }
      } else if (sc.mode === 'broll-full' || tpl === 'visualFlow' || tpl === 'splitStage') {
        const items = Array.isArray(sc.items) ? sc.items : [];
        const hasNumbered = items.some(it => it && it.num != null && String(it.num).trim() !== '');
        if (hasNumbered) {
          for (let ii = 0; ii < items.length; ii++) {
            const itAt = typeof items[ii]?.at === 'number' ? items[ii].at : null;
            if (itAt === null || hasExplicitNear(itAt, 0.65)) continue;
            pushEv(pickRR('key', TACTILE_KEY_POOL), itAt, {
              sceneId: scId,
              reason: `tactile-step-${ii + 1}`,
              priority: 5,
              gainOffsetDb: -0.5,
            });
          }
        } else if (isNormal && sc.from >= 0.5 && !hasExplicitNear(sc.from, 0.85) && prev?.mode !== 'broll-full') {
          pushEv('tactile/paper-slide-warm', sc.from, {
            sceneId: scId,
            reason: 'tactile-card-enter',
            priority: 3,
            gainOffsetDb: -1.0,
          });
        }
      }
    } else if (pack === 'variety-emotion') {
      // Curated 20-SFX variety-emotion pack: expressive emotional punctuation mapped directly to spoken beats.
      // Explicit emotion cues take top priority and suppress redundant auto-entry cues near the same timestamp.
      const emotionCueMap = [
        ['hookAt',      'variety/hook-sparkle',       7,  0.0],
        ['keyAt',       'variety/key-drip-eerie',     6,  0.0],
        ['highlightAt', 'variety/key-drip-eerie',     6,  0.0],
        ['questionAt',  'variety/question-knock',     7,  0.0],
        ['problemAt',   'variety/problem-dingdong',   7,  0.0],
        ['tipAt',       'variety/tip-system-start',   6, -1.0],
        ['clickAt',     'variety/tip-system-start',   6, -1.5],
        ['exciteAt',    'variety/excite-heartbeat',   8,  0.0],
        ['twistAt',     'variety/twist-spring',       8,  0.0],
        ['contrastAt',  'variety/twist-spring',       7, -0.5],
        ['attentionAt', 'variety/attention-gong',     8,  0.0],
        ['chapterAt',   'variety/attention-gong',     7, -0.5],
        ['correctAt',   'variety/correct-chime',      7,  0.0],
        ['resolveAt',   'variety/correct-chime',      7,  0.0],
        ['goodAt',      'variety/correct-chime',      6, -0.5],
        ['revealAt',    'variety/correct-chime',      6, -0.5],
        ['wrongAt',     'variety/wrong-dagger',       8,  0.0],
        ['strikeAt',    'variety/wrong-dagger',       7,  0.0],
        ['badAt',       'variety/wrong-dagger',       7,  0.0],
        ['censorAt',    'variety/censor-beep',        9,  0.0],
        ['breakdownAt', 'variety/breakdown-scream',   8,  0.0],
        ['confusedAt',  'variety/confused-dizzy',     8,  0.0],
        ['suspenseAt',  'variety/suspense-waterdrop', 7,  0.0],
        ['setupAt',     'variety/setup-glissando',    7,  0.0],
        ['weirdAt',     'variety/weird-charming',     7,  0.0],
        ['mvpAt',       'variety/mvp-drop',           9,  0.0],
        ['helplessAt',  'variety/helpless-down',      8,  0.0],
        ['shockAt',     'variety/shock-gasp',         8,  0.0],
        ['ideaAt',      'variety/idea-thinking',      7,  0.0],
      ];

      const explicitEmotionTimes = [];
      if (Array.isArray(sc.sfx)) {
        for (const cev of sc.sfx) {
          if (typeof cev?.at === 'number') explicitEmotionTimes.push(cev.at);
        }
      }
      for (const [cueKey, sfxId, prio, gOff] of emotionCueMap) {
        for (const t of asTimes(cues[cueKey])) {
          explicitEmotionTimes.push(t);
          pushEv(sfxId, t, {
            sceneId: scId,
            reason: `cues.${cueKey}`,
            priority: prio,
            gainOffsetDb: gOff,
            explicit: true,
          });
        }
      }
      const hasExplicitNear = (t, win = 0.85) => explicitEmotionTimes.some(et => Math.abs(et - t) <= win);
      const tpl = sc.template;

      if (tpl === 'frostedBeat' || tpl === 'framePullback' || tpl === 'tiltAside') {
        if (!hasExplicitNear(sc.from + 0.03, 0.9)) {
          pushEv('variety/attention-gong', sc.from + 0.03, {
            sceneId: scId,
            reason: `${tpl}-attention`,
            priority: 6,
            gainOffsetDb: -1.0,
          });
        }
      } else if (tpl === 'cornerNote') {
        if (!hasExplicitNear(sc.from + 0.06, 0.9)) {
          pushEv('variety/key-drip-eerie', sc.from + 0.06, {
            sceneId: scId,
            reason: 'cornerNote-key',
            priority: 4,
            gainOffsetDb: -1.5,
          });
        }
      } else if (sc.mode === 'screen-focus' || tpl === 'screenFocus') {
        const spotTimes = asTimes(cues.spotlightAt);
        const wantsZoom = Boolean(sc.focus?.crop && (sc.focus?.zoomInSec ?? 0.32) > 0);
        if (spotTimes.length) {
          for (const t of spotTimes) {
            if (hasExplicitNear(t, 0.85)) continue;
            pushEv('variety/key-drip-eerie', t, {
              sceneId: scId,
              reason: 'cues.spotlightAt',
              priority: 5,
              gainOffsetDb: -1.0,
            });
          }
        } else if (wantsZoom && !explicitEmotionTimes.length && isNormal) {
          pushEv('variety/key-drip-eerie', sc.from, {
            sceneId: scId,
            reason: 'screenFocus-zoom',
            priority: 4,
            gainOffsetDb: -1.5,
          });
        }
      } else if (sc.mode === 'broll-full' || tpl === 'visualFlow' || tpl === 'splitStage') {
        const items = Array.isArray(sc.items) ? sc.items : [];
        const hasNumbered = items.some(it => it && it.num != null && String(it.num).trim() !== '');
        if (hasNumbered) {
          for (let ii = 0; ii < items.length; ii++) {
            const itAt = typeof items[ii]?.at === 'number' ? items[ii].at : null;
            if (itAt === null || hasExplicitNear(itAt, 0.75)) continue;
            pushEv('variety/tip-system-start', itAt, {
              sceneId: scId,
              reason: `enum-step-${ii + 1}`,
              priority: 5,
              gainOffsetDb: -2.0,
            });
          }
        } else if (!items.length && sc.from >= 0.5 && !hasExplicitNear(sc.from, 0.9)) {
          pushEv('variety/hook-sparkle', sc.from, {
            sceneId: scId,
            reason: 'broll-sparkle-in',
            priority: 3,
            gainOffsetDb: -1.5,
          });
        }
      }
    } else     if (pack === 'broadcast-chime') {
      // Studio talking-head SFX pack: crisp chimes on 1-2-3 enumerations & highlights, soft UI pops, silky air whooshes (zero dry paper slaps)
      const tpl = sc.template;
      if (tpl === 'frostedBeat') {
        pushEv('emphasis/chime-reveal-warm', sc.from + 0.03, {
          sceneId: scId,
          reason: 'frostedBeat-chime',
          priority: 6,
          gainOffsetDb: -1.5,
        });
      } else if (tpl === 'cornerNote') {
        pushEv('ui-tech/ui-pop-warm', sc.from + 0.06, {
          sceneId: scId,
          reason: 'cornerNote-pop',
          priority: 4,
          gainOffsetDb: -2.0,
        });
      } else if (tpl === 'framePullback' || tpl === 'tiltAside') {
        pushEv('emphasis/chime-reveal-warm', sc.from + 0.04, {
          sceneId: scId,
          reason: `${tpl}-chime`,
          priority: 5,
          gainOffsetDb: -1.5,
        });
      } else if (tpl === 'splitStage') {
        const firstAnnAt = Array.isArray(sc.clipAnnotations)
          ? Math.min(...sc.clipAnnotations.map(a => (typeof a?.from === 'number' ? a.from : Infinity)))
          : Infinity;
        if (!(firstAnnAt - sc.from < 0.35)) {
          pushEv('transition/soft-whoosh-short', sc.from, {
            sceneId: scId,
            reason: 'splitStage-whoosh',
            priority: 3,
            gainOffsetDb: -2.5,
          });
        }
        if (Array.isArray(sc.clipAnnotations)) {
          for (let ai = 0; ai < sc.clipAnnotations.length; ai++) {
            const ann = sc.clipAnnotations[ai];
            const annAt = typeof ann?.from === 'number' ? ann.from : null;
            if (annAt === null) continue;
            const sfxId = ann.type === 'callout' ? 'ui-tech/ui-pop-warm' : 'emphasis/ding-metric';
            pushEv(sfxId, annAt, {
              sceneId: scId,
              reason: `clipAnnotation-${ann.type || 'mark'}`,
              priority: 5,
              gainOffsetDb: ann.type === 'callout' ? -2.5 : -3.5,
            });
          }
        }
      } else if (sc.mode === 'broll-full') {
        const firstItemAt = Array.isArray(sc.items)
          ? Math.min(...sc.items.map(it => (typeof it?.at === 'number' ? it.at : Infinity)))
          : Infinity;
        if (!(firstItemAt - sc.from < 0.45)) {
          pushEv('transition/air-swish-velvet', sc.from, {
            sceneId: scId,
            reason: 'broll-velvet-in',
            priority: 3,
            gainOffsetDb: -2.5,
          });
        }
        if (Array.isArray(sc.items)) {
          for (let ii = 0; ii < sc.items.length; ii++) {
            const it = sc.items[ii];
            const itAt = typeof it?.at === 'number' ? it.at : null;
            if (itAt === null) continue;
            pushEv('emphasis/ding-metric', itAt, {
              sceneId: scId,
              reason: `enum-item-${ii + 1}`,
              priority: 5,
              gainOffsetDb: -3.5,
            });
          }
        }
      }
      for (const t of [...asTimes(cues.revealAt), ...asTimes(cues.goodAt)]) {
        pushEv('emphasis/ding-metric', t, { sceneId: scId, reason: 'cues.reveal', priority: 5, gainOffsetDb: -3.0 });
      }
    } else if (pack === 'framed-editorial') {
      // Pro-creator restraint: organic tactile foley & felt-piano accents only at meaningful visual turns
      const tpl = sc.template;
      if (tpl === 'frostedBeat') {
        if (isNormal && sc.from >= 2.5) {
          pushEv('transition/breath-swell-soft', sc.from - 0.52, {
            sceneId: scId,
            reason: 'frostedBeat-swell',
            priority: 4,
            leadIn: true,
            gainOffsetDb: -0.5,
          });
        }
        pushEv('emphasis/felt-piano-warm', sc.from + 0.04, {
          sceneId: scId,
          reason: 'frostedBeat-reveal',
          priority: 6,
          gainOffsetDb: 0.5,
        });
      } else if (tpl === 'cornerNote') {
        pushEv('paper-desk/marker-highlight', sc.from + 0.08, {
          sceneId: scId,
          reason: 'cornerNote-mark',
          priority: 4,
          gainOffsetDb: 0.5,
        });
      } else if (tpl === 'framePullback' || tpl === 'tiltAside') {
        pushEv('emphasis/warm-thump-soft', sc.from + 0.03, {
          sceneId: scId,
          reason: `${tpl}-weight`,
          priority: 4,
          gainOffsetDb: -1,
        });
      } else if (tpl === 'circleAvatar') {
        pushEv('transition/air-swish-velvet', sc.from, {
          sceneId: scId,
          reason: 'circleAvatar-in',
          priority: 3,
          gainOffsetDb: -1.5,
        });
      } else if (tpl === 'cornerChars') {
        pushEv('ui-tech/shutter-leaf-soft', sc.from + 0.06, {
          sceneId: scId,
          reason: 'cornerChars-lock',
          priority: 3,
          gainOffsetDb: -1.5,
        });
      } else if (tpl === 'splitWipe') {
        pushEv('transition/air-swish-velvet', sc.from, {
          sceneId: scId,
          reason: 'splitWipe-sweep',
          priority: 4,
          gainOffsetDb: -1,
        });
      } else if (tpl === 'splitStage' || tpl === 'conceptFloat') {
        pushEv('paper-desk/paper-slide-in', sc.from, {
          sceneId: scId,
          reason: 'splitStage-card',
          priority: 3,
          gainOffsetDb: -2,
        });
      } else if (tpl === 'irisSignoff') {
        // Silent signoff — music tail swell + fade carries the ending cleanly
      } else if (sc.mode === 'broll-pip') {
        pushEv('paper-desk/paper-slide-in', sc.from, {
          sceneId: scId,
          reason: 'framed-pip-enter',
          priority: 3,
          gainOffsetDb: -2,
        });
      } else if (sc.mode === 'broll-full') {
        const entry = ['gridFlow', 'gridStack', 'gridNote', 'stepCards'].includes(tpl)
          ? 'paper-desk/paper-unfold'
          : 'transition/air-swish-velvet';
        pushEv(entry, sc.from, {
          sceneId: scId,
          reason: 'framed-broll-full',
          priority: 4,
          gainOffsetDb: -1.5,
        });
      }

      // Explicit visual emphasis inside splitStage / diagrams
      for (const t of [...asTimes(cues.revealAt), ...asTimes(cues.goodAt)]) {
        pushEv('emphasis/felt-piano-warm', t, {
          sceneId: scId,
          reason: 'cues.reveal',
          priority: 5,
          gainOffsetDb: -1,
        });
      }
      for (const t of [...asTimes(cues.strikeAt), ...asTimes(cues.badAt)]) {
        pushEv('paper-desk/pen-strike', t, {
          sceneId: scId,
          reason: 'cues.strike',
          priority: 5,
          gainOffsetDb: -1.5,
        });
      }
    } else if (pack === 'zine-foley') {
      if (sc.mode === 'speaker' && sc.template === 'openingTag') {
        if (isNormal) {
          pushEv('paper-desk/paper-slide-in', showFrom + 0.05, {
            sceneId: scId,
            reason: 'openingTag',
            priority: 2,
            gainOffsetDb: -2,
          });
        }
        continue;
      }
      if (sc.mode === 'speaker' && sc.template === 'closingTag') {
        pushEv('paper-desk/notebook-page-settle', showFrom, {
          sceneId: scId,
          reason: 'closingTag',
          priority: 4,
        });
        continue;
      }
      if (sc.mode === 'chapter-lead' || sc.template === 'chapterLead') {
        pushEv('paper-desk/paper-slide-in', showFrom, {
          sceneId: scId,
          reason: 'chapterLead-in',
          priority: 4,
        });
        if (isNormal) {
          pushEv('ui-tech/typewriter-tick', showFrom + 0.22, {
            sceneId: scId,
            reason: 'chapterLead-type',
            priority: 2,
          });
        }
        if (typeof sc.typeEnd === 'number') {
          pushEv('ui-tech/typewriter-return', sc.typeEnd, {
            sceneId: scId,
            reason: 'chapterLead-typeEnd',
            priority: 3,
          });
        }
        continue;
      }

      if (sc.mode === 'broll-pip') {
        const pipSwitched = prev?.mode === 'broll-pip' && prev.pip && sc.pip && prev.pip !== sc.pip;
        const entrySfx = pipSwitched
          ? 'transition/soft-whoosh-short'
          : (sc.template === 'ruleSlip' ? 'paper-desk/tape-tear-soft' : 'paper-desk/paper-slide-in');
        pushEv(entrySfx, sc.from, {
          sceneId: scId,
          reason: 'broll-pip-enter',
          priority: 3,
        });
      } else if (sc.mode === 'broll-full') {
        if (sc.template === 'stepCards' && isNormal && sc.from >= 1.5) {
          pushEv('transition/riser-subtle-1s', sc.from - 0.96, {
            sceneId: scId,
            reason: 'summary-riser',
            priority: 2,
            gainOffsetDb: -2,
          });
        }
        const fullEntry = ['stepCards', 'compareFlow', 'treeFile'].includes(sc.template)
          ? 'paper-desk/paper-unfold'
          : 'transition/soft-whoosh-low';
        pushEv(fullEntry, sc.from, {
          sceneId: scId,
          reason: 'broll-full-enter',
          priority: 4,
        });
      } else if (sc.mode === 'screen-focus') {
        if (sc.focus?.crop && (sc.focus?.zoomInSec ?? 0.32) > 0) {
          pushEv('ui-tech/loupe-zoom', sc.from, { sceneId: scId, reason: 'screen-focus-zoom', priority: 3 });
        }
      }

      if (sc.template === 'screenshotFocus') {
        pushEv('ui-tech/camera-shutter-soft', sc.from + 0.2, { sceneId: scId, reason: 'screenshotFocus', priority: 3 });
      }
      for (const t of asTimes(cues.strikeAt)) {
        pushEv('paper-desk/pen-strike', t, { sceneId: scId, reason: 'cues.strikeAt', priority: 5 });
      }
      for (const t of asTimes(cues.badAt)) {
        pushEv('paper-desk/pen-strike', t, { sceneId: scId, reason: 'cues.badAt', priority: 5 });
      }
      for (const t of [...asTimes(cues.revealAt), ...asTimes(cues.goodAt), ...asTimes(cues.rightBoostAt)]) {
        pushEv('emphasis/chime-reveal-warm', t, { sceneId: scId, reason: 'cues.reveal', priority: 5 });
      }
      for (const t of asTimes(cues.stampAt)) {
        pushEv('paper-desk/stamp-thud', t, { sceneId: scId, reason: 'cues.stampAt', priority: 6 });
      }
      if (isNormal) {
        if (typeof cues.typeStart === 'number') {
          pushEv('ui-tech/key-typing-burst-1s', cues.typeStart + 0.06, {
            sceneId: scId,
            reason: 'cues.typeStart',
            priority: 3,
            gainOffsetDb: -1.5,
          });
        }
        for (const t of asTimes(cues.highlightAt)) {
          pushEv('paper-desk/marker-highlight', t, { sceneId: scId, reason: 'cues.highlightAt', priority: 4 });
        }
        for (const t of asTimes(cues.quoteAt)) {
          pushEv('emphasis/ding-metric', t, { sceneId: scId, reason: 'cues.quoteAt', priority: 3, gainOffsetDb: -2 });
        }
        if (typeof cues.rightAt === 'number') {
          pushEv('paper-desk/paper-slide-in', cues.rightAt, {
            sceneId: scId,
            reason: 'cues.rightAt',
            priority: 2,
            gainOffsetDb: -2,
          });
        }
        if (Array.isArray(sc.rules)) {
          for (const r of sc.rules.slice(0, 4)) {
            if (r && typeof r.at === 'number' && r.at > sc.from + 0.25) {
              pushEv('emphasis/woodblock-tick', r.at, {
                sceneId: scId,
                reason: 'rules.at',
                priority: 2,
                gainOffsetDb: -1.5,
              });
            }
          }
        }
        for (const t of asTimes(cues.cardsAt).slice(0, 4)) {
          pushEv('emphasis/woodblock-tick', t, { sceneId: scId, reason: 'cues.cardsAt', priority: 2 });
        }
      }
    } else if (pack === 'warm-minimal') {
      if (['floatVisual', 'conceptFloat', 'cornerCard', 'bannerCard'].includes(sc.template)) {
        pushEv('ui-tech/ui-pop-warm', showFrom, {
          sceneId: scId,
          reason: `${sc.template}-pop`,
          priority: 4,
          gainOffsetDb: -1,
        });
        for (const t of asTimes(cues.switchAt).slice(0, 3)) {
          pushEv('paper-desk/paper-slide-in', t, {
            sceneId: scId,
            reason: 'floatVisual-switch',
            priority: 2,
            gainOffsetDb: -3,
          });
        }
      } else if (sc.template === 'keywordPair') {
        const secAt = typeof cues.secondAt === 'number' ? cues.secondAt : (showFrom + 0.55);
        pushEv('emphasis/ding-metric', secAt, {
          sceneId: scId,
          reason: 'keywordPair',
          priority: 3,
          gainOffsetDb: -2,
        });
      } else if (sc.template === 'framedTitle' && isNormal) {
        pushEv('ui-tech/camera-shutter-soft', showFrom, {
          sceneId: scId,
          reason: 'framedTitle',
          priority: 2,
          gainOffsetDb: -3,
        });
      } else if (sc.mode === 'broll-full' || ['gridConcept', 'gridFlow', 'gridStack', 'gridNote', 'gridQuote'].includes(sc.template)) {
        pushEv('transition/soft-whoosh-short', sc.from, {
          sceneId: scId,
          reason: 'diagram-card-enter',
          priority: 3,
          gainOffsetDb: -1.5,
        });
        if (isNormal) {
          for (const t of asTimes(cues.highlightAt).slice(0, 2)) {
            pushEv('emphasis/ding-metric', t, { sceneId: scId, reason: 'grid-highlight', priority: 3, gainOffsetDb: -2 });
          }
          for (const t of [...asTimes(cues.itemsAt), ...asTimes(cues.rowsAt), ...asTimes(cues.linesAt)].slice(0, 3)) {
            pushEv('emphasis/woodblock-tick', t, { sceneId: scId, reason: 'grid-item', priority: 2, gainOffsetDb: -2.5 });
          }
        }
      }
    } else if (pack === 'landscape-screencast') {
      if (sc.mode === 'chapter-lead' || sc.template === 'chapterLead') {
        pushEv('ui-tech/typewriter-tick', showFrom, { sceneId: scId, reason: 'landscape-chapter', priority: 3 });
      } else if (sc.template === 'frostedBeat') {
        if (isNormal && sc.from >= 2.5) {
          pushEv('transition/breath-swell-soft', sc.from - 0.52, {
            sceneId: scId,
            reason: 'landscape-frostedBeat-swell',
            priority: 4,
            leadIn: true,
            gainOffsetDb: -0.5,
          });
        }
        pushEv('emphasis/felt-piano-warm', sc.from + 0.04, {
          sceneId: scId,
          reason: 'landscape-frostedBeat-reveal',
          priority: 6,
          gainOffsetDb: 0.5,
        });
      } else if (sc.template === 'cornerNote') {
        pushEv('paper-desk/marker-highlight', sc.from + 0.08, {
          sceneId: scId,
          reason: 'landscape-cornerNote-mark',
          priority: 4,
        });
      } else if (sc.mode === 'screen-focus') {
        if (sc.focus?.crop && (sc.focus?.zoomInSec ?? 0.32) > 0) {
          pushEv('ui-tech/loupe-zoom', sc.from, { sceneId: scId, reason: 'landscape-focus-zoom', priority: 3 });
        }
        if (sc.spotlight && isNormal) {
          pushEv('ui-tech/mouse-click-clean', sc.from + 0.25, {
            sceneId: scId,
            reason: 'landscape-spotlight',
            priority: 2,
            gainOffsetDb: -1,
          });
        }
      } else if (sc.mode === 'broll-pip') {
        const entrySfx = sc.template === 'ruleSlip' ? 'paper-desk/tape-tear-soft' : 'paper-desk/paper-slide-in';
        pushEv(entrySfx, sc.from, { sceneId: scId, reason: 'landscape-broll-pip', priority: 3 });
      } else if (sc.mode === 'broll-full') {
        pushEv('paper-desk/paper-unfold', sc.from, { sceneId: scId, reason: 'landscape-broll-full', priority: 4 });
        if (isNormal) {
          for (const t of asTimes(cues.cardsAt).slice(0, 4)) {
            pushEv('emphasis/woodblock-tick', t, { sceneId: scId, reason: 'stepCards-item', priority: 2, gainOffsetDb: -1 });
          }
        }
      }
      if (sc.template === 'screenshotFocus') {
        pushEv('ui-tech/camera-shutter-soft', sc.from + 0.15, { sceneId: scId, reason: 'landscape-screenshotFocus', priority: 3 });
      }
      for (const t of [...asTimes(cues.revealAt), ...asTimes(cues.goodAt)]) {
        pushEv('emphasis/chime-reveal-warm', t, { sceneId: scId, reason: 'landscape-cues.reveal', priority: 5 });
      }
      for (const t of [...asTimes(cues.strikeAt), ...asTimes(cues.badAt)]) {
        pushEv('paper-desk/pen-strike', t, { sceneId: scId, reason: 'landscape-cues.strike', priority: 5 });
      }
      if (isNormal) {
        for (const t of asTimes(cues.highlightAt)) {
          pushEv('paper-desk/marker-highlight', t, { sceneId: scId, reason: 'landscape-cues.highlight', priority: 4 });
        }
      }
    }
  }

  for (const mr of audioCfg.muteRanges || []) {
    if (mr.snap) {
      pushEv('emphasis/crisp-snap', mr.from, {
        sceneId: null,
        reason: 'muteRange.snap',
        priority: 7,
        explicit: true,
      });
    }
  }

  // Filter auto-SFX inside strict interior of muteRanges (leave punchline reveals at boundaries intact)
  const muteFiltered = rawEvents.filter(ev => {
    if (ev.explicit || ev.priority >= 5) return true;
    return !(audioCfg.muteRanges || []).some(mr => ev.at > mr.from + 0.05 && ev.at < mr.to - 0.05);
  });

  // Sort by time, then de-cluster close events keeping higher priority
  const minAutoGap = pack === 'framed-editorial' ? 0.85 : (pack === 'warm-minimal' ? 0.45 : 0.18);
  muteFiltered.sort((a, b) => a.at - b.at || b.priority - a.priority);
  const deduped = [];
  for (const ev of muteFiltered) {
    const prev = deduped.at(-1);
    const isPairedLeadIn = Boolean(prev?.leadIn && !ev.leadIn && prev.sceneId && prev.sceneId === ev.sceneId && ev.at - prev.at >= 0.22);
    const gapThresh = (ev.explicit || prev?.explicit) ? 0.18 : (isPairedLeadIn ? 0.22 : minAutoGap);
    if (prev && Math.abs(ev.at - prev.at) < gapThresh) {
      if (ev.priority > prev.priority) {
        deduped[deduped.length - 1] = ev;
      }
      continue;
    }
    deduped.push(ev);
  }

  // Global auto-cue restraint cap for framed-editorial (e.g., max ~5 main cues/min across episode;
  // paired lead-in swells keep their attached reveal without crowding out other visual moments)
  if (pack === 'framed-editorial' && maxT > 0) {
    const maxAutoCount = Math.max(2, Math.ceil((maxT / 60) * (audioCfg.maxAutoSfxPerMin || 5)));
    const mainAuto = deduped.filter(e => !e.explicit && !e.leadIn);
    const keepMain = new Set(
      (mainAuto.length > maxAutoCount
        ? [...mainAuto].sort((a, b) => b.priority - a.priority || a.at - b.at).slice(0, maxAutoCount)
        : mainAuto)
    );
    const keepScenes = new Set([...keepMain].map(e => e.sceneId).filter(Boolean));
    return {
      events: deduped.filter(e => e.explicit || keepMain.has(e) || (e.leadIn && keepScenes.has(e.sceneId))),
      errors,
    };
  }

  return { events: deduped, errors };
}

// Ranges are half-open and use the source clock so saved cuts can be undone.
export function isAudioTiming(value, duration = Infinity) {
  return value != null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === 3 && [value.from, value.to, value.offset].every(Number.isFinite) &&
    value.from >= 0 && value.to > value.from && value.to <= duration && value.offset >= 0;
}

function applySfxEdits(episode, config, options) {
  const selection = selectSceneSfxEvents(episode, config, options);
  const replacements = episode?.sfxReplacements;
  const timings = episode?.sfxTimings;
  if (!replacements && timings === undefined) return selection;
  if (timings !== undefined && (!timings || typeof timings !== 'object' || Array.isArray(timings))) {
    selection.errors.push('sfxTimings must be an object keyed by sound occurrence');
  }
  const events = selection.events.map(event => {
    const id = replacements?.[event.key];
    const resolved = typeof id === 'string' && id !== event.id ? { ...event, sourceId: event.id, id } : event;
    const timing = timings?.[event.key];
    if (timing === undefined) return resolved;
    if (!isAudioTiming(timing, options?.duration ?? Infinity)) {
      selection.errors.push('Invalid sound timing for ' + event.key);
      return resolved;
    }
    return { ...resolved, baseFrom: event.at, at: timing.from, to: timing.to, offset: timing.offset };
  });
  return { events, errors: selection.errors };
}

export function planSceneSfxEvents(episode, config, options) {
  const { events, errors } = applySfxEdits(episode, config, options);
  const removed = new Set(Array.isArray(episode?.omittedSfx) ? episode.omittedSfx : []);
  // Remove after clustering and density limits. Removing a sound must not
  // promote a different, previously inaudible candidate into the mix.
  return { events: events.filter(event => !removed.has(event.key)), errors };
}

const clipDurations = new Map();

export function sfxDuration(file, entry, stat) {
  if (Number.isFinite(entry.duration) && entry.duration > 0) return entry.duration;
  const version = stat.size + ':' + stat.ctimeMs;
  const cached = clipDurations.get(file);
  if (cached?.version === version) return cached.duration;
  const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8' });
  const duration = Number(probe.stdout);
  const seconds = Number.isFinite(duration) && duration > 0 ? duration : 0;
  clipDurations.set(file, { version, duration: seconds });
  return seconds;
}

export function sfxGainDb(sfxEntry, config, gainOffsetDb = 0) {
  const refLufs = -14.5;
  const srcLufs = Number.isFinite(Number(sfxEntry.lufs)) ? Number(sfxEntry.lufs) : null;
  const lufsComp = srcLufs === null ? 0 : Math.max(-4, Math.min(15.5, refLufs - srcLufs));
  const orientTrim = Math.max(-4, Math.min(2, (config.targetLufs + 14) * 0.7));
  return Number(((sfxEntry.defaultMixGainDb ?? -7) + lufsComp + orientTrim + (gainOffsetDb || 0)).toFixed(2));
}

export function listSfxLayers(episode, config, { duration, mediaUrl } = {}) {
  const { events } = applySfxEdits(episode, config, { duration });
  if (!events.length) return [];
  let catalog;
  try { catalog = loadAudioCatalog(config.libraryDir); }
  catch (error) { if (!(error instanceof SyntaxError)) throw error; }
  const removed = new Set(Array.isArray(episode?.omittedSfx) ? episode.omittedSfx : []);
  const layers = [];
  for (const { key, id, sourceId = id, at, baseFrom = at, to, offset = 0, sceneId, gainOffsetDb } of events) {
    const entry = catalog?.sfxById.get(id);
    const file = entry?.path && entry.commercialSafe !== false && isCommercialSafeLicense(entry.license)
      ? join(catalog.libraryDir, entry.path) : null;
    const stat = file ? statSync(file, { throwIfNoEntry: false }) : null;
    const available = stat?.isFile();
    // Retain a saved choice after its file disappears so it can be replaced in the editor.
    if (!available && !Object.hasOwn(episode.sfxReplacements ?? {}, key) && to === undefined) continue;
    const assetId = entry?.id ?? id;
    const length = available ? sfxDuration(file, entry, stat) : 0;
    layers.push({
      kind: 'sfx', key, sceneId, gainOffsetDb,
      sourceId: catalog?.sfxById.get(sourceId)?.id ?? sourceId, assetId,
      label: entry?.title || assetId.split('/').at(-1).replaceAll('-', ' '),
      from: at, to: to ?? Math.min(duration ?? Infinity, at + length), baseFrom, assetDuration: length, offset, loop: to !== undefined,
      removed: removed.has(key),
      ...(!available ? { unavailable: true } : {}),
      ...(available && mediaUrl ? { url: mediaUrl(file), gain: 10 ** ((sfxGainDb(entry, config, gainOffsetDb) + config.sfxMasterGainDb) / 20) } : {}),
    });
  }
  return layers;
}

export function resolveCatalogBgmFile(hit, useBedStem) {
  const relPath = useBedStem
    ? (hit.bedLoopPath || hit.bedPath || hit.path)
    : (hit.path || hit.fullPath);
  const expectedSha = relPath === hit.bedLoopPath
    ? (hit.stemsSha256?.loopBed60 || hit.bedSha256 || (relPath === hit.path ? hit.sha256 : null))
    : relPath === hit.bedPath
      ? (hit.stemsSha256?.bed || null)
      : relPath === hit.fullPath
        ? (hit.stemsSha256?.full || hit.sha256 || null)
        : (hit.sha256 || hit.stemsSha256?.loop60 || null);
  return { relPath, expectedSha };
}

export function resolveBgmSelection(audioCfg, catalog, { epDir = process.cwd() } = {}) {
  if (!audioCfg.enabled || !audioCfg.bgm) {
    return { entry: null, absPath: null, license: null, error: null };
  }

  // A catalog item can share a name with a mood preset or end in a file extension.
  const literalId = audioCfg.explicitBgmValue || audioCfg.bgm;
  const catalogEntry = catalog?.bgmById.get(literalId);
  const exact = catalogEntry?.id === literalId ? catalogEntry : null;
  const req = exact ? literalId : audioCfg.bgm;
  if (!exact && (req.endsWith('.wav') || req.endsWith('.flac') || req.endsWith('.mp3') || req.startsWith('./') || req.startsWith('/'))) {
    const abs = isAbsolute(req) ? req : resolve(epDir, req);
    if (!existsSync(abs)) {
      return { entry: null, absPath: abs, license: audioCfg.bgmLicense, error: `audio.bgm file not found: "${req}"` };
    }
    const lic = audioCfg.bgmLicense;
    if (!isCommercialSafeLicense(lic)) {
      return {
        entry: null,
        absPath: abs,
        license: lic,
        error: `audio.bgm custom file "${req}" requires commercial-safe audio.bgmLicense (got "${lic || 'missing'}")`,
      };
    }
    if (!audioCfg.bgmSha256 || typeof audioCfg.bgmSha256 !== 'string') {
      return {
        entry: null,
        absPath: abs,
        license: lic,
        error: `audio.bgm custom file "${req}" requires audio.bgmSha256 bound to its audited license`,
      };
    }
    const actualSha = sha256File(abs);
    if (actualSha !== audioCfg.bgmSha256) {
      return {
        entry: null,
        absPath: abs,
        license: lic,
        error: `audio.bgm custom file "${req}" sha256 mismatch (expected ${audioCfg.bgmSha256}, got ${actualSha})`,
      };
    }
    return { entry: { id: req, title: req, license: lic, commercialSafe: true }, absPath: abs, license: lic, error: null };
  }

  if (!catalog) {
    return { entry: null, absPath: null, license: null, error: `audio catalog not found at ${join(audioCfg.libraryDir, 'catalog.json')}` };
  }

  let hit = exact || catalog.bgmById.get(req);
  if (!hit && !audioCfg.explicitBgm) {
    for (const mood of audioCfg.fallbackMoods || []) {
      hit = (catalog.raw.bgm || []).find(b =>
        !DISCOURAGED_AUTO_BGM.has(b.id)
        && (b.id.startsWith(`${mood}/`) || (b.moods || []).includes(mood))
      );
      if (hit) break;
    }
  }
  if (!hit) {
    return { entry: null, absPath: null, license: null, error: `audio.bgm "${req}" not found in catalog (${catalog.catPath})` };
  }
  if (hit.commercialSafe === false || !isCommercialSafeLicense(hit.license)) {
    return { entry: hit, absPath: null, license: hit.license, error: `audio.bgm "${hit.id}" has non-commercial or unverified license "${hit.license}"` };
  }

  const { relPath, expectedSha } = resolveCatalogBgmFile(hit, audioCfg.useBedStem);
  if (!relPath) {
    return { entry: hit, absPath: null, license: hit.license, error: `audio.bgm "${hit.id}" has no audio file in the catalog` };
  }
  const absPath = join(catalog.libraryDir, relPath);
  if (!existsSync(absPath)) {
    return { entry: hit, absPath, license: hit.license, error: `audio.bgm "${hit.id}" missing audio file "${relPath}"` };
  }
  if (!expectedSha) {
    return {
      entry: hit,
      absPath,
      license: hit.license,
      error: `audio.bgm "${hit.id}" missing sha256 in catalog for "${relPath}"`,
    };
  }
  const actualSha = sha256File(absPath);
  if (actualSha !== expectedSha) {
    return {
      entry: hit,
      absPath,
      license: hit.license,
      error: `audio.bgm "${hit.id}" sha256 mismatch on "${relPath}" (expected ${expectedSha}, got ${actualSha})`,
    };
  }
  return { entry: hit, absPath, license: hit.license, error: null };
}

export function validateEpisodeAudio(episode, {
  themeJson = {},
  orientation = 'portrait',
  epDir = process.cwd(),
  duration = null,
  dryAudio = false,
} = {}) {
  const { config, errors } = resolveAudioConfig(episode, themeJson, orientation, { epDir });
  const warnings = [];

  if (dryAudio || !config.enabled) {
    return {
      errors: dryAudio ? [] : errors,
      warnings,
      plan: { enabled: false, mode: 'dry-audio', sfxCount: 0, events: [] },
    };
  }

  const bgmTiming = episode?.bgmTiming;
  if (bgmTiming !== undefined && !isAudioTiming(bgmTiming, duration ?? Infinity)) {
    errors.push('Invalid bgmTiming: expected from, to and offset within the source timeline');
  }
  const { events, errors: sfxPlanErrors } = planSceneSfxEvents(episode, config, { duration });
  errors.push(...sfxPlanErrors);

  if (!config.bgm && events.length === 0) {
    return {
      errors,
      warnings,
      plan: {
        enabled: true,
        libraryDir: config.libraryDir,
        bgmId: null,
        bgmTitle: null,
        bgmPath: null,
        bgmLicense: null,
        useBedStem: config.useBedStem,
        bgmEnterAt: config.bgmEnterAt,
        bgmFadeInSec: config.bgmFadeInSec,
        bgmFadeOutSec: config.bgmFadeOutSec,
        bgmUnderVoiceDb: config.bgmUnderVoiceDb,
        duckingDb: config.duckingDb,
        autoMuteOnBeats: config.autoMuteOnBeats,
        muteRanges: config.muteRanges,
        sfxPack: config.sfxPack,
        sfxDensity: config.sfxDensity,
        sfxMasterGainDb: config.sfxMasterGainDb,
        sfxCount: 0,
        targetLufs: config.targetLufs,
        truePeakDb: config.truePeakDb,
        events: [],
      },
    };
  }

  const catalog = loadAudioCatalog(config.libraryDir);
  if (!catalog) {
    if (config.explicitLibraryDir || config.explicitBgm || config.explicitSfx || (config.bgm && bgmTiming)) {
      errors.push(`audio catalog not found at ${join(config.libraryDir, 'catalog.json')}`);
    } else {
      warnings.push(`audio library not found at ${config.libraryDir}; use --dry-audio or populate catalog.json before --render`);
    }
    return {
      errors,
      warnings,
      plan: {
        enabled: true,
        bgmId: config.bgm,
        useBedStem: config.useBedStem,
        bgmEnterAt: config.bgmEnterAt,
        bgmFadeInSec: config.bgmFadeInSec,
        bgmFadeOutSec: config.bgmFadeOutSec,
        targetLufs: config.targetLufs,
        truePeakDb: config.truePeakDb,
        sfxPack: config.sfxPack,
        sfxDensity: config.sfxDensity,
        sfxCount: events.length,
        muteRanges: config.muteRanges,
        events,
      },
    };
  }

  let resolvedBgm = null;
  if (config.bgm) {
    resolvedBgm = resolveBgmSelection(config, catalog, { epDir });
    if (resolvedBgm.error) {
      if (config.explicit || bgmTiming || (catalog.raw.bgm || []).length > 0) {
        errors.push(resolvedBgm.error);
      } else {
        warnings.push(`${resolvedBgm.error} (library has 0 BGM tracks ingested yet)`);
      }
    }
  }

  const resolvedEvents = [];
  for (const ev of events) {
    const sfxEntry = catalog.sfxById.get(ev.id);
    if (!sfxEntry) {
      errors.push(`SFX "${ev.id}" (@${ev.at}s) not found in catalog (${catalog.catPath})`);
      continue;
    }
    if (sfxEntry.commercialSafe === false || !isCommercialSafeLicense(sfxEntry.license)) {
      errors.push(`SFX "${sfxEntry.id}" has forbidden/non-commercial license "${sfxEntry.license}"`);
      continue;
    }
    const absSfx = join(catalog.libraryDir, sfxEntry.path);
    if (!existsSync(absSfx)) {
      errors.push(`SFX "${sfxEntry.id}" missing file "${sfxEntry.path}"`);
      continue;
    }
    if (!sfxEntry.sha256) {
      errors.push(`SFX "${sfxEntry.id}" missing sha256 in catalog for "${sfxEntry.path}"`);
      continue;
    }
    const actualSfxSha = sha256File(absSfx);
    if (actualSfxSha !== sfxEntry.sha256) {
      errors.push(`SFX "${sfxEntry.id}" sha256 mismatch on "${sfxEntry.path}" (expected ${sfxEntry.sha256}, got ${actualSfxSha})`);
      continue;
    }

    resolvedEvents.push({
      ...ev,
      canonicalId: sfxEntry.id,
      absPath: absSfx,
      license: sfxEntry.license,
      gainDb: sfxGainDb(sfxEntry, config, ev.gainOffsetDb),
    });
  }

  return {
    errors,
    warnings,
    plan: {
      enabled: true,
      libraryDir: config.libraryDir,
      bgmId: resolvedBgm?.entry?.id || config.bgm,
      bgmTitle: resolvedBgm?.entry?.title || null,
      bgmPath: resolvedBgm?.absPath || null,
      bgmLicense: resolvedBgm?.license || null,
      bgmTiming,
      useBedStem: config.useBedStem,
      bgmEnterAt: config.bgmEnterAt,
      bgmFadeInSec: config.bgmFadeInSec,
      bgmFadeOutSec: config.bgmFadeOutSec,
      bgmUnderVoiceDb: config.bgmUnderVoiceDb,
      duckingDb: config.duckingDb,
      sfxPack: config.sfxPack,
      sfxDensity: config.sfxDensity,
      sfxMasterGainDb: config.sfxMasterGainDb,
      sfxCount: resolvedEvents.length,
      muteRanges: config.muteRanges,
      targetLufs: config.targetLufs,
      truePeakDb: config.truePeakDb,
      events: resolvedEvents,
    },
  };
}

function decodeWavPcm16Stereo48k(filePath, cacheMap) {
  if (cacheMap.has(filePath)) return cacheMap.get(filePath);
  const buf = readFileSync(filePath);
  let pcm = null;
  if (buf.length > 44 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE') {
    let offset = 12;
    let audioFormat = 0;
    let channels = 0;
    let sampleRate = 0;
    let bitsPerSample = 0;
    let dataStart = -1;
    let dataLen = 0;
    while (offset + 8 <= buf.length) {
      const chunkId = buf.toString('ascii', offset, offset + 4);
      const chunkSize = buf.readUInt32LE(offset + 4);
      if (chunkId === 'fmt ' && chunkSize >= 16) {
        audioFormat = buf.readUInt16LE(offset + 8);
        channels = buf.readUInt16LE(offset + 10);
        sampleRate = buf.readUInt32LE(offset + 12);
        bitsPerSample = buf.readUInt16LE(offset + 22);
      } else if (chunkId === 'data') {
        dataStart = offset + 8;
        dataLen = Math.min(chunkSize, buf.length - dataStart);
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }
    if (audioFormat === 1 && channels === 2 && sampleRate === 48000 && bitsPerSample === 16 && dataStart >= 0) {
      const frames = Math.floor(dataLen / 4);
      const left = new Float32Array(frames);
      const right = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        left[i] = buf.readInt16LE(dataStart + i * 4) / 32768;
        right[i] = buf.readInt16LE(dataStart + i * 4 + 2) / 32768;
      }
      pcm = { left, right, frames };
    }
  }
  if (!pcm) {
    const raw = execFileSync('ffmpeg', [
      '-v', 'error', '-i', filePath,
      '-f', 's16le', '-acodec', 'pcm_s16le', '-ar', '48000', '-ac', '2', '-',
    ], { maxBuffer: 32 * 1024 * 1024 });
    const frames = Math.floor(raw.length / 4);
    const left = new Float32Array(frames);
    const right = new Float32Array(frames);
    for (let i = 0; i < frames; i++) {
      left[i] = raw.readInt16LE(i * 4) / 32768;
      right[i] = raw.readInt16LE(i * 4 + 2) / 32768;
    }
    pcm = { left, right, frames };
  }
  cacheMap.set(filePath, pcm);
  return pcm;
}

function writeWavPcm16Stereo48k(outPath, left, right) {
  const frames = left.length;
  const dataSize = frames * 4;
  const buf = Buffer.allocUnsafe(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(48000, 24);
  buf.writeUInt32LE(48000 * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  const ceiling = 0.7079; // -3.0 dBFS soft-clip ceiling on SFX bus
  for (let i = 0; i < frames; i++) {
    let l = left[i];
    let r = right[i];
    if (Math.abs(l) > ceiling) l = Math.sign(l) * ceiling * Math.tanh(Math.abs(l) / ceiling);
    if (Math.abs(r) > ceiling) r = Math.sign(r) * ceiling * Math.tanh(Math.abs(r) / ceiling);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r * 32767))), 44 + i * 4 + 2);
  }
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, buf);
  return outPath;
}

export function buildSfxTimelineWav(resolvedEvents, durationSec, outWavPath, { masterGainDb = 0 } = {}) {
  const sr = 48000;
  const totalFrames = Math.max(480, Math.ceil(durationSec * sr));
  const left = new Float32Array(totalFrames);
  const right = new Float32Array(totalFrames);
  const cacheMap = new Map();

  for (const ev of resolvedEvents) {
    if (!ev.absPath || !existsSync(ev.absPath)) continue;
    const clip = decodeWavPcm16Stereo48k(ev.absPath, cacheMap);
    const startFrame = Math.max(0, Math.round(ev.at * sr));
    if (!clip.frames || startFrame >= totalFrames) continue;
    let rawGainLin = 10 ** (((ev.gainDb ?? -7) + masterGainDb) / 20);
    let clipPeak = 0;
    for (let i = 0; i < clip.frames; i++) {
      const p = Math.max(Math.abs(clip.left[i]), Math.abs(clip.right[i]));
      if (p > clipPeak) clipPeak = p;
    }
    const maxSafeLin = clipPeak > 1e-4 ? (0.68 / clipPeak) : rawGainLin;
    const gainLin = Math.min(rawGainLin, maxSafeLin);
    const end = ev.to === undefined ? startFrame + clip.frames : Math.round(ev.to * sr);
    const len = Math.min(end, totalFrames) - startFrame;
    let sourceFrame = Math.round(((ev.offset ?? 0) % (clip.frames / sr)) * sr) % clip.frames;
    for (let i = 0; i < len; i++) {
      left[startFrame + i] += clip.left[sourceFrame] * gainLin;
      right[startFrame + i] += clip.right[sourceFrame] * gainLin;
      if (++sourceFrame === clip.frames) sourceFrame = 0;
    }
  }
  return writeWavPcm16Stereo48k(outWavPath, left, right);
}

export function buildBgmEnvelopeExpr({ duration, timing, enterAt = 0, fadeInSec = 0.65, fadeOutSec = 1.2, muteRanges = [] }) {
  const factors = [];
  if (timing) {
    if (fadeInSec > 0) factors.push(`clip((t-${timing.from})/${fadeInSec},0,1)`);
    if (fadeOutSec > 0) factors.push(`clip((${timing.to}-t)/${fadeOutSec},0,1)`);
  } else {
    const fi = Math.max(0.25, Number(fadeInSec || 0.45));
    if (enterAt > 0) {
      factors.push(`if(lt(t,${enterAt.toFixed(3)}),0,if(lt(t,${(enterAt + fi).toFixed(3)}),(t-${enterAt.toFixed(3)})/${fi.toFixed(3)},1))`);
    } else {
      factors.push(`if(lt(t,0.35),t/0.35,1)`);
    }
    if (fadeOutSec > 0 && duration > fadeOutSec + 0.5) {
      const foStart = Math.max(0, duration - fadeOutSec);
      factors.push(`if(gt(t,${foStart.toFixed(3)}),max(0,(${duration.toFixed(3)}-t)/${fadeOutSec.toFixed(3)}),1)`);
    }
  }
  for (const mr of muteRanges) {
    const rDown = 0.14;
    const rUp = 0.24;
    const d0 = Math.max(0, mr.from - rDown);
    const u1 = mr.to + rUp;
    factors.push(
      `if(lt(t,${d0.toFixed(3)}),1,if(lt(t,${mr.from.toFixed(3)}),(${mr.from.toFixed(3)}-t)/${Math.max(0.01, mr.from - d0).toFixed(3)},if(lt(t,${mr.to.toFixed(3)}),0,if(lt(t,${u1.toFixed(3)}),(t-${mr.to.toFixed(3)})/${rUp.toFixed(3)},1))))`
    );
  }
  return factors.join('*') || '1';
}

function bgmClipFilter(plan, duration, eq) {
  const timing = plan.bgmTiming;
  if (!timing) return `atrim=0:${duration.toFixed(4)},asetpts=PTS-STARTPTS,${eq}`;
  const seconds = sfxDuration(plan.bgmPath, {}, statSync(plan.bgmPath));
  if (!(seconds > 0)) throw new Error('Cannot determine music duration for ' + plan.bgmPath);
  const sr = 48000;
  const first = Math.round((timing.offset % seconds) * sr);
  const start = Math.round(timing.from * sr);
  const length = Math.round(timing.to * sr) - start;
  return `aresample=${sr},atrim=start_sample=${first}:end_sample=${first + length},asetpts=PTS-STARTPTS,${eq},` +
    `adelay=${start}S:all=1,apad=whole_len=${Math.ceil(duration * sr)}`;
}

export function measureAudioLoudness(filePath) {
  const res = spawnSync('ffmpeg', [
    '-nostats', '-hide_banner',
    '-i', filePath,
    '-filter_complex', 'ebur128=peak=true',
    '-f', 'null', '-',
  ], { encoding: 'utf8' });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(`ffmpeg ebur128 failed (${res.status}): ${(res.stderr || '').slice(-400)}`);
  const out = `${res.stdout || ''}
${res.stderr || ''}`;
  const iMatches = [...out.matchAll(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/g)];
  const tpMatches = [...out.matchAll(/Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/g)];
  const lraMatches = [...out.matchAll(/LRA:\s*(\d+(?:\.\d+)?)\s*LU/g)];
  return {
    integratedLufs: iMatches.length ? Number(Number(iMatches.at(-1)[1]).toFixed(2)) : -70,
    truePeakDb: tpMatches.length ? Number(Number(tpMatches.at(-1)[1]).toFixed(2)) : -70,
    lra: lraMatches.length ? Number(Number(lraMatches.at(-1)[1]).toFixed(2)) : 0,
  };
}

function measureFilterLoudnormJson(args, { targetLufs = -16, truePeakDb = -1.5, lra = 11 } = {}) {
  const res = spawnSync('ffmpeg', args, { encoding: 'utf8' });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(`ffmpeg loudnorm measure failed (${res.status}): ${(res.stderr || '').slice(-400)}`);
  const out = `${res.stdout || ''}\n${res.stderr || ''}`;
  const matches = out.match(/\{\s*"input_i"[\s\S]*?\}/g);
  if (!matches || !matches.length) return null;
  try {
    return JSON.parse(matches.at(-1));
  } catch {
    return null;
  }
}

function measureLoudnormJson(filePath, { targetLufs, truePeakDb, lra = 11 }) {
  const res = spawnSync('ffmpeg', [
    '-nostats', '-hide_banner',
    '-i', filePath,
    '-af', `loudnorm=I=${targetLufs}:TP=${truePeakDb}:LRA=${lra}:print_format=json`,
    '-f', 'null', '-',
  ], { encoding: 'utf8' });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(`ffmpeg loudnorm measure failed (${res.status}): ${(res.stderr || '').slice(-400)}`);
  const out = `${res.stdout || ''}
${res.stderr || ''}`;
  const m = out.match(/\{\s*"input_i"[\s\S]*?\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch {
    return null;
  }
}

export function renderEpisodeAudioMix({
  episode,
  videoPath,
  hasSourceAudio = true,
  duration,
  themeJson = {},
  orientation = 'portrait',
  epDir = process.cwd(),
  workDir,
}) {
  const check = validateEpisodeAudio(episode, { themeJson, orientation, epDir, duration });
  if (check.errors.length) {
    throw new Error(`Audio check failed:\n${check.errors.join('\n')}`);
  }
  const plan = check.plan;
  if (!plan.enabled) return null;

  mkdirSync(workDir, { recursive: true });
  const mixDir = mkdtempSync(join(workDir, 'mix-'));
  try {
  const voiceWav = join(mixDir, 'audio_voice_leveled.wav');
  const sfxWav = join(mixDir, 'audio_sfx_bus.wav');
  const premixWav = join(mixDir, 'audio_premix.wav');
  const masterWav = join(mixDir, 'audio_mix_master.wav');

  // 1. Extract & level speech stem so voice-to-BGM & voice-to-SFX ratios stay rock-consistent
  const voiceTargetLufs = plan.targetLufs - 0.6;
  if (hasSourceAudio) {
    const rawVoiceWav = join(mixDir, 'audio_voice_raw.wav');
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-i', videoPath,
      '-vn', '-af', 'highpass=f=75',
      '-t', duration.toFixed(4),
      '-c:a', 'pcm_s24le', '-ar', '48000', '-ac', '2',
      rawVoiceWav,
    ]);
    const vm = measureLoudnormJson(rawVoiceWav, { targetLufs: voiceTargetLufs, truePeakDb: -2.0, lra: 9 });
    let voiceAf = `loudnorm=I=${voiceTargetLufs}:TP=-2.0:LRA=9`;
    if (vm && Number.isFinite(Number(vm.input_i)) && Number(vm.input_i) > -60) {
      voiceAf = `loudnorm=I=${voiceTargetLufs}:TP=-2.0:LRA=9:measured_I=${vm.input_i}:measured_TP=${vm.input_tp}:measured_LRA=${vm.input_lra}:measured_thresh=${vm.input_thresh}:offset=${vm.target_offset}:linear=true`;
    }
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-i', rawVoiceWav,
      '-af', `${voiceAf},alimiter=limit=0.7943:attack=4:release=45:level=disabled`,
      '-t', duration.toFixed(4),
      '-c:a', 'pcm_s24le', '-ar', '48000', '-ac', '2',
      voiceWav,
    ]);
  } else {
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
      '-t', duration.toFixed(4),
      '-c:a', 'pcm_s24le',
      voiceWav,
    ]);
  }

  // 2. Build sample-accurate SFX bus WAV
  buildSfxTimelineWav(plan.events, duration, sfxWav, { masterGainDb: plan.sfxMasterGainDb });

  // 3. Mix Voice + surgical-EQ & optical-sidechain-ducked BGM + SFX bus
  if (plan.bgmPath && existsSync(plan.bgmPath)) {
    const envExpr = buildBgmEnvelopeExpr({
      duration,
      enterAt: plan.bgmEnterAt,
      timing: plan.bgmTiming,
      fadeInSec: plan.bgmFadeInSec,
      fadeOutSec: plan.bgmFadeOutSec,
      muteRanges: plan.muteRanges,
    });
    const useSc = plan.duckingDb > 0.2 && hasSourceAudio;
    const scThresholdLin = Math.max(0.04, Math.min(0.30, 10 ** ((voiceTargetLufs - 2.4) / 20)));
    const ratio = plan.duckingDb <= 0.2 ? 1.0 : Math.max(1.4, Math.min(4.0, 1 + plan.duckingDb * 0.35));
    const scParams = `threshold=${scThresholdLin.toFixed(4)}:ratio=${ratio.toFixed(2)}:attack=25:release=380:knee=4:level_sc=1:makeup=1`;
    const bgmEq = 'highpass=f=50,equalizer=f=220:t=q:w=1.2:g=-2.5,equalizer=f=2400:t=q:w=1.1:g=-4.0,equalizer=f=4500:t=q:w=1.2:g=-2.0,lowpass=f=9800';

    // Closed-loop BGM gain calibration: measure actual post-EQ (+ post-sidechain) loudness so BGM hits voiceTargetLufs + bgmUnderVoiceDb
    const sampleDur = Math.max(0.5, Math.min(duration, 24));
    const scProbeFilter = useSc
      ? `[1:a]atrim=0:${sampleDur.toFixed(4)},asetpts=PTS-STARTPTS,${bgmEq}[b_eq];[b_eq][0:a]sidechaincompress=${scParams},loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json`
      : `[0:a]atrim=0:${sampleDur.toFixed(4)},asetpts=PTS-STARTPTS,${bgmEq},loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json`;
    const scProbeArgs = useSc
      ? ['-nostats', '-hide_banner', '-i', voiceWav, '-stream_loop', '-1', '-i', plan.bgmPath, '-t', sampleDur.toFixed(4), '-filter_complex', scProbeFilter, '-f', 'null', '-']
      : ['-nostats', '-hide_banner', '-stream_loop', '-1', '-i', plan.bgmPath, '-t', sampleDur.toFixed(4), '-filter_complex', scProbeFilter, '-f', 'null', '-'];
    let measuredBgmScLufs = -18.0;
    try {
      const mSc = measureFilterLoudnormJson(scProbeArgs);
      if (mSc && Number.isFinite(Number(mSc.input_i)) && Number(mSc.input_i) > -65) {
        measuredBgmScLufs = Number(mSc.input_i);
      }
    } catch {}
    const desiredBgmUnderVoiceLufs = voiceTargetLufs + plan.bgmUnderVoiceDb;
    const bgmGainDb = Math.max(-36, Math.min(18, desiredBgmUnderVoiceLufs - measuredBgmScLufs));

    const scFilter = useSc
      ? `[bgm_env][v_sc]sidechaincompress=${scParams}[bgm_out]`
      : `[bgm_env]anull[bgm_out]`;
    const fg = [
      `[0:a]asplit=2[v_main][v_sc]`,
      `[1:a]${bgmClipFilter(plan, duration, bgmEq)},volume=${bgmGainDb.toFixed(2)}dB,volume='${envExpr}':eval=frame[bgm_env]`,
      ...(useSc ? [scFilter] : [`[v_sc]anullsink`, scFilter]),
      `[v_main][bgm_out][2:a]amix=inputs=3:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.8318:attack=4:release=40:level=disabled[premix]`,
    ].join(';');

    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-i', voiceWav,
      '-stream_loop', '-1', '-i', plan.bgmPath,
      '-i', sfxWav,
      '-filter_complex', fg,
      '-map', '[premix]',
      '-t', duration.toFixed(4),
      '-c:a', 'pcm_s24le', '-ar', '48000', '-ac', '2',
      premixWav,
    ]);
  } else {
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-i', voiceWav,
      '-i', sfxWav,
      '-filter_complex', '[0:a][1:a]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.8318:attack=4:release=40:level=disabled[premix]',
      '-map', '[premix]',
      '-t', duration.toFixed(4),
      '-c:a', 'pcm_s24le', '-ar', '48000', '-ac', '2',
      premixWav,
    ]);
  }

  // 4. Master Bus Two-Pass Linear Loudnorm + fine trim guard for AAC true-peak safety (<= -1.0 dBTP)
  const effTp = Math.min(plan.truePeakDb, -1.6);
  const limitLin = (10 ** (effTp / 20)).toFixed(5);
  const m1 = measureLoudnormJson(premixWav, { targetLufs: plan.targetLufs, truePeakDb: effTp, lra: 11 });
  let masterAf = `loudnorm=I=${plan.targetLufs}:TP=${effTp}:LRA=11`;
  if (m1 && Number.isFinite(Number(m1.input_i)) && Number(m1.input_i) > -65) {
    masterAf = `loudnorm=I=${plan.targetLufs}:TP=${effTp}:LRA=11:measured_I=${m1.input_i}:measured_TP=${m1.input_tp}:measured_LRA=${m1.input_lra}:measured_thresh=${m1.input_thresh}:offset=${m1.target_offset}:linear=true`;
  }
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-i', premixWav,
    '-af', `${masterAf},alimiter=limit=${limitLin}:attack=4:release=45:level=disabled`,
    '-t', duration.toFixed(4),
    '-c:a', 'pcm_s24le', '-ar', '48000', '-ac', '2',
    masterWav,
  ]);

  let stats = measureAudioLoudness(masterWav);
  if (stats.integratedLufs > -60 && Math.abs(stats.integratedLufs - plan.targetLufs) > 0.45) {
    const deltaDb = Math.max(-6, Math.min(6, plan.targetLufs - stats.integratedLufs));
    const trimmedWav = join(mixDir, 'audio_mix_trimmed.wav');
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-i', masterWav,
      '-af', `volume=${deltaDb.toFixed(2)}dB,alimiter=limit=${limitLin}:attack=3:release=40:level=disabled`,
      '-t', duration.toFixed(4),
      '-c:a', 'pcm_s24le', '-ar', '48000', '-ac', '2',
      trimmedWav,
    ]);
    writeFileSync(masterWav, readFileSync(trimmedWav));
    stats = measureAudioLoudness(masterWav);
  }

  return {
    masterWav,
    mixDir,
    plan,
    stats,
  };
  } catch (err) {
    rmSync(mixDir, { recursive: true, force: true });
    throw err;
  }
}

export const SCREENCAST_INTERACTION_SFX = {
  pop:     { id: 'ui-tech/ui-pop-warm',         gainOffsetDb: -1.5 },
  click:   { id: 'ui-tech/mouse-click-clean',   gainOffsetDb: -1.0 },
  drop:    { id: 'emphasis/crisp-snap',         gainOffsetDb: -2.0 },
  type:    { id: 'ui-tech/key-typing-burst-1s', gainOffsetDb: -3.5 },
  key:     { id: 'ui-tech/key-mech-soft',       gainOffsetDb: -2.0 },
  return:  { id: 'ui-tech/typewriter-return',   gainOffsetDb: -3.0 },
  zoom:    { id: 'ui-tech/loupe-zoom',          gainOffsetDb: -2.5 },
  glide:   { id: 'paper-desk/paper-slide-in',   gainOffsetDb: -2.5 },
  switch:  { id: 'transition/air-swish-velvet', gainOffsetDb: -2.5 },
  shutter: { id: 'ui-tech/shutter-leaf-soft',   gainOffsetDb: -2.0 },
  reveal:  { id: 'emphasis/chime-reveal-warm',  gainOffsetDb: -1.5 },
  thump:   { id: 'emphasis/warm-thump-soft',    gainOffsetDb: -2.5 },
  tick:    { id: 'emphasis/woodblock-tick',     gainOffsetDb: -2.0 },
};

function resolveInteractionSpec(spec, ctxLabel, errors) {
  if (!spec || typeof spec !== 'object') {
    errors.push(`${ctxLabel} must be an object`);
    return null;
  }
  const preset = typeof spec.type === 'string'
    ? SCREENCAST_INTERACTION_SFX[spec.type.trim().toLowerCase()]
    : null;
  if (typeof spec.type === 'string' && !preset && typeof spec.id !== 'string') {
    const allowed = Object.keys(SCREENCAST_INTERACTION_SFX).join('|');
    errors.push(`${ctxLabel}.type "${spec.type}" is unknown (expected ${allowed}, or provide explicit catalog id)`);
    return null;
  }
  const id = typeof spec.id === 'string' && spec.id.trim() ? spec.id.trim() : preset?.id;
  if (!id) {
    errors.push(`${ctxLabel} requires either a valid "type" or catalog "id"`);
    return null;
  }
  const gainOffsetDb = typeof spec.gainOffsetDb === 'number' && Number.isFinite(spec.gainOffsetDb)
    ? spec.gainOffsetDb
    : (preset?.gainOffsetDb ?? 0);
  return {
    id,
    gainOffsetDb,
    reason: typeof spec.reason === 'string' && spec.reason.trim()
      ? spec.reason.trim()
      : (typeof spec.type === 'string' ? `interaction:${spec.type}` : 'custom'),
  };
}

export function planScreencastSfxEvents(shotsCfg, { duration = null } = {}) {
  const errors = [];
  const rawAudio = shotsCfg?.audio;
  if (rawAudio === false || rawAudio === 'off' || rawAudio?.enabled === false) {
    return { events: [], errors };
  }
  const audioObj = rawAudio && typeof rawAudio === 'object' ? rawAudio : {};
  const sfxOff = audioObj.sfx === false || audioObj.sfxDensity === 'off' || audioObj.sfxPack === false || audioObj.sfxPack === 'off';
  if (sfxOff) {
    return { events: [], errors };
  }

  const shots = Array.isArray(shotsCfg?.shots) ? shotsCfg.shots : [];
  const chapters = Array.isArray(shotsCfg?.chapters) ? shotsCfg.chapters : [];
  const interactions = Array.isArray(shotsCfg?.interactions) ? shotsCfg.interactions : [];
  const { ranges: muteRanges } = normalizeMuteRanges(audioObj.muteRanges);
  const autoSfx = audioObj.autoSfx !== false;
  const maxT = duration ?? Math.max(0, ...shots.map(s => Number(s?.to || 0)));

  const rawEvents = [];
  const pushEv = (id, at, { sceneId = null, reason = id, priority = 3, gainOffsetDb = 0, explicit = false } = {}) => {
    if (typeof at !== 'number' || !Number.isFinite(at)) return;
    if (at < 0 || (maxT > 0 && at > maxT - 0.04)) return;
    rawEvents.push({
      id,
      at: Number(at.toFixed(3)),
      sceneId,
      reason,
      priority,
      gainOffsetDb,
      explicit,
    });
  };

  // 1. Explicit top-level desktop UI interactions
  for (let i = 0; i < interactions.length; i++) {
    const item = interactions[i];
    const at = Number(item?.at);
    if (!Number.isFinite(at) || at < 0) {
      errors.push(`interactions[${i}].at must be a non-negative number`);
      continue;
    }
    const spec = resolveInteractionSpec(item, `interactions[${i}]`, errors);
    if (!spec) continue;
    pushEv(spec.id, at, {
      reason: spec.reason,
      priority: 10,
      gainOffsetDb: spec.gainOffsetDb,
      explicit: true,
    });
  }

  // 2. Per-shot explicit SFX & auto spotlight/glide SFX
  for (let i = 0; i < shots.length; i++) {
    const sh = shots[i];
    if (!sh || typeof sh !== 'object') continue;
    const sid = sh.id || `shot_${i}`;
    if (sh.sfx === false) continue;

    const customRaw = Array.isArray(sh.sfx) ? sh.sfx : (sh.sfx && typeof sh.sfx === 'object' ? [sh.sfx] : null);
    if (customRaw) {
      for (let j = 0; j < customRaw.length; j++) {
        const cev = customRaw[j];
        const at = cev?.at !== undefined ? Number(cev.at) : Number(sh.from);
        if (!Number.isFinite(at) || at < 0) {
          errors.push(`shots[${i}].sfx[${j}].at must be a non-negative number`);
          continue;
        }
        const spec = resolveInteractionSpec(cev, `shots[${i}].sfx[${j}]`, errors);
        if (!spec) continue;
        pushEv(spec.id, at, {
          sceneId: sid,
          reason: spec.reason,
          priority: 10,
          gainOffsetDb: spec.gainOffsetDb,
          explicit: true,
        });
      }
      if (sh.sfxReplace === true) continue;
    }

    if (autoSfx && sh.spotlight) {
      const preset = sh.glide ? SCREENCAST_INTERACTION_SFX.glide : SCREENCAST_INTERACTION_SFX.zoom;
      pushEv(preset.id, Number(sh.from), {
        sceneId: sid,
        reason: sh.glide ? 'auto:spotlight-glide' : 'auto:spotlight-zoom',
        priority: 3,
        gainOffsetDb: preset.gainOffsetDb,
      });
    }
  }

  // 3. Auto chapter pill ticks
  if (autoSfx) {
    for (let i = 0; i < chapters.length; i++) {
      const ch = chapters[i];
      if (!ch || typeof ch !== 'object' || ch.sfx === false) continue;
      const preset = SCREENCAST_INTERACTION_SFX.tick;
      pushEv(preset.id, Number(ch.from), {
        sceneId: `chapter_${ch.num || i + 1}`,
        reason: 'auto:chapter-pill',
        priority: 4,
        gainOffsetDb: preset.gainOffsetDb,
      });
    }
  }

  // Filter non-explicit auto cues inside strict interior of muteRanges
  const muteFiltered = rawEvents.filter(ev => {
    if (ev.explicit) return true;
    return !muteRanges.some(mr => ev.at > mr.from + 0.05 && ev.at < mr.to - 0.05);
  });

  // Sort and de-cluster: explicit interactions win over nearby auto cues
  muteFiltered.sort((a, b) => a.at - b.at || b.priority - a.priority);
  const deduped = [];
  for (const ev of muteFiltered) {
    const prev = deduped.at(-1);
    if (prev) {
      const gap = Math.abs(ev.at - prev.at);
      const bothExplicit = ev.explicit && prev.explicit;
      const minGap = bothExplicit ? 0.18 : (ev.explicit || prev.explicit ? 0.35 : 0.45);
      if (gap < minGap) {
        if (ev.priority > prev.priority) {
          deduped[deduped.length - 1] = ev;
        }
        continue;
      }
    }
    deduped.push(ev);
  }

  return { events: deduped, errors };
}

export function buildScreencastEpisode(shotsCfg, { duration = null } = {}) {
  const { events, errors } = planScreencastSfxEvents(shotsCfg, { duration });
  const rawAudio = shotsCfg?.audio;
  let audio;
  if (rawAudio === false || rawAudio === 'off' || rawAudio?.enabled === false) {
    audio = false;
  } else {
    const base = rawAudio && typeof rawAudio === 'object' ? { ...rawAudio } : {};
    if (base.bgm === undefined && base.mood === undefined) {
      base.mood = 'workflow';
    }
    if (base.sfxPack === undefined) base.sfxPack = 'landscape-screencast';
    if (base.targetLufs === undefined) base.targetLufs = -16;
    if (base.truePeakDb === undefined) base.truePeakDb = -1.2;
    audio = base;
  }

  const maxT = duration ?? Math.max(0.1, ...(Array.isArray(shotsCfg?.shots) ? shotsCfg.shots.map(s => Number(s?.to || 0)) : [0]));
  const episode = {
    audio,
    scenes: [
      {
        id: 'screencast_master',
        from: 0,
        to: maxT,
        mode: 'screen-focus',
        sfx: events.map(ev => ({
          id: ev.id,
          at: ev.at,
          reason: ev.reason,
          gainOffsetDb: ev.gainOffsetDb,
        })),
        sfxReplace: true,
      },
    ],
  };

  return { episode, errors };
}

function probeVideoMedia(videoPath) {
  const raw = execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration:stream=codec_type',
    '-of', 'json',
    videoPath,
  ], { encoding: 'utf8' });
  const data = JSON.parse(raw);
  const duration = Number(data?.format?.duration || 0);
  const hasAudio = (data?.streams || []).some(s => s.codec_type === 'audio');
  return { duration, hasAudio };
}

function runScreencastCli(argv) {
  const pos = [];
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check') {
      opts.check = true;
    } else if (a.startsWith('--') && i + 1 < argv.length) {
      opts[a.slice(2)] = argv[++i];
    } else {
      pos.push(a);
    }
  }
  const configArg = pos[0] || opts.config;
  if (!configArg) {
    console.error('Usage: audio-mix.mjs screencast <shots.json> [--video <in.mp4>] [--out <out.mp4>] [--audio-preview <out.mp3>] [--report <plan.json>] [--check]');
    process.exit(2);
  }
  const cfgPath = resolve(configArg);
  const epDir = dirname(cfgPath);
  const shotsCfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  const videoArg = opts.video || shotsCfg.video;
  const videoPath = videoArg ? (isAbsolute(videoArg) ? videoArg : resolve(epDir, videoArg)) : null;

  let duration = null;
  let hasSourceAudio = false;
  if (videoPath && existsSync(videoPath)) {
    const probed = probeVideoMedia(videoPath);
    duration = probed.duration > 0 ? probed.duration : null;
    hasSourceAudio = probed.hasAudio;
  }

  const { episode, errors: planErrors } = buildScreencastEpisode(shotsCfg, { duration });
  const check = validateEpisodeAudio(episode, {
    orientation: 'landscape',
    epDir,
    duration,
  });
  const allErrors = [...planErrors, ...check.errors];
  if (allErrors.length) {
    console.error('Screencast audio validation failed:');
    for (const e of allErrors) console.error(`  - ${e}`);
    process.exit(1);
  }
  for (const w of check.warnings) {
    console.warn(`[audio-mix] warning: ${w}`);
  }

  if (opts.check) {
    console.log(JSON.stringify({
      enabled: check.plan.enabled,
      bgmId: check.plan.bgmId || null,
      sfxCount: check.plan.events?.length || 0,
      muteRanges: check.plan.muteRanges || [],
      targetLufs: check.plan.targetLufs,
      warnings: check.warnings,
    }, null, 2));
    return;
  }

  if (!check.plan.enabled) {
    console.log('[audio-mix] Audio mixing disabled by config; skipping.');
    return;
  }
  if (!videoPath || !existsSync(videoPath)) {
    console.error(`Input video not found: ${videoPath || '(unset)'}`);
    process.exit(1);
  }
  if (!duration || duration <= 0) {
    console.error(`Unable to determine duration for video: ${videoPath}`);
    process.exit(1);
  }

  const outMp4 = opts.out ? resolve(opts.out) : null;
  const previewMp3 = opts['audio-preview'] ? resolve(opts['audio-preview']) : null;
  const reportPath = opts.report ? resolve(opts.report) : null;
  const workDir = outMp4 ? dirname(outMp4) : (previewMp3 ? dirname(previewMp3) : epDir);

  const res = renderEpisodeAudioMix({
    episode,
    videoPath,
    hasSourceAudio,
    duration,
    orientation: 'landscape',
    epDir,
    workDir,
  });

  try {
    if (previewMp3) {
      mkdirSync(dirname(previewMp3), { recursive: true });
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'warning',
        '-i', res.masterWav,
        '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '48000',
        previewMp3,
      ]);
      console.log(`[audio-mix] Saved audio preview -> ${previewMp3} (${res.stats.integratedLufs} LUFS)`);
    }

    if (outMp4) {
      mkdirSync(dirname(outMp4), { recursive: true });
      const sameTarget = resolve(outMp4) === resolve(videoPath);
      const muxTarget = sameTarget ? join(res.mixDir, 'muxed_out.mp4') : outMp4;
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'warning',
        '-i', videoPath,
        '-i', res.masterWav,
        '-map', '0:v:0', '-map', '1:a:0',
        '-c:v', 'copy',
        '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
        '-movflags', '+faststart',
        muxTarget,
      ]);
      if (sameTarget) {
        copyFileSync(muxTarget, outMp4);
      }
      console.log(`[audio-mix] Mixed ${res.plan.bgmId || 'no-bgm'} + ${res.plan.events.length} SFX (${res.stats.integratedLufs} LUFS, ${res.stats.truePeakDb} dBTP) -> ${outMp4}`);
    }

    if (reportPath) {
      mkdirSync(dirname(reportPath), { recursive: true });
      writeFileSync(reportPath, JSON.stringify({
        bgmId: res.plan.bgmId,
        bgmPath: res.plan.bgmPath,
        muteRanges: res.plan.muteRanges,
        events: res.plan.events,
        stats: res.stats,
      }, null, 2), 'utf8');
    }
  } finally {
    if (res?.mixDir) rmSync(res.mixDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [sub, ...rest] = process.argv.slice(2);
  if (sub === 'screencast') {
    runScreencastCli(rest);
  } else {
    console.error('Usage: audio-mix.mjs screencast <shots.json> [--video <in.mp4>] [--out <out.mp4>] [--audio-preview <out.mp3>] [--report <plan.json>] [--check]');
    process.exit(sub === '--help' || sub === '-h' ? 0 : 2);
  }
}

#!/usr/bin/env node
// fango-cut modular theme-pack compositor (unified 9:16 portrait & 16:9 landscape):
//   --check  : schema + rhythm + asset + DOM visual QA (saves qa-audit.jpg on failure)
//   --sheet  : Gate 2 contact sheet with real frames + cutout/camera PiP + themed subtitles
//   --render : Gate 3 one-click final.mp4 composite (video + focus/blur + B-roll + PiP + subtitles + .srt)

import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, parse, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { openingErrors, openingFrameHash, openingFrameSpecs, openingFrameStamp, openingReview, requireOpeningApproval } from './opening-qa.mjs';
import { activeCutRanges, retimeCues, cutVideoFilter, cutAudioFilter } from './edit-cuts.mjs';
import { collectFontsCss } from './fonts.mjs';
export { collectFontsCss };
import { copyAsset, writeProject, renderProject, snapshotProject } from './hyperframes.mjs';
import { cutoutFrame, cutoutClipToMov, detectFaceBox } from './cutout.mjs';
import { validateEpisodeAudio, renderEpisodeAudioMix, shouldMixEpisodeAudio } from './audio-mix.mjs';
import { checkTopWave } from './portrait-plan.mjs';
import { resolvePalette as resolveFramedPalette, computeSplitWipeRatio, explainerInputErrors } from '../themes/framed-ip/scenes.js';
import {
  loadPreset,
  resolveSubtitlePreset,
  normalizeWords,
  segmentWords,
  formatSrt,
  formatSubtitleHtml,
  subtitleAtTime,
  subtitleHiddenAtTime,
  subtitleYRatioForCue,
  sliceCuesByScenes,
  lightModeAtTime,
  probeVideo,
  renderSubtitleLayer,
} from './subtitles.mjs';
import { applyImageEdits, mapSceneImages } from './image-layers.mjs';
import { defaultRenderOutputPath, expandHome } from './config.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = resolve(SCRIPT_DIR, '..');
const REPO_ROOT = resolve(SKILL_DIR, '../../..');
const STAGE_HTML = join(SKILL_DIR, 'templates', 'editorial-stage.html');
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const VALID_MODES = new Set(['speaker', 'chapter-lead', 'broll-pip', 'broll-full', 'screen-focus']);

const DEFAULT_LANDSCAPE_CANVAS = { width: 1920, height: 1080, fps: 30 };
const DEFAULT_LANDSCAPE_LAYOUT = {
  safeStageBox: [0.022, 0.098, 0.785, 0.895],
  fullStageBox: [0.022, 0.098, 0.978, 0.895],
  subtitleBox: [0.06, 0.905, 0.94, 0.985],
  cameraPip: { x: 1552, y: 28, w: 336, h: 186, radius: 12, border: 3 },
  minFontSize: 14,
};

const DEFAULT_STANDARD_CANVAS = { width: 1440, height: 1080, fps: 30 };
const DEFAULT_STANDARD_LAYOUT = {
  safeStageBox: [0.028, 0.098, 0.775, 0.895],
  fullStageBox: [0.028, 0.098, 0.972, 0.895],
  subtitleBox: [0.06, 0.90, 0.94, 0.985],
  cameraPip: { x: 1126, y: 28, w: 286, h: 162, radius: 12, border: 3 },
  minFontSize: 16,
};

function resolveRel(baseDir, p) {
  if (!p) return null;
  return isAbsolute(p) ? p : resolve(baseDir, p);
}

export function isHorizontalOrientation(orientation) {
  return orientation === 'landscape' || orientation === 'standard';
}

export function needsDepthCutout(scene) {
  if (!scene || scene.depthCutout === false || scene.mode === 'broll-full') return false;
  return scene.template === 'depthKeywords' || scene.depthLayer === 'behind-speaker';
}

export function resolveOrientation(episode) {
  const raw = episode?.orientation ?? episode?.aspect;
  if (raw === undefined || raw === null || raw === '') return 'portrait';
  const norm = String(raw).trim().toLowerCase();
  if (norm === 'portrait' || norm === '9:16' || norm === 'vertical') return 'portrait';
  if (norm === 'landscape' || norm === '16:9' || norm === 'horizontal') return 'landscape';
  if (norm === 'standard' || norm === '4:3' || norm === '4x3' || norm === 'academy') return 'standard';
  return null;
}

export function resolveThemeLayout(theme, orientation = 'portrait', episode = {}) {
  const orient = orientation === 'landscape'
    ? 'landscape'
    : (orientation === 'standard' ? 'standard' : 'portrait');
  const spec = theme?.orientations?.[orient];
  if (orient === 'landscape') {
    const canvas = { ...DEFAULT_LANDSCAPE_CANVAS, ...(spec?.canvas || {}) };
    const layout = {
      ...DEFAULT_LANDSCAPE_LAYOUT,
      ...(spec?.layout || {}),
      cameraPip: { ...DEFAULT_LANDSCAPE_LAYOUT.cameraPip, ...(spec?.layout?.cameraPip || {}) },
    };
    if (episode.cameraPip?.source && episode.cameraPip.preset === 'classic-inset') {
      // Reserve the note column and leave the chapter rail above the camera.
      const { width, height } = canvas;
      const w = 2 * Math.round(width * 0.11);
      const inset = {
        ...layout.cameraPip, w, h: 2 * Math.round(w * 9 / 32),
        x: Math.round(width * 0.96) - w, y: Math.round(height * 0.164),
      };
      const dest = resolveRectPx(episode.cameraPip.dest, width, height);
      layout.cameraPip = { ...inset, ...dest };
      const [left, top, right, bottom] = layout.safeStageBox;
      const edge = layout.cameraPip.x / width - 0.03;
      if (edge > left) layout.safeStageBox = [left, top, Math.min(right, edge), bottom];
    }
    return { orientation: orient, canvas, layout };
  }
  if (orient === 'standard') {
    const canvas = { ...DEFAULT_STANDARD_CANVAS, ...(spec?.canvas || {}) };
    const layout = {
      ...DEFAULT_STANDARD_LAYOUT,
      ...(spec?.layout || {}),
      cameraPip: { ...DEFAULT_STANDARD_LAYOUT.cameraPip, ...(spec?.layout?.cameraPip || {}) },
    };
    return { orientation: orient, canvas, layout };
  }
  const canvas = { width: 1080, height: 1920, fps: 30, ...(theme?.canvas || {}), ...(spec?.canvas || {}) };
  const layout = { ...(theme?.layout || {}), ...(spec?.layout || {}), minFontSize: spec?.layout?.minFontSize ?? 26 };
  if (episode.topWave && theme?.id === 'framed-ip') {
    layout.topWave = episode.topWave;
    layout.framedWindow = { x: 84, y: 364, w: 912, h: 1188, radius: 36 };
    layout.safeArea = { left: 108, top: 231, right: 173, bottom: 480 };
    layout.subtitleBox = [120/1080, 1330/1920, 895/1080, 1436/1920];
  }
  return { orientation: orient, canvas, layout };
}

export function resolveRectPx(rect, refW, refH) {
  if (!rect) return null;
  let x, y, w, h;
  if (Array.isArray(rect) && rect.length >= 4) {
    [x, y, w, h] = rect.map(Number);
  } else if (typeof rect === 'object' && rect.w !== undefined && rect.h !== undefined) {
    x = Number(rect.x || 0);
    y = Number(rect.y || 0);
    w = Number(rect.w);
    h = Number(rect.h);
  } else {
    return null;
  }
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
  const isNorm = x >= 0 && y >= 0 && x <= 1.0001 && y <= 1.0001 && w <= 1.0001 && h <= 1.0001;
  let px = isNorm ? Math.round(x * refW) : Math.round(x);
  let py = isNorm ? Math.round(y * refH) : Math.round(y);
  let pw = isNorm ? Math.round(w * refW) : Math.round(w);
  let ph = isNorm ? Math.round(h * refH) : Math.round(h);
  px = Math.max(0, Math.min(refW - 2, px));
  py = Math.max(0, Math.min(refH - 2, py));
  pw = Math.max(2, Math.min(refW - px, pw));
  ph = Math.max(2, Math.min(refH - py, ph));
  return { x: px, y: py, w: pw, h: ph };
}

export function resolveCameraPip(episode, { srcW, srcH, outW, outH, layout }) {
  if (!episode?.cameraPip?.source) return null;
  const source = resolveRectPx(episode.cameraPip.source, srcW, srcH);
  if (!source) return null;
  const baseDest = layout?.cameraPip || DEFAULT_LANDSCAPE_LAYOUT.cameraPip;
  let dest = { ...baseDest };
  if (episode.cameraPip.dest) {
    const dRect = resolveRectPx(episode.cameraPip.dest, outW, outH);
    if (dRect) {
      dest = {
        ...baseDest,
        ...dRect,
        radius: episode.cameraPip.dest.radius ?? baseDest.radius,
        border: episode.cameraPip.dest.border ?? baseDest.border,
      };
    }
  }
  return { source, dest };
}

export function resolveFocusGeometry(scene, { srcW, srcH, outW, outH, layout, hasCameraPip = false }) {
  const focus = scene?.focus || null;
  let crop;
  let dest;
  const hasCrop = Boolean(focus?.crop);

  if (hasCrop) {
    crop = resolveRectPx(focus.crop, srcW, srcH) || { x: 0, y: 0, w: srcW, h: srcH };
    if (focus.dest) {
      dest = resolveRectPx(focus.dest, outW, outH);
    }
    if (!dest) {
      const useSafe = Boolean(hasCameraPip || scene?.slip);
      const box = (useSafe ? layout?.safeStageBox : layout?.fullStageBox) ||
        (useSafe ? DEFAULT_LANDSCAPE_LAYOUT.safeStageBox : DEFAULT_LANDSCAPE_LAYOUT.fullStageBox);
      const bx = Math.round(outW * box[0]);
      const by = Math.round(outH * box[1]);
      const bw = Math.round(outW * (box[2] - box[0]));
      const bh = Math.round(outH * (box[3] - box[1]));
      const scale = Math.min(bw / crop.w, bh / crop.h);
      const dw = Math.max(2, Math.round((crop.w * scale) / 2) * 2);
      const dh = Math.max(2, Math.round((crop.h * scale) / 2) * 2);
      const dx = useSafe ? bx : Math.round(bx + (bw - dw) / 2);
      const dy = Math.round(by + (bh - dh) / 2);
      dest = { x: dx, y: dy, w: dw, h: dh };
    }
  } else {
    crop = { x: 0, y: 0, w: srcW, h: srcH };
    const scale = Math.min(outW / srcW, outH / srcH);
    const dw = Math.max(2, Math.round((srcW * scale) / 2) * 2);
    const dh = Math.max(2, Math.round((srcH * scale) / 2) * 2);
    dest = { x: Math.round((outW - dw) / 2), y: Math.round((outH - dh) / 2), w: dw, h: dh };
  }

  const sx = dest.w / crop.w;
  const sy = dest.h / crop.h;

  const mapBox = spec => {
    if (!spec) return null;
    const rawRect = spec.rect || spec;
    const explicitSpace = spec.space;
    const useCanvas = explicitSpace === 'canvas' || (!explicitSpace && !hasCrop);
    if (useCanvas) {
      return resolveRectPx(rawRect, outW, outH);
    }
    const sr = resolveRectPx(rawRect, srcW, srcH);
    if (!sr) return null;
    const cx = Math.round(dest.x + (sr.x - crop.x) * sx);
    const cy = Math.round(dest.y + (sr.y - crop.y) * sy);
    const cw = Math.max(2, Math.round(sr.w * sx));
    const ch = Math.max(2, Math.round(sr.h * sy));
    return {
      x: Math.max(0, Math.min(outW - 2, cx)),
      y: Math.max(0, Math.min(outH - 2, cy)),
      w: Math.max(2, Math.min(outW - Math.max(0, cx), cw)),
      h: Math.max(2, Math.min(outH - Math.max(0, cy), ch)),
    };
  };

  let spotlight = null;
  if (scene?.spotlight) {
    const spRect = mapBox(scene.spotlight);
    if (spRect) {
      const pad = Number(scene.spotlight.pad || 0);
      spotlight = {
        x: Math.max(0, spRect.x - pad),
        y: Math.max(0, spRect.y - pad),
        w: Math.min(outW, spRect.w + pad * 2),
        h: Math.min(outH, spRect.h + pad * 2),
        radius: scene.spotlight.radius ?? 14,
        dimOpacity: scene.spotlight.dimOpacity ?? 0.13,
        theme: scene.spotlight.theme === 'dark' ? 'dark' : 'light',
        label: typeof scene.spotlight.label === 'string' ? scene.spotlight.label : '',
        at: typeof scene.spotlight.at === 'number' ? scene.spotlight.at : null,
      };
    }
  }

  const redactions = [];
  if (Array.isArray(scene?.redactions)) {
    for (const r of scene.redactions) {
      const rr = mapBox(r);
      if (rr) {
        const label = r.label || '';
        const style = r.style || (label ? 'pill' : 'soft-blur');
        redactions.push({
          ...rr,
          label,
          style,
          blur: r.blur ?? 18,
          feather: r.feather === undefined ? 10 : r.feather,
        });
      }
    }
  }

  return {
    hasCrop,
    crop,
    dest,
    bg: focus?.bg || '#F8F4E8',
    zoomInSec: focus?.zoomInSec ?? (hasCrop ? 0.32 : 0),
    spotlight,
    redactions,
  };
}

export function computeFocusGeometries(episode, { srcW, srcH, outW, outH, layout }) {
  const map = {};
  const hasCameraPip = Boolean(episode?.cameraPip?.source);
  for (let i = 0; i < (episode?.scenes || []).length; i++) {
    const sc = episode.scenes[i];
    const id = sc.id || `scene#${i + 1}`;
    if (sc.mode === 'screen-focus' || sc.focus || sc.spotlight || (Array.isArray(sc.redactions) && sc.redactions.length)) {
      map[id] = resolveFocusGeometry(sc, {
        srcW,
        srcH,
        outW,
        outH,
        layout,
        hasCameraPip: hasCameraPip && sc.keepPip !== false,
      });
    }
  }
  return map;
}

export function shouldProbePortraitFace(episode, themePack) {
  return Boolean((episode?.autoReframe ?? (themePack?.theme?.id === 'framed-ip')) || (episode?.scenes || []).some(sc => sc?.autoReframe === true));
}

export function resolveDefaultThemeId(episode, orientation = 'portrait') {
  return episode?.theme || 'framed-ip';
}

export function loadTheme(themeId = 'framed-ip') {
  const themeDir = join(SKILL_DIR, 'themes', themeId);
  const jsonPath = join(themeDir, 'theme.json');
  if (!existsSync(jsonPath)) throw new Error(`Theme not found: ${themeId} (${jsonPath})`);
  const theme = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const scenesJs = readFileSync(join(themeDir, 'scenes.js'), 'utf8');
  return {
    theme,
    themeDir,
    themeCss: readFileSync(join(themeDir, 'theme.css'), 'utf8'),
    scenesJs,
  };
}

function readEpisodeForComposition(path) {
  const episode = JSON.parse(readFileSync(path, 'utf8'));
  const errors = openingErrors(episode, dirname(path));
  if (errors.length) throw new Error(errors.join('\n'));
  return episode;
}

function lastSceneFrame(scene, fps) {
  return (Math.ceil(scene.to * fps - 1e-7) - 1) / fps;
}

export function validateEpisode(episode, videoInfo = null, epDir = null, { dryAudio = false } = {}) {
  const errors = [];
  const warnings = [];
  if (!episode || typeof episode !== 'object') {
    return { errors: ['Episode JSON must be an object'], warnings, stats: null };
  }

  const fps = episode.fps || videoInfo?.fps || 30;
  const orientation = resolveOrientation(episode);
  if (!orientation) {
    errors.push(`invalid orientation "${episode.orientation ?? episode.aspect}" (expected portrait|landscape|standard|9:16|16:9|4:3)`);
  }

  if (episode.cameraPip) {
    const src = episode.cameraPip.source;
    if (!Array.isArray(src) || src.length < 4 || !src.slice(0, 4).every(v => typeof v === 'number' && Number.isFinite(v)) || src[2] <= 0 || src[3] <= 0) {
      errors.push('cameraPip.source must be [x, y, w, h] with positive w and h');
    }
  }

  if (episode.videoEncode !== undefined) {
    errors.push(...validateVideoEncodeConfig(episode.videoEncode));
  }

  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  if (!scenes.length) errors.push('episode.scenes must be a non-empty array');
  else errors.push(...openingErrors(episode, epDir));

  let prevTo = -1;
  let speakerSec = 0;
  let chapterLeadSec = 0;
  let screenFocusSec = 0;
  let brollPipSec = 0;
  let brollFullSec = 0;

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    if (!sc || typeof sc !== 'object') {
      errors.push(`scenes[${i}] must be an object`);
      continue;
    }
    const tag = sc.id || `scene#${i + 1}`;
    if (!VALID_MODES.has(sc.mode)) {
      errors.push(`${tag}: invalid mode "${sc.mode}" (expected speaker|chapter-lead|broll-pip|broll-full|screen-focus)`);
    }
    if (typeof sc.from !== 'number' || typeof sc.to !== 'number' || sc.to <= sc.from) {
      errors.push(`${tag}: invalid time range [${sc.from}, ${sc.to}]`);
      continue;
    }
    if (sc.from < prevTo - 0.001) {
      errors.push(`${tag}: overlaps previous scene (from=${sc.from} < prevTo=${prevTo})`);
    }
    prevTo = sc.to;
    if (videoInfo && sc.to > videoInfo.duration + 0.5) {
      errors.push(`${tag}: ends past video duration (${sc.to} > ${videoInfo.duration.toFixed(2)})`);
    }
    if (sc.mode === 'broll-pip' && sc.pip !== 'left' && sc.pip !== 'right') {
      errors.push(`${tag}: broll-pip requires pip="left" or "right"`);
    }
    if ((sc.mode === 'broll-pip' || sc.mode === 'broll-full' || sc.mode === 'chapter-lead') && !sc.template) {
      errors.push(`${tag}: mode "${sc.mode}" requires a template`);
    }
    errors.push(...explainerInputErrors(sc, lastSceneFrame(sc, fps)).map(message => `${tag}: ${message}`));
    if (sc.focus?.crop) {
      const c = sc.focus.crop;
      if (!Array.isArray(c) || c.length < 4 || !c.slice(0, 4).every(v => typeof v === 'number' && Number.isFinite(v)) || c[2] <= 0 || c[3] <= 0) {
        errors.push(`${tag}: focus.crop must be [x, y, w, h] with positive w and h`);
      } else if (episode.cameraPip?.source && Array.isArray(episode.cameraPip.source) && episode.cameraPip.source.length >= 4) {
        const [px, py, pw, ph] = episode.cameraPip.source;
        const fullW = videoInfo?.width || 0;
        const isZoomed = fullW > 0 ? c[2] < fullW * 0.92 : true;
        const overlapX = Math.min(c[0] + c[2], px + pw) - Math.max(c[0], px);
        const overlapY = Math.min(c[1] + c[3], py + ph) - Math.max(c[1], py);
        if (isZoomed && overlapX > 4 && overlapY > 4) {
          warnings.push(`${tag}: zoomed focus.crop [${c.slice(0, 4).join(',')}] overlaps cameraPip.source [${px},${py},${pw},${ph}] by ${Math.round(overlapX)}x${Math.round(overlapY)}px (may leak raw camera corner).`);
        }
      }
    }

    if (sc.ratio !== undefined && sc.ratio !== 'balanced' && sc.ratio !== 'screen-heavy') {
      errors.push(`${tag}: invalid splitStage ratio "${sc.ratio}" (expected balanced|screen-heavy)`);
    }
    if (sc.clip !== undefined) {
      if (!sc.clip || typeof sc.clip !== 'object' || typeof sc.clip.src !== 'string' || !sc.clip.src.trim()) {
        errors.push(`${tag}: clip requires a non-empty src path`);
      } else {
        if (epDir) {
          const clipPath = resolveRel(epDir, sc.clip.src);
          if (!clipPath || !existsSync(clipPath)) {
            errors.push(`${tag}: clip.src not found (${sc.clip.src})`);
          }
        }
        if (sc.clip.from !== undefined && (typeof sc.clip.from !== 'number' || sc.clip.from < 0)) {
          errors.push(`${tag}: clip.from must be a non-negative number`);
        }
        if (sc.clip.to !== undefined && (typeof sc.clip.to !== 'number' || sc.clip.to <= (sc.clip.from || 0))) {
          errors.push(`${tag}: clip.to must be greater than clip.from`);
        }
        if (sc.clip.speed !== undefined && (typeof sc.clip.speed !== 'number' || sc.clip.speed <= 0)) {
          errors.push(`${tag}: clip.speed must be a positive number`);
        }
        for (const ck of ['crop', 'cropTo']) {
          if (sc.clip[ck] !== undefined) {
            const c = sc.clip[ck];
            if (!Array.isArray(c) || c.length < 4 || !c.slice(0, 4).every(v => typeof v === 'number' && Number.isFinite(v)) || c[2] <= 0 || c[3] <= 0) {
              errors.push(`${tag}: clip.${ck} must be [x, y, w, h] with positive w and h`);
            }
          }
        }
      }
    }
    if (sc.clipAnnotations !== undefined) {
      if (!Array.isArray(sc.clipAnnotations)) {
        errors.push(`${tag}: clipAnnotations must be an array`);
      } else {
        const VALID_ANN = new Set(['scanRow', 'spotlight', 'callout']);
        for (let ai = 0; ai < sc.clipAnnotations.length; ai++) {
          const ann = sc.clipAnnotations[ai];
          if (!ann || typeof ann !== 'object' || !VALID_ANN.has(ann.type)) {
            errors.push(`${tag}: clipAnnotations[${ai}] invalid type "${ann?.type}" (expected scanRow|spotlight|callout)`);
          }
        }
      }
    }

    const dur = sc.to - sc.from;
    if (sc.mode === 'speaker') speakerSec += dur;
    else if (sc.mode === 'chapter-lead') chapterLeadSec += dur;
    else if (sc.mode === 'screen-focus') screenFocusSec += dur;
    else if (sc.mode === 'broll-pip') brollPipSec += dur;
    else if (sc.mode === 'broll-full') brollFullSec += dur;
  }

  const totalSec = videoInfo?.duration || prevTo || 1;
  const brollSec = brollPipSec + brollFullSec;
  const brollRatio = brollSec / totalSec;

  let themeJson = {};
  try {
    themeJson = loadTheme(resolveDefaultThemeId(episode, orientation || 'portrait')).theme;
  } catch {}
  if (episode.topWave != null) {
    if (themeJson.id !== 'framed-ip' || orientation !== 'portrait' || episode.frameChrome === false)
      errors.push('topWave requires portrait framed-ip with the frame visible');
    errors.push(...checkTopWave(episode.topWave, episode.duration || totalSec));
    if (scenes.some(s => s?.template === 'splitStage'))
      errors.push('topWave and splitStage need different window layouts');
  }
  const mascotSetting = episode.mascot !== undefined ? episode.mascot : episode.sticker;
  if (themeJson.id === 'framed-ip' && (mascotSetting === undefined || episode.avatar === undefined)) {
    warnings.push('framed-ip is using the built-in 0xFANGO demo mascot/avatar (demo use only); before publishing, set custom "mascot"/"avatar" (or legacy "sticker") in .fango-cut.json or episode.json, or set them to false.');
  }
  try {
    const cues = episode.subtitleCues || (epDir && episode.subtitles ? loadOrBuildSubtitles(episode, epDir) : []);
    activeCutRanges(scenes.filter(Boolean), cues, episode.duration || videoInfo?.duration || totalSec, fps);
  } catch (error) { errors.push(error.message); }
  const audioVal = validateEpisodeAudio(episode, {
    themeJson,
    orientation: orientation || 'portrait',
    epDir: epDir || process.cwd(),
    duration: totalSec,
    dryAudio,
  });
  errors.push(...audioVal.errors);
  warnings.push(...audioVal.warnings);

  return {
    errors,
    warnings,
    stats: {
      orientation: orientation || 'portrait',
      totalSec: Number(totalSec.toFixed(2)),
      speakerSec: Number(speakerSec.toFixed(2)),
      chapterLeadSec: Number(chapterLeadSec.toFixed(2)),
      screenFocusSec: Number(screenFocusSec.toFixed(2)),
      brollPipSec: Number(brollPipSec.toFixed(2)),
      brollFullSec: Number(brollFullSec.toFixed(2)),
      brollRatio: Number(brollRatio.toFixed(3)),
      audio: audioVal.plan ? {
        enabled: audioVal.plan.enabled,
        bgmId: audioVal.plan.bgmId || null,
        useBedStem: audioVal.plan.useBedStem ?? null,
        sfxPack: audioVal.plan.sfxPack || null,
        sfxDensity: audioVal.plan.sfxDensity || null,
        sfxCount: audioVal.plan.sfxCount ?? 0,
        muteRanges: audioVal.plan.muteRanges || [],
        targetLufs: audioVal.plan.targetLufs ?? null,
      } : null,
    },
  };
}

export function scenePeakTime(scene, fps = 30) {
  if (typeof scene.sheetAt === 'number') return scene.sheetAt;
  if (scene.template === 'metricCompare' || scene.template === 'partsDiagram') {
    const lastCue = Array.isArray(scene.items) ? scene.items.at(-1)?.at : undefined;
    if (Number.isFinite(lastCue)) {
      const settled = Math.ceil((lastCue + 0.25) * fps) / fps;
      return Math.min(lastSceneFrame(scene, fps), settled);
    }
  }
  if (scene.showFrom !== undefined && scene.showTo !== undefined) {
    return Number((scene.showFrom + (scene.showTo - scene.showFrom) * 0.65).toFixed(2));
  }
  const cueTimes = Object.values(scene.cues || {})
    .flatMap(v => (Array.isArray(v) ? v : [v]))
    .filter(v => typeof v === 'number');
  if (Array.isArray(scene.keywords)) {
    for (const kw of scene.keywords) {
      if (kw && typeof kw.litAt === 'number') cueTimes.push(kw.litAt);
      else if (kw && typeof kw.at === 'number') cueTimes.push(kw.at);
    }
  }
  if (Array.isArray(scene.highlights)) {
    for (const hl of scene.highlights) {
      if (hl && typeof hl.at === 'number') cueTimes.push(hl.at);
    }
  }
  if (Array.isArray(scene.artifact?.sections)) {
    for (const sec of scene.artifact.sections) {
      if (sec && typeof sec.focusAt === 'number') cueTimes.push(sec.focusAt);
    }
  }
  if (Array.isArray(scene.messages)) {
    for (const msg of scene.messages) {
      if (msg && typeof msg.at === 'number') cueTimes.push(msg.at);
    }
  }
  if (typeof scene.preview?.switchAt === 'number') cueTimes.push(scene.preview.switchAt);
  if (typeof scene.replyAt === 'number') cueTimes.push(scene.replyAt);
  const dur = Math.max(0, scene.to - scene.from);
  if (dur <= 0.1) return Number(((scene.from + scene.to) / 2).toFixed(2));
  if (cueTimes.length) {
    const latest = Math.max(...cueTimes);
    const pad = scene.template === 'depthKeywords' ? 0.35 : 0.7;
    const minT = scene.from + Math.min(0.4, dur * 0.25);
    const maxT = scene.to - Math.min(0.35, dur * 0.25);
    return Number(Math.min(maxT, Math.max(minT, latest + pad)).toFixed(2));
  }
  return Number((scene.from + dur * 0.68).toFixed(2));
}

async function loadChromium() {
  const candidates = ['playwright-chromium', 'playwright-core', 'playwright'];
  const searchRoots = [process.cwd(), REPO_ROOT, SCRIPT_DIR];
  try {
    const commonGit = execFileSync('git', ['-C', REPO_ROOT, 'rev-parse', '--git-common-dir'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    if (commonGit) searchRoots.push(resolve(REPO_ROOT, commonGit, '..'));
  } catch {}
  for (const name of candidates) {
    try { return (await import(name)).chromium; } catch {}
    for (const root of searchRoots) {
      try { return createRequire(join(root, 'package.json'))(name).chromium; } catch {}
    }
  }
  throw new Error('Playwright not found: install playwright-chromium, playwright-core, or playwright');
}

function mimeForImage(p) {
  const low = String(p).toLowerCase();
  if (low.endsWith('.png')) return 'image/png';
  if (low.endsWith('.jpg') || low.endsWith('.jpeg')) return 'image/jpeg';
  if (low.endsWith('.webp')) return 'image/webp';
  if (low.endsWith('.svg')) return 'image/svg+xml';
  return 'image/png';
}

export function resolveSceneAssets(episode, epDir, projectDir) {
  const missing = [];
  const resolveImg = (val, tag) => {
    if (!val || typeof val !== 'string') return val;
    if (/^(data:|https?:)/.test(val)) return val;
    const abs = val.startsWith('file:') ? fileURLToPath(val) : resolveRel(epDir, val);
    if (!abs || !existsSync(abs)) {
      missing.push(`${tag}: image not found "${val}"`);
      return val;
    }
    return projectDir ? copyAsset(projectDir, abs) : toDataUri(abs, mimeForImage(abs));
  };
  const scenes = (episode.scenes || []).map((sc, idx) => {
    const tag = sc.id || `scene#${idx + 1}`;
    return mapSceneImages(sc, value => resolveImg(value, tag));
  });
  return { episode: { ...episode, scenes }, missing };
}

// Studio, layout checks, review frames and the exported overlay share this stage.
function readEpisodeStage(episodePath, destination) {
  const absEp = resolve(episodePath);
  const epDir = dirname(absEp);
  const projectDir = destination ? resolve(destination) : join(epDir, '.cache-render', 'hyperframes');
  // Studio also opens historical storyboards that need an editorial correction.
  // The review and final export paths enforce the current opening rules.
  const episode = applyImageEdits(JSON.parse(readFileSync(absEp, 'utf8')));
  if (!Array.isArray(episode.scenes) || !episode.scenes.length) throw new Error('episode.scenes must be a non-empty array');
  const orientation = resolveOrientation(episode) || 'portrait';
  const themePack = loadTheme(resolveDefaultThemeId(episode, orientation));
  const { canvas, layout } = resolveThemeLayout(themePack.theme, orientation, episode);
  const subtitlePreset = loadPreset(episode.subtitlePreset || (layout.topWave && 's4-top-wave') || themePack.theme.subtitlePreset || 'f1-cream-round');
  const videoPath = resolveRel(epDir, episode.video);
  const vid = videoPath && existsSync(videoPath) ? probeVideo(videoPath) : null;
  const fps = episode.fps || vid?.fps || canvas.fps;
  const duration = episode.duration || vid?.duration || Math.max(...episode.scenes.map(sc => sc.to));
  mkdirSync(projectDir, { recursive: true });
  const { episode: ep, missing } = resolveSceneAssets(episode, epDir, projectDir);
  if (missing.length) throw new Error(missing.join('; '));
  const themeAssets = {};
  const mascotVal = episode.mascot !== undefined ? episode.mascot : episode.sticker;
  if (mascotVal !== false) {
    const customMascot = typeof mascotVal === 'string' ? resolveRel(epDir, expandHome(mascotVal)) : null;
    const sp = customMascot || (themePack.theme?.assets?.sticker ? join(themePack.themeDir, themePack.theme.assets.sticker) : null);
    if (sp && existsSync(sp)) themeAssets.stickerUrl = copyAsset(projectDir, sp);
  }
  if (episode.avatar !== false) {
    const customAvatar = typeof episode.avatar === 'string' ? resolveRel(epDir, expandHome(episode.avatar)) : null;
    const ap = customAvatar || (themePack.theme?.assets?.avatar ? join(themePack.themeDir, themePack.theme.assets.avatar) : null);
    if (ap && existsSync(ap)) themeAssets.avatarUrl = copyAsset(projectDir, ap);
  }
  const focusGeometries = computeFocusGeometries(ep, {
    srcW: vid?.w || episode.sourceWidth || canvas.width,
    srcH: vid?.h || episode.sourceHeight || canvas.height,
    outW: canvas.width, outH: canvas.height, layout,
  });
  return { projectDir, episode: ep, themePack, themeAssets, canvas, layout, subtitlePreset, orientation, focusGeometries, vid, fps, duration };
}

async function writeEpisodeStage(project, previewSamples = []) {
  const { projectDir, episode, themePack, canvas, layout, subtitlePreset, orientation, focusGeometries, fps, duration } = project;
  const settings = {
    themeJson: themePack.theme,
    scenesJs: themePack.scenesJs,
    openingScenesJs: readFileSync(join(SKILL_DIR, 'templates/opening-card.js'), 'utf8'),
    episode: {
      title: episode.title || '',
      coverTitle: episode.coverTitle || '',
      palette: episode.palette || '',
      handle: episode.handle || '',
      cta: episode.cta || '',
      frameChrome: episode.frameChrome,
      scenes: episode.scenes,
      cameraPip: episode.cameraPip,
      themeAssets: project.themeAssets || {},
    },
    subtitlePreset, orientation, canvas, layout, focusGeometries, duration,
  };
  // The theme modules can contain template literals with closing HTML tags.
  const json = value => JSON.stringify(value).replaceAll('<', '\\u003c');
  const init = `<script>
    window.stageReady = window.initStage(${json(settings)});
    const samples = ${json(previewSamples)};
    window.seekStage = async time => {
      const sample = samples.find(s => Math.abs(s.t - time) < 0.001);
      window.seek(time, sample?.preview);
      await Promise.all(Array.from(document.images)
        .filter(img => img.getAttribute('src') && img.getClientRects().length)
        .map(img => img.decode()));
    };
  </script>`;
  const floatCss = readFileSync(join(SKILL_DIR, 'templates/float-visual.css'), 'utf8');
  const html = readFileSync(STAGE_HTML, 'utf8')
    .replace('/* FANGO_FONTS */', () => collectFontsCss(projectDir))
    .replace('/* FANGO_THEME */', () => themePack.themeCss)
    .replace('<link rel="stylesheet" href="./float-visual.css" />', () => `<style>${floatCss}</style>`)
    .replace('</body>', () => init + '</body>');
  await writeProject({
    projectDir, html, width: canvas.width, height: canvas.height, fps, duration,
    ready: 'window.stageReady', seek: 'window.seekStage(time)',
  });
}

export async function buildEpisodeProject(episodePath, destination) {
  const project = readEpisodeStage(episodePath, destination);
  await writeEpisodeStage(project);
  return project;
}

async function openAuditStage(browser, { projectDir, canvas }) {
  const page = await browser.newPage({ viewport: { width: canvas.width, height: canvas.height }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(join(projectDir, 'index.html')).href, { waitUntil: 'load' });
  const { templates } = await page.evaluate(() => window.stageReady);
  return { page, templates };
}

export function loadOrBuildSubtitles(episode, epDir, { orientation = 'portrait', subtitlePreset = null } = {}) {
  if (Array.isArray(episode.subtitleCues)) return episode.subtitleCues;
  if (episode.subtitles) {
    const subPath = resolveRel(epDir, episode.subtitles);
    if (existsSync(subPath)) {
      const data = JSON.parse(readFileSync(subPath, 'utf8'));
      return Array.isArray(data) ? data : data.cues;
    }
  }
  if (episode.transcript) {
    const trPath = resolveRel(epDir, episode.transcript);
    if (existsSync(trPath)) {
      const tr = JSON.parse(readFileSync(trPath, 'utf8'));
      const fixes = episode.fixes
        ? JSON.parse(readFileSync(resolveRel(epDir, episode.fixes), 'utf8'))
        : [];
      const words = normalizeWords(tr.words, fixes);
      const horiz = isHorizontalOrientation(orientation);
      const refCanvas = orientation === 'standard'
        ? { width: 1440, height: 1080 }
        : (orientation === 'landscape' ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 });
      const effPreset = resolveSubtitlePreset(subtitlePreset, refCanvas);
      const defaultChars = effPreset?.maxCharsPerLine || (orientation === 'standard' ? 18 : (horiz ? 22 : 12));
      return segmentWords(words, { maxChars: episode.subtitleMaxChars || defaultChars });
    }
  }
  return [];
}

function toDataUri(filePath, mime) {
  return `data:${mime};base64,${readFileSync(filePath).toString('base64')}`;
}

function ffHexColor(hex, fallback = '0xFFFFFF') {
  const m = String(hex || '').trim().match(/^#?([0-9a-fA-F]{6})$/);
  return m ? `0x${m[1]}` : fallback;
}

function extractFrameJpg(videoPath, sec, outJpg, { width = 1080, height = 1920 } = {}) {
  mkdirSync(dirname(outJpg), { recursive: true });
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-ss', String(Math.max(0, sec)),
    '-i', videoPath,
    '-frames:v', '1',
    '-vf', `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`,
    '-q:v', '2',
    outJpg,
  ]);
  return outJpg;
}

function extractLandscapeFrameJpg(videoPath, sec, outJpg, { outW, outH, geo }) {
  mkdirSync(dirname(outJpg), { recursive: true });
  const bg = ffHexColor(geo?.bg || '#FFFFFF');
  const { crop, dest, redactions = [] } = geo;
  const parts = [
    `[0:v]crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},scale=${dest.w}:${dest.h}:flags=lanczos,pad=${outW}:${outH}:${dest.x}:${dest.y}:color=${bg},setsar=1[f0]`,
  ];
  const redRes = buildRedactionFilterParts('f0', redactions, 'f', { frameW: outW, frameH: outH });
  parts.push(...redRes.parts);
  const cur = redRes.outLabel;
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-ss', String(Math.max(0, sec)),
    '-i', videoPath,
    '-frames:v', '1',
    '-filter_complex', parts.join(';'),
    '-map', `[${cur}]`,
    '-q:v', '2',
    outJpg,
  ]);
  return outJpg;
}

function extractCameraPipFrameJpg(videoPath, sec, outJpg, camPip) {
  mkdirSync(dirname(outJpg), { recursive: true });
  const { source, dest } = camPip;
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-ss', String(Math.max(0, sec)),
    '-i', videoPath,
    '-frames:v', '1',
    '-vf', `crop=${source.w}:${source.h}:${source.x}:${source.y},scale=${dest.w}:${dest.h}:flags=lanczos`,
    '-q:v', '2',
    outJpg,
  ]);
  return outJpg;
}

async function stillFromHtml(projectDir, { width, height, html }, output) {
  await writeProject({
    projectDir, html, width, height, duration: 1, fps: 1, seek: 'void time',
    ready: 'Promise.all(Array.from(document.images, img => img.decode()))',
  });
  const [png] = await snapshotProject(projectDir, [0], join(projectDir, 'stills'));
  if (output.endsWith('.png')) copyFileSync(png, output);
  else execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', png, '-frames:v', '1', '-q:v', '2', output]);
}

async function ensureCameraPipAssets(workDir, dest, palette = {}) {
  const pad = 44;
  const radius = dest.radius ?? 12;
  const border = dest.border ?? 3;
  const maskPng = join(workDir, 'campip_mask.png');
  const backPng = join(workDir, 'campip_back.png');
  const backW = dest.w + pad * 2;
  const backH = dest.h + pad * 2;
  const html = (background, style) => `<!doctype html><html><body style="margin:0">
    <div id="stage" style="position:relative;width:100vw;height:100vh;overflow:hidden;background:${background}">
      <div style="${style}"></div>
    </div></body></html>`;
  await stillFromHtml(join(workDir, 'camera-mask'), {
    width: dest.w, height: dest.h,
    html: html('black', `width:100%;height:100%;border-radius:${radius}px;background:white`),
  }, maskPng);
  await stillFromHtml(join(workDir, 'camera-frame'), {
    width: backW, height: backH,
    html: html('transparent', `position:absolute;left:${pad-border}px;top:${pad-border}px;
      width:${dest.w+2*border}px;height:${dest.h+2*border}px;border-radius:${radius+border}px;
      background:${palette.ink || '#18202C'};box-shadow:0 12px 28px rgba(19,41,73,0.26),0 0 0 1px rgba(24,32,44,0.20)`),
  }, backPng);
  return { maskPng, backPng, pad };
}

function buildLandscapeTimeline(scenes, totalDur) {
  const sorted = [...(scenes || [])].sort((a, b) => a.from - b.from);
  const segs = [];
  let cursor = 0;
  for (const sc of sorted) {
    const sFrom = Math.max(0, Math.min(totalDur, sc.from));
    const sTo = Math.max(sFrom, Math.min(totalDur, sc.to));
    if (sFrom > cursor + 0.005) {
      segs.push({ from: cursor, to: sFrom, scene: null });
    }
    if (sTo > sFrom + 0.005) {
      segs.push({ from: sFrom, to: sTo, scene: sc });
      cursor = sTo;
    }
  }
  if (totalDur > cursor + 0.005) {
    segs.push({ from: cursor, to: totalDur, scene: null });
  }
  return segs;
}

export function formatFrameTime(frameIndex, fps) {
  return (Math.floor((frameIndex / fps) * 10000) / 10000).toFixed(4);
}

export function quantizeSegmentFrames(segs, fps) {
  const out = [];
  let prevEnd = 0;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const startFrame = i === 0 ? Math.max(0, Math.round(seg.from * fps)) : prevEnd;
    const rawEnd = Math.round(seg.to * fps);
    const endFrame = Math.max(startFrame + 1, rawEnd);
    prevEnd = endFrame;
    const frameCount = endFrame - startFrame;
    out.push({
      ...seg,
      startFrame,
      endFrame,
      frameCount,
      qFrom: startFrame / fps,
      qTo: endFrame / fps,
      qFromStr: formatFrameTime(startFrame, fps),
      qToStr: formatFrameTime(endFrame, fps),
      qDur: frameCount / fps,
    });
  }
  return out;
}

export function buildHorizontalFocusFilterParts({
  inLabel,
  outLabel,
  segDur,
  fps,
  srcW,
  srcH,
  outW,
  outH,
  geo,
  defaultBg,
  idPrefix,
  outputFormat = 'rgba',
}) {
  const { crop, dest, zoomInSec = 0 } = geo;
  const bg = ffHexColor(geo.bg || '#FFFFFF', defaultBg);
  const parts = [];
  const rawZDur = Math.min(Math.max(0, Number(zoomInSec || 0)), Math.max(0, segDur * 0.45));
  const zFrames = rawZDur > 0.04 ? Math.max(1, Math.round(rawZDur * fps)) : 0;
  const totalFrames = Math.max(1, Math.round(segDur * fps));
  if (zFrames > 0 && zFrames < totalFrames) {
    const zDur = zFrames / fps;
    const zSecStr = formatFrameTime(zFrames, fps);
    const sEnd = dest.w / crop.w;
    const sMin = Math.max(dest.w / srcW, dest.h / srcH);
    const sStart = Math.max(sMin, sEnd * 0.86);
    const sDelta = Math.max(0, sEnd - sStart);
    const maxW = Math.max(dest.w, Math.ceil((srcW * sEnd) / 2) * 2 + 4);
    const maxH = Math.max(dest.h, Math.ceil((srcH * sEnd) / 2) * 2 + 4);
    const cxCenter = crop.x + crop.w / 2;
    const cyCenter = crop.y + crop.h / 2;
    const pExpr = `(1-pow(1-min(1,t/${zDur.toFixed(4)}),3))`;
    const sExpr = `(${sStart.toFixed(6)}+${sDelta.toFixed(6)}*${pExpr})`;
    const wExpr = `min(${maxW},max(${dest.w},trunc((${srcW}*${sExpr})/2)*2))`;
    const hExpr = `min(${maxH},max(${dest.h},trunc((${srcH}*${sExpr})/2)*2))`;
    const xExpr = `max(0,min(${maxW - dest.w},trunc(${cxCenter.toFixed(2)}*${sExpr}-${(dest.w / 2).toFixed(2)})))`;
    const yExpr = `max(0,min(${maxH - dest.h},trunc(${cyCenter.toFixed(2)}*${sExpr}-${(dest.h / 2).toFixed(2)})))`;
    const fmtClause = outputFormat ? `,format=${outputFormat}` : '';
    parts.push(
      `[${inLabel}]split[${idPrefix}a][${idPrefix}b]`,
      `[${idPrefix}a]trim=start=0.0000:end=${zSecStr},setpts=PTS-STARTPTS,` +
      `scale=w='${wExpr}':h='${hExpr}':eval=frame:flags=bilinear,` +
      `pad=${maxW}:${maxH}:0:0:color=${bg},` +
      `crop=${dest.w}:${dest.h}:x='${xExpr}':y='${yExpr}',` +
      `pad=${outW}:${outH}:${dest.x}:${dest.y}:color=${bg},setsar=1${fmtClause}[${idPrefix}1]`,
      `[${idPrefix}b]trim=start=${zSecStr},setpts=PTS-STARTPTS,` +
      `crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},scale=${dest.w}:${dest.h}:flags=lanczos,` +
      `pad=${outW}:${outH}:${dest.x}:${dest.y}:color=${bg},setsar=1${fmtClause}[${idPrefix}2]`,
      `[${idPrefix}1][${idPrefix}2]concat=n=2:v=1:a=0[${outLabel}]`
    );
  } else {
    const fmtClause = outputFormat ? `,format=${outputFormat}` : '';
    parts.push(
      `[${inLabel}]crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},scale=${dest.w}:${dest.h}:flags=lanczos,pad=${outW}:${outH}:${dest.x}:${dest.y}:color=${bg},setsar=1${fmtClause}[${outLabel}]`
    );
  }
  return parts;
}

export function buildHorizontalDepthCacheKey({ videoSig, startFrame, endFrame, outW, outH, geo, defaultBg, cutoutQuality }) {
  const geoSig = createHash('sha256')
    .update(JSON.stringify(geo ? {
      hasCrop: Boolean(geo.hasCrop),
      crop: geo.crop || null,
      dest: geo.dest || null,
      bg: geo.bg || defaultBg,
      zoomInSec: Number(geo.zoomInSec || 0),
    } : { defaultBg }))
    .digest('hex')
    .slice(0, 10);
  return `hdepth_${videoSig}_${startFrame}_${endFrame}_${outW}x${outH}_${geoSig}_${cutoutQuality}`.replace(/[^a-zA-Z0-9_.-]/g, '_');
}

export function buildRedactionFilterParts(inLabel, redactions, idPrefix, { frameW = 1920, frameH = 1080 } = {}) {
  if (!Array.isArray(redactions) || !redactions.length) {
    return { parts: [], outLabel: inLabel };
  }
  const parts = [];
  let cur = inLabel;
  for (let i = 0; i < redactions.length; i++) {
    const r = redactions[i];
    const rx = Math.max(0, Math.min(frameW - 2, Math.round(r.x)));
    const ry = Math.max(0, Math.min(frameH - 2, Math.round(r.y)));
    const rw = Math.max(2, Math.min(frameW - rx, Math.round(r.w)));
    const rh = Math.max(2, Math.min(frameH - ry, Math.round(r.h)));
    const blur = Math.max(4, Math.min(32, Number(r.blur ?? 18)));
    const rawFeather = r.feather === undefined ? 10 : Number(r.feather);
    const maxFeather = Math.max(0, Math.floor(Math.min(rw, rh) / 2));
    const feather = Math.max(0, Math.min(28, maxFeather, Math.round(Number.isFinite(rawFeather) ? rawFeather : 10)));
    const next = `${idPrefix}_r${i}`;

    if (feather >= 2) {
      // Expand patch by 2*feather so 2-pass boxblur(radius=floor(feather/2)) keeps the entire
      // requested [rx,ry,rw,rh] core at 100% opaque blur (zero sharp bleed) while fading to 0 outside.
      const margin = feather * 2;
      const px = Math.max(0, rx - margin);
      const py = Math.max(0, ry - margin);
      const pw = Math.min(frameW - px, rw + (rx - px) + margin);
      const ph = Math.min(frameH - py, rh + (ry - py) + margin);
      const padLeft = rx - px;
      const padTop = ry - py;
      const padRight = (px + pw) - (rx + rw);
      const padBottom = (py + ph) - (ry + rh);
      // Expand white core by feather on each side where patch extends beyond frame, or all the way to frame edge if clipped
      const ix = padLeft >= margin ? padLeft - feather : 0;
      const iy = padTop >= margin ? padTop - feather : 0;
      const rightX = padRight >= margin ? (rx + rw - px) + feather : pw;
      const bottomY = padBottom >= margin ? (ry + rh - py) + feather : ph;
      const iw = Math.max(2, rightX - ix);
      const ih = Math.max(2, bottomY - iy);
      const maskBlur = Math.max(1, Math.min(Math.floor(feather / 2), Math.floor(Math.min(pw, ph) / 4)));
      parts.push(
        `[${cur}]split=3[${idPrefix}_rb${i}][${idPrefix}_rc${i}][${idPrefix}_rm${i}];` +
        `[${idPrefix}_rc${i}]crop=${pw}:${ph}:${px}:${py},gblur=sigma=${blur}:steps=2,format=rgba[${idPrefix}_rbl${i}];` +
        `[${idPrefix}_rm${i}]crop=${pw}:${ph}:${px}:${py},format=gray,` +
        `drawbox=x=0:y=0:w=iw:h=ih:color=black@1:t=fill,` +
        `drawbox=x=${ix}:y=${iy}:w=${iw}:h=${ih}:color=white@1:t=fill,` +
        `lut=y='clip((val-16)*255/219\,0\,255)',` +
        `boxblur=${maskBlur}:2[${idPrefix}_rmk${i}];` +
        `[${idPrefix}_rbl${i}][${idPrefix}_rmk${i}]alphamerge[${idPrefix}_rp${i}];` +
        `[${idPrefix}_rb${i}][${idPrefix}_rp${i}]overlay=${px}:${py}:format=auto[${next}]`
      );
    } else {
      parts.push(
        `[${cur}]split[${idPrefix}_rb${i}][${idPrefix}_rc${i}];` +
        `[${idPrefix}_rc${i}]crop=${rw}:${rh}:${rx}:${ry},gblur=sigma=${blur}[${idPrefix}_rbl${i}];` +
        `[${idPrefix}_rb${i}][${idPrefix}_rbl${i}]overlay=${rx}:${ry}:format=auto[${next}]`
      );
    }
    cur = next;
  }
  return { parts, outLabel: cur };
}

export function buildDepthRedactionFilterParts(inLabel, redactions, idPrefix) {
  if (!Array.isArray(redactions) || !redactions.length) {
    return { parts: [], outLabel: inLabel };
  }
  const parts = [];
  let cur = `${idPrefix}_rgba`;
  parts.push(`[${inLabel}]format=rgba[${cur}]`);
  for (let rIdx = 0; rIdx < redactions.length; rIdx++) {
    const r = redactions[rIdx];
    const blur = Math.max(4, Math.min(24, Number(r.blur || 14)));
    const next = `${idPrefix}_r${rIdx}`;
    // planes=7 blurs RGB planes only so Vision alpha cutout silhouette stays crisp
    parts.push(
      `[${cur}]split[${idPrefix}_rb${rIdx}][${idPrefix}_rc${rIdx}];` +
      `[${idPrefix}_rc${rIdx}]crop=${r.w}:${r.h}:${r.x}:${r.y},gblur=sigma=${blur}:planes=7[${idPrefix}_rbl${rIdx}];` +
      `[${idPrefix}_rb${rIdx}][${idPrefix}_rbl${rIdx}]overlay=${r.x}:${r.y}:format=auto[${next}]`
    );
    cur = next;
  }
  return { parts, outLabel: cur };
}

export function buildLandscapeFilterParts({
  episode,
  dur,
  fps,
  srcW,
  srcH,
  outW,
  outH,
  layout,
  palette,
  focusGeometries,
  camPip,
}) {
  const segs = quantizeSegmentFrames(buildLandscapeTimeline(episode.scenes, dur), fps);
  const defaultBg = ffHexColor(episode.matteColor || '#FFFFFF');
  const paperBg = ffHexColor(palette?.paper || '#EFEAE0', '0xEFEAE0');
  const parts = [];
  const segLabels = [];

  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const sc = seg.scene;
    const lbl = `seg${i}`;

    if (sc && sc.mode === 'broll-full') {
      parts.push(`color=c=${paperBg}:s=${outW}x${outH}:r=${fps}:d=${(seg.qDur + 1 / fps).toFixed(4)},trim=end_frame=${seg.frameCount},setpts=PTS-STARTPTS,format=rgba[${lbl}]`);
      segLabels.push(`[${lbl}]`);
      continue;
    }

    const scId = sc ? (sc.id || `scene#${episode.scenes.indexOf(sc) + 1}`) : null;
    const geo = scId ? focusGeometries[scId] : null;

    if (sc && geo && geo.hasCrop) {
      const { redactions = [] } = geo;
      const rawLbl = `sraw${i}`;
      parts.push(`[0:v]fps=${fps},trim=start=${seg.qFromStr}:end=${seg.qToStr},setpts=PTS-STARTPTS[${rawLbl}]`);

      let cur = `sfoc${i}`;
      parts.push(...buildHorizontalFocusFilterParts({
        inLabel: rawLbl,
        outLabel: cur,
        segDur: seg.qDur,
        fps,
        srcW,
        srcH,
        outW,
        outH,
        geo,
        defaultBg,
        idPrefix: `sz${i}_`,
      }));

      const redRes = buildRedactionFilterParts(cur, redactions, `sr${i}`, { frameW: outW, frameH: outH });
      parts.push(...redRes.parts);
      cur = redRes.outLabel;

      if (cur !== lbl) {
        parts.push(`[${cur}]copy[${lbl}]`);
      }
      segLabels.push(`[${lbl}]`);
      continue;
    }

    // Standard full-screen aspect-preserving fit (never crops 16:10 / 3024x1964 edges)
    const fullRedactions = geo?.redactions || [];
    const baseFullLbl = fullRedactions.length ? `sfull${i}` : lbl;
    parts.push(
      `[0:v]fps=${fps},trim=start=${seg.qFromStr}:end=${seg.qToStr},setpts=PTS-STARTPTS,` +
      `scale=${outW}:${outH}:force_original_aspect_ratio=decrease:flags=lanczos,` +
      `pad=${outW}:${outH}:(ow-iw)/2:(oh-ih)/2:color=${defaultBg},setsar=1,format=rgba[${baseFullLbl}]`
    );
    if (fullRedactions.length) {
      const redRes = buildRedactionFilterParts(baseFullLbl, fullRedactions, `sfr${i}`, { frameW: outW, frameH: outH });
      parts.push(...redRes.parts);
      parts.push(`[${redRes.outLabel}]copy[${lbl}]`);
    }
    segLabels.push(`[${lbl}]`);
  }

  if (segLabels.length === 1) {
    parts.push(`${segLabels[0]}copy[v0]`);
  } else {
    parts.push(`${segLabels.join('')}concat=n=${segLabels.length}:v=1:a=0[v0]`);
  }

  let pipEnable = null;
  if (camPip) {
    const keepWindows = segs
      .filter(s => !s.scene || s.scene.keepPip !== false)
      // End before the first full-screen frame, including at fractional frame rates.
      .map(s => `between(t,${(s.startFrame - 0.5) / fps},${(s.endFrame - 0.5) / fps})`);
    if (keepWindows.length === segs.length) {
      pipEnable = '1';
    } else if (keepWindows.length > 0) {
      pipEnable = keepWindows.join('+');
    }
  }

  return { baseParts: parts, pipEnable };
}


function clampEven(v, lo, hi) {
  const evenHi = Math.max(2, Math.floor(hi / 2) * 2);
  const evenLo = Math.min(evenHi, Math.max(2, Math.ceil(lo / 2) * 2));
  const evenV = Math.round(v / 2) * 2;
  return Math.max(evenLo, Math.min(evenHi, evenV));
}

function clampInt(v, lo, hi) {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

export function computePortraitReframe({
  srcW,
  srcH,
  targetW,
  targetH,
  faceBox = null,
  explicitCrop = null,
  autoReframe = true,
  mode = 'framed',
  framing = 'medium',
}) {
  // A manual crop bounds the usable source pixels. Fit a proportional window
  // inside it, including when deleting an overlay changes the destination layout.
  const manual = resolveRectPx(explicitCrop, srcW, srcH);
  const bounds = manual || { x: 0, y: 0, w: srcW, h: srcH };
  const targetAspect = targetW / Math.max(1, targetH);
  let baseW, baseH;
  if (bounds.w / bounds.h > targetAspect) {
    baseH = clampEven(bounds.h, 2, bounds.h);
    baseW = clampEven(baseH * targetAspect, 2, bounds.w);
  } else {
    baseW = clampEven(bounds.w, 2, bounds.w);
    baseH = clampEven(baseW / targetAspect, 2, bounds.h);
  }

  if (manual || !autoReframe || !faceBox || !faceBox.w || !faceBox.h) {
    const yBias = mode === 'splitStage' ? 0.34 : 0.5;
    return {
      x: bounds.x + clampInt((bounds.w - baseW) / 2, 0, bounds.w - baseW),
      y: bounds.y + clampInt((bounds.h - baseH) * yBias, 0, bounds.h - baseH),
      w: baseW,
      h: baseH,
    };
  }

  const faceCenterX = (faceBox.x + faceBox.w * 0.5) * srcW;

  if (mode === 'circleAvatar') {
    const headCenterY = (faceBox.y + faceBox.h * 0.54) * srcH;
    const minSide = Math.min(srcW, srcH);
    const desired = faceBox.h * srcH * 1.98;
    const side = clampEven(desired, minSide * 0.40, minSide);
    return {
      x: clampInt(faceCenterX - side / 2, 0, srcW - side),
      y: clampInt(headCenterY - side * 0.46, 0, srcH - side),
      w: side,
      h: side,
    };
  }

  const isWide = framing === 'wide' || framing === 'desk';
  const isTight = framing === 'tight';
  const targetFaceRatio = isTight
    ? (mode === 'splitStage' ? 0.285 : 0.305)
    : isWide
      ? (mode === 'splitStage' ? 0.220 : 0.230)
      : (mode === 'splitStage' ? 0.245 : 0.255);
  const maxZoom = isTight
    ? (mode === 'splitStage' ? 1.22 : 1.30)
    : isWide
      ? 1.06
      : (mode === 'splitStage' ? 1.10 : 1.12);
  const zoom = Math.max(1.0, Math.min(maxZoom, targetFaceRatio / Math.max(0.08, faceBox.h)));
  const cw = clampEven(baseW / zoom, 2, srcW);
  const ch = clampEven(baseH / zoom, 2, srcH);
  const crownY = Math.max(0, (faceBox.y - faceBox.h * 0.30) * srcH);
  const headroomRatio = isWide ? 0.088 : isTight ? 0.058 : 0.068;
  const faceTopPx = faceBox.y * srcH;
  const faceBottomPx = (faceBox.y + faceBox.h) * srcH;
  const faceHeightPx = faceBottomPx - faceTopPx;
  const chinMargin = faceHeightPx * 0.08;
  let cropY = crownY - headroomRatio * ch;
  if (faceHeightPx >= ch) {
    cropY = (faceTopPx + faceBottomPx) / 2 - ch / 2;
  } else if (cropY + ch < faceBottomPx + chinMargin) {
    cropY = Math.min(faceTopPx, Math.max(cropY, faceBottomPx + chinMargin - ch));
  }
  return {
    x: clampInt(faceCenterX - cw / 2, 0, srcW - cw),
    y: clampInt(cropY, 0, srcH - ch),
    w: cw,
    h: ch,
  };
}

export function resolvePortraitFaceBox(videoPath, dur, cacheDir, { enabled = true, cachedOnly = false } = {}) {
  if (!enabled || !videoPath || !existsSync(videoPath) || process.platform !== 'darwin') return null;
  try {
    const st = statSync(videoPath);
    const key = createHash('sha256').update(`${videoPath}|${st.size}|${st.mtimeMs}`).digest('hex').slice(0, 16);
    const jsonCache = join(cacheDir, `face_${key}.json`);
    if (existsSync(jsonCache)) {
      return JSON.parse(readFileSync(jsonCache, 'utf8'));
    }
    if (cachedOnly) return null;
    mkdirSync(cacheDir, { recursive: true });
    const probeJpg = join(cacheDir, `face_${key}.jpg`);
    const sampleSec = Math.min(1.5, Math.max(0, (dur || 2) * 0.25));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(sampleSec), '-i', videoPath, '-frames:v', '1', '-q:v', '3', probeJpg]);
    const box = detectFaceBox(probeJpg);
    writeFileSync(jsonCache, JSON.stringify(box || null));
    return box;
  } catch {
    return null;
  }
}

const VALID_VIDEO_ENCODE_MODES = new Set(['abr', 'crf']);
const VALID_X264_PRESETS = new Set([
  'ultrafast', 'superfast', 'veryfast', 'faster', 'fast', 'medium', 'slow', 'slower', 'veryslow',
]);

function validateVideoEncodeConfig(cfg) {
  const errors = [];
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) {
    return ['videoEncode must be an object'];
  }
  if (cfg.mode !== undefined) {
    const m = typeof cfg.mode === 'string' ? cfg.mode.trim().toLowerCase() : '';
    if (!VALID_VIDEO_ENCODE_MODES.has(m)) {
      errors.push(`videoEncode.mode "${cfg.mode}" invalid (expected abr|crf)`);
    }
  }
  if (cfg.preset !== undefined) {
    const p = typeof cfg.preset === 'string' ? cfg.preset.trim() : '';
    if (!VALID_X264_PRESETS.has(p)) {
      errors.push(`videoEncode.preset "${cfg.preset}" invalid`);
    }
  }
  if (cfg.crf !== undefined && (!Number.isFinite(Number(cfg.crf)) || Number(cfg.crf) < 0 || Number(cfg.crf) > 51)) {
    errors.push(`videoEncode.crf must be in [0, 51] (got ${cfg.crf})`);
  }
  for (const field of ['bitrateKbps', 'maxrateKbps', 'bufsizeKbps']) {
    if (cfg[field] !== undefined && (!Number.isFinite(Number(cfg[field])) || Number(cfg[field]) < 500)) {
      errors.push(`videoEncode.${field} must be >= 500 (got ${cfg[field]})`);
    }
  }
  if (cfg.gop !== undefined && (!Number.isFinite(Number(cfg.gop)) || Number(cfg.gop) < 1)) {
    errors.push(`videoEncode.gop must be >= 1 (got ${cfg.gop})`);
  }
  return errors;
}

export function resolveVideoEncodeArgs(episode = {}, { width = 1920, height = 1080, fps = 30 } = {}) {
  const cfg = episode?.videoEncode && typeof episode.videoEncode === 'object' ? episode.videoEncode : {};
  const mode = typeof cfg.mode === 'string' ? cfg.mode.trim().toLowerCase() : 'abr';
  const preset = typeof cfg.preset === 'string' && VALID_X264_PRESETS.has(cfg.preset.trim())
    ? cfg.preset.trim()
    : 'medium';
  const safeFps = Number.isFinite(Number(fps)) && Number(fps) > 0 ? Math.round(Number(fps)) : 30;
  const gop = Number.isFinite(Number(cfg.gop)) && Number(cfg.gop) >= 1
    ? Math.round(Number(cfg.gop))
    : safeFps;

  if (mode === 'crf') {
    const crf = Number.isFinite(Number(cfg.crf)) ? Math.max(0, Math.min(51, Number(cfg.crf))) : 18;
    return [
      '-c:v', 'libx264',
      '-crf', String(crf),
      '-preset', preset,
      '-profile:v', 'high',
      '-g', String(gop),
      '-keyint_min', String(gop),
      '-pix_fmt', 'yuv420p',
    ];
  }

  // Default VBV ABR scaled proportionally by pixel area (1080p -> 10000k target / 16000k maxrate / 20000k bufsize)
  // with a 1s GOP so static-heavy screencasts avoid <2 Mbps bitrate collapse without CBR filler bloat.
  const pixels = Math.max(1, (Number(width) || 1920) * (Number(height) || 1080));
  const areaRatio = pixels / (1920 * 1080);
  const autoBitrate = Math.round(Math.max(1500, Math.min(24000, 10000 * areaRatio)) / 100) * 100;
  const bitrateKbps = Number.isFinite(Number(cfg.bitrateKbps)) && Number(cfg.bitrateKbps) >= 500
    ? Math.round(Number(cfg.bitrateKbps))
    : autoBitrate;
  const maxrateKbps = Number.isFinite(Number(cfg.maxrateKbps)) && Number(cfg.maxrateKbps) >= bitrateKbps
    ? Math.round(Number(cfg.maxrateKbps))
    : Math.round(bitrateKbps * 1.6);
  const bufsizeKbps = Number.isFinite(Number(cfg.bufsizeKbps)) && Number(cfg.bufsizeKbps) >= maxrateKbps
    ? Math.round(Number(cfg.bufsizeKbps))
    : Math.round(bitrateKbps * 2.0);

  return [
    '-c:v', 'libx264',
    '-b:v', `${bitrateKbps}k`,
    '-maxrate', `${maxrateKbps}k`,
    '-bufsize', `${bufsizeKbps}k`,
    '-preset', preset,
    '-profile:v', 'high',
    '-g', String(gop),
    '-keyint_min', String(gop),
    '-pix_fmt', 'yuv420p',
  ];
}

export function resolveBeautyMode(episode, themePack = null) {
  if (episode?.beauty === false || episode?.beauty === 'off') return 'off';
  if (typeof episode?.beauty === 'string' && episode.beauty.trim()) {
    return episode.beauty.trim().toLowerCase();
  }
  if (episode?.beauty && typeof episode.beauty === 'object') {
    return String(episode.beauty.preset || 'natural').toLowerCase();
  }
  return themePack?.theme?.id === 'framed-ip' ? 'natural' : 'off';
}

export function buildPortraitBeautyFilter(mode = 'natural', tag = '0', outW = 1080) {
  if (!mode || mode === 'off') return null;
  const sigmaS = Math.max(3, Math.min(16, Math.round(outW / 68)));
  if (mode === 'warm') {
    return `format=gbrp,split[bo_${tag}][bs0_${tag}];[bs0_${tag}]bilateral=sigmaS=${sigmaS}:sigmaR=0.058:planes=7[bs1_${tag}];[bo_${tag}][bs1_${tag}]blend=all_mode=normal:all_opacity=0.52,format=rgb24,colorbalance=rm=-0.012:gm=0.008:bm=0.010,curves=master='0/0 0.11/0.105 0.35/0.402 0.62/0.680 1/1',eq=saturation=0.98,cas=strength=0.30`;
  }
  return `format=gbrp,split[bo_${tag}][bs0_${tag}];[bs0_${tag}]bilateral=sigmaS=${sigmaS}:sigmaR=0.062:planes=7[bs1_${tag}];[bo_${tag}][bs1_${tag}]blend=all_mode=normal:all_opacity=0.56,format=rgb24,colorbalance=rm=-0.008:gm=0.004:bm=0.006:rh=0.006:gh=0.004:bh=-0.004,curves=master='0/0 0.10/0.098 0.34/0.388 0.62/0.678 0.88/0.910 1/1',selectivecolor=reds='cyan -0.08 magenta -0.04 yellow -0.03 black -0.05':yellows='cyan -0.03 yellow -0.06 black -0.03':blues='magenta -0.15',eq=saturation=1.01,cas=strength=0.30`;
}

export function measureAudioLoudness(videoPath, dur, cacheDir = null) {
  if (!videoPath || !existsSync(videoPath)) return null;
  try {
    let jsonCache = null;
    if (cacheDir) {
      mkdirSync(cacheDir, { recursive: true });
      const st = statSync(videoPath);
      const key = createHash('sha256')
        .update(`${videoPath}|${st.size}|${st.mtimeMs}|${Number(dur || 0).toFixed(2)}`)
        .digest('hex')
        .slice(0, 16);
      jsonCache = join(cacheDir, `loudness_${key}.json`);
      if (existsSync(jsonCache)) {
        return JSON.parse(readFileSync(jsonCache, 'utf8'));
      }
    }
    const res = spawnSync('ffmpeg', [
      '-hide_banner', '-nostats',
      '-ss', '0',
      ...(dur ? ['-t', String(dur)] : []),
      '-i', videoPath,
      '-map', '0:a:0', '-af', 'highpass=f=75,loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json',
      '-vn', '-f', 'null', '-',
    ], { encoding: 'utf8' });
    if (res.error || res.status !== 0) return null;
    const stderr = String(res.stderr || '');
    const m = stderr.match(/\{[\s\S]*"input_i"[\s\S]*?\}/);
    if (!m) return null;
    const parsed = JSON.parse(m[0]);
    const inputI = Number(parsed.input_i);
    const out = (!Number.isFinite(inputI) || inputI <= -70)
      ? { silent: true }
      : {
          silent: false,
          inputI,
          inputTP: Number(parsed.input_tp),
          inputLRA: Number(parsed.input_lra),
          inputThresh: Number(parsed.input_thresh),
          targetOffset: Number(parsed.target_offset) || 0,
        };
    if (jsonCache) {
      const tmpJson = `${jsonCache}.tmp.${process.pid}.${Math.random().toString(36).slice(2, 8)}`;
      writeFileSync(tmpJson, JSON.stringify(out));
      renameSync(tmpJson, jsonCache);
    }
    return out;
  } catch {
    return null;
  }
}

export function buildAudioComfortFilter(episode, themePack = null, loudnessStats = null) {
  if (episode?.audioComfort === false || episode?.audioComfort === 'off') return null;
  if (episode?.audioComfort === true || episode?.audioComfort === 'natural' || themePack?.theme?.id === 'framed-ip') {
    if (loudnessStats?.silent) {
      return 'highpass=f=75';
    }
    if (loudnessStats && Number.isFinite(loudnessStats.inputI) && Number.isFinite(loudnessStats.inputTP)
        && Number.isFinite(loudnessStats.inputLRA) && Number.isFinite(loudnessStats.inputThresh)) {
      return `highpass=f=75,loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=${loudnessStats.inputI.toFixed(2)}:measured_TP=${loudnessStats.inputTP.toFixed(2)}:measured_LRA=${loudnessStats.inputLRA.toFixed(2)}:measured_thresh=${loudnessStats.inputThresh.toFixed(2)}:offset=${(loudnessStats.targetOffset || 0).toFixed(2)}:linear=true`;
    }
    return 'highpass=f=75,loudnorm=I=-16:TP=-1.5:LRA=11';
  }
  return null;
}

const PORTRAIT_CHOREO_TEMPLATES = new Set([
  'circleAvatar',
  'cornerChars',
  'framePullback',
  'tiltAside',
  'frostedBeat',
  'irisSignoff',
  'splitWipe',
  'splitStage',
]);

function scaleLayoutRect(rect, outW, outH) {
  const sx = outW / 1080;
  const sy = outH / 1920;
  const out = {
    x: clampInt(rect.x * sx, 0, Math.max(0, outW - 2)),
    y: clampInt(rect.y * sy, 0, Math.max(0, outH - 2)),
    w: clampEven(rect.w * sx, 2, outW),
    h: clampEven(rect.h * sy, 2, outH),
  };
  if (typeof rect.radius === 'number' && rect.radius > 0) {
    out.radius = Math.max(0, Math.round(rect.radius * Math.min(sx, sy)));
  }
  return out;
}

export function resolveSplitStageGeometry(scene, layout, outW = 1080, outH = 1920) {
  const isHeavy = scene?.ratio === 'screen-heavy';
  const rawUpper = isHeavy
    ? (layout?.splitStageScreenHeavy?.upper || { x: 36, y: 128, w: 1008, h: 664, radius: 28 })
    : (layout?.splitStage?.upper || { x: 84, y: 136, w: 912, h: 550, radius: 34 });
  const rawLower = isHeavy
    ? (layout?.splitStageScreenHeavy?.lower || { x: 84, y: 814, w: 912, h: 510, radius: 32 })
    : (layout?.splitStage?.lower || { x: 84, y: 710, w: 912, h: 614, radius: 34 });
  const rawHeaderH = isHeavy
    ? (layout?.splitStageScreenHeavy?.headerH ?? 62)
    : 62;
  const upper = scaleLayoutRect(rawUpper, outW, outH);
  const lower = scaleLayoutRect(rawLower, outW, outH);
  const hasClip = Boolean(scene?.clip && typeof scene.clip === 'object' && scene.clip.src);
  const hasHeader = hasClip ? (scene.windowChrome !== false) : Boolean(scene?.title || scene?.badge);
  const headerH = hasHeader ? clampEven(Math.round(rawHeaderH * (outH / 1920)), 0, Math.max(0, upper.h - 4)) : 0;
  const mediaRect = {
    x: upper.x,
    y: upper.y + headerH,
    w: clampEven(upper.w, 2, outW),
    h: clampEven(upper.h - headerH, 2, outH),
    radius: upper.radius || 28,
  };
  return { ratio: isHeavy ? 'screen-heavy' : 'balanced', upper, lower, mediaRect, hasClip, hasHeader, headerH };
}

export function interpolateClipCrop(clip, progress, clipW, clipH) {
  const pRaw = Math.max(0, Math.min(1, Number(progress) || 0));
  const p = clip?.ease === 'linear' ? pRaw : (0.5 - 0.5 * Math.cos(Math.PI * pRaw));
  const c0 = Array.isArray(clip?.crop) && clip.crop.length >= 4
    ? clip.crop.slice(0, 4).map(Number)
    : [0, 0, clipW, clipH];
  const c1 = Array.isArray(clip?.cropTo) && clip.cropTo.length >= 4
    ? clip.cropTo.slice(0, 4).map(Number)
    : c0;
  const lerp = (a, b) => a + (b - a) * p;
  const w = clampEven(Math.round(lerp(c0[2], c1[2])), 2, clipW);
  const h = clampEven(Math.round(lerp(c0[3], c1[3])), 2, clipH);
  const x = clampInt(Math.round(lerp(c0[0], c1[0])), 0, Math.max(0, clipW - w));
  const y = clampInt(Math.round(lerp(c0[1], c1[1])), 0, Math.max(0, clipH - h));
  return { x, y, w, h };
}

export function buildPortraitClipFilterParts({
  inLabel,
  outLabel,
  clip,
  clipW,
  clipH,
  segDur,
  fps,
  destW,
  destH,
  idPrefix = 'pclip_',
}) {
  const speed = Math.max(0.1, Number(clip?.speed || 1));
  const clipFrom = Math.max(0, Number(clip?.from || 0));
  const rawSpan = Number(segDur) * speed;
  const clipTo = typeof clip?.to === 'number' && clip.to > clipFrom
    ? clip.to
    : (clipFrom + rawSpan);
  const srcDur = Math.max(1 / fps, clipTo - clipFrom);
  const playedDur = srcDur / speed;
  const padNeed = Math.max(0, Number(segDur) - playedDur + 0.25);

  const trimClause = `trim=start=${clipFrom.toFixed(6)}:end=${clipTo.toFixed(6)},setpts=(PTS-STARTPTS)/${speed.toFixed(6)}`;
  const padClause = padNeed > 0.01 ? `,tpad=stop_mode=clone:stop_duration=${padNeed.toFixed(3)}` : '';
  const baseChain = `[${inLabel}]${trimClause}${padClause},fps=${fps},trim=duration=${Number(segDur).toFixed(6)},setpts=PTS-STARTPTS`;

  const hasCrop = Array.isArray(clip?.crop) && clip.crop.length >= 4;
  const hasCropTo = Array.isArray(clip?.cropTo) && clip.cropTo.length >= 4;
  let cropScaleChain;

  if (hasCrop && hasCropTo) {
    const [x0, y0, w0, h0] = clip.crop.slice(0, 4).map(Number);
    const [x1, y1, w1, h1] = clip.cropTo.slice(0, 4).map(Number);
    const moved = Math.abs(x1 - x0) > 0.5 || Math.abs(y1 - y0) > 0.5 || Math.abs(w1 - w0) > 0.5 || Math.abs(h1 - h0) > 0.5;
    if (!moved) {
      const cw = clampEven(Math.round(w0), 2, clipW);
      const ch = clampEven(Math.round(h0), 2, clipH);
      const cx = clampInt(Math.round(x0), 0, Math.max(0, clipW - cw));
      const cy = clampInt(Math.round(y0), 0, Math.max(0, clipH - ch));
      cropScaleChain = `crop=${cw}:${ch}:${cx}:${cy},scale=${destW}:${destH}:flags=lanczos`;
    } else {
      const durSafe = Math.max(0.1, Number(segDur)).toFixed(4);
      const progExpr = clip?.ease === 'linear'
        ? `min(1,t/${durSafe})`
        : `(0.5-0.5*cos(PI*min(1,t/${durSafe})))`;
      const xExpr = `(${x0.toFixed(2)}+(${(x1 - x0).toFixed(2)})*${progExpr})`;
      const yExpr = `(${y0.toFixed(2)}+(${(y1 - y0).toFixed(2)})*${progExpr})`;
      const sameSize = Math.abs(w1 - w0) <= 1 && Math.abs(h1 - h0) <= 1;
      if (sameSize) {
        const cw = clampEven(Math.round(w0), 2, clipW);
        const ch = clampEven(Math.round(h0), 2, clipH);
        cropScaleChain = `crop=w=${cw}:h=${ch}:x='${xExpr}':y='${yExpr}',scale=${destW}:${destH}:flags=lanczos`;
      } else {
        const wExpr = `(${w0.toFixed(2)}+(${(w1 - w0).toFixed(2)})*${progExpr})`;
        const hExpr = `(${h0.toFixed(2)}+(${(h1 - h0).toFixed(2)})*${progExpr})`;
        cropScaleChain = `scale=w='trunc(${clipW}*${destW}/(${wExpr})/2)*2':h='trunc(${clipH}*${destH}/(${hExpr})/2)*2':eval=frame:flags=lanczos,crop=w=${destW}:h=${destH}:x='min(iw-${destW},max(0,(${xExpr})*iw/${clipW}))':y='min(ih-${destH},max(0,(${yExpr})*ih/${clipH}))'`;
      }
    }
  } else if (hasCrop) {
    const [x0, y0, w0, h0] = clip.crop.slice(0, 4).map(Number);
    const cw = clampEven(Math.round(w0), 2, clipW);
    const ch = clampEven(Math.round(h0), 2, clipH);
    const cx = clampInt(Math.round(x0), 0, Math.max(0, clipW - cw));
    const cy = clampInt(Math.round(y0), 0, Math.max(0, clipH - ch));
    cropScaleChain = `crop=${cw}:${ch}:${cx}:${cy},scale=${destW}:${destH}:flags=lanczos`;
  } else {
    cropScaleChain = `scale=${destW}:${destH}:force_original_aspect_ratio=increase:flags=lanczos,crop=${destW}:${destH}`;
  }

  const parts = [];
  const rawLbl = `${idPrefix}raw`;
  parts.push(`${baseChain},${cropScaleChain},setsar=1,format=rgba[${rawLbl}]`);

  if (Array.isArray(clip?.redactions) && clip.redactions.length) {
    const mappedRedacts = clip.redactions.map(r => ({
      ...r,
      x: r.x <= 1 ? Math.round(r.x * destW) : Math.round(r.x),
      y: r.y <= 1 ? Math.round(r.y * destH) : Math.round(r.y),
      w: r.w <= 1 ? Math.round(r.w * destW) : Math.round(r.w),
      h: r.h <= 1 ? Math.round(r.h * destH) : Math.round(r.h),
    }));
    const { parts: redParts, outLabel: redOut } = buildRedactionFilterParts(rawLbl, mappedRedacts, `${idPrefix}red_`, { frameW: destW, frameH: destH });
    parts.push(...redParts);
    parts.push(`[${redOut}]format=rgba[${outLabel}]`);
  } else {
    parts.push(`[${rawLbl}]copy[${outLabel}]`);
  }
  return parts;
}

export function resolvePortraitScenePlacement(scene, {
  episode,
  themePack,
  srcW,
  srcH,
  outW,
  outH,
  layout,
  faceBox = null,
}) {
  const tpl = scene?.template || null;
  const isFramedIp = themePack?.theme?.id === 'framed-ip' && episode?.frameChrome !== false;
  const pal = isFramedIp ? resolveFramedPalette(scene?.palette || episode?.palette, themePack?.theme) : null;
  const frameBgHex = pal?.bg || themePack?.theme?.palette?.paper || '#F3C856';
  const autoReframe = scene?.autoReframe ?? episode?.autoReframe ?? isFramedIp;
  const explicitCrop = scene?.portraitCrop || episode?.portraitCrop || null;
  const framing = scene?.framing || episode?.framing || 'medium';

  if (tpl === 'circleAvatar') {
    const spec = layout?.circleAvatar || { cx: 540, cy: 760, r: 280 };
    const diam = spec.r * 2 + 8;
    const dest = scaleLayoutRect({ x: spec.cx - diam / 2, y: spec.cy - diam / 2, w: diam, h: diam }, outW, outH);
    const crop = computePortraitReframe({ srcW, srcH, targetW: dest.w, targetH: dest.h, faceBox, explicitCrop, autoReframe, mode: 'circleAvatar' });
    return { kind: 'window', crop, dest, bgHex: '#050505', allowBokeh: true };
  }
  if (tpl === 'cornerChars') {
    const dest = scaleLayoutRect(layout?.cornerCharsWindow || { x: 186, y: 340, w: 708, h: 980 }, outW, outH);
    const crop = computePortraitReframe({ srcW, srcH, targetW: dest.w, targetH: dest.h, faceBox, explicitCrop, autoReframe, mode: 'framed', framing });
    return { kind: 'window', crop, dest, bgHex: '#080808', allowBokeh: true };
  }
  if (tpl === 'framePullback') {
    const dest = scaleLayoutRect(layout?.framePullbackWindow || { x: 144, y: 336, w: 792, h: 1004 }, outW, outH);
    const crop = computePortraitReframe({ srcW, srcH, targetW: dest.w, targetH: dest.h, faceBox, explicitCrop, autoReframe, mode: 'framed', framing });
    return { kind: 'window', crop, dest, bgHex: '#0B0B0A', allowBokeh: true };
  }
  if (tpl === 'tiltAside') {
    const raw = layout?.tiltAsideWindow || { x: 170, y: 300, w: 740, h: 1020, angleDeg: -3.2 };
    const dest = scaleLayoutRect(raw, outW, outH);
    const crop = computePortraitReframe({ srcW, srcH, targetW: dest.w, targetH: dest.h, faceBox, explicitCrop, autoReframe, mode: 'framed', framing });
    return { kind: 'tilted', crop, dest, bgHex: '#0B0B0A', angleDeg: raw.angleDeg ?? -3.2, allowBokeh: true };
  }
  if (tpl === 'frostedBeat') {
    const dest = { x: 0, y: 0, w: outW, h: outH };
    const crop = computePortraitReframe({ srcW, srcH, targetW: outW, targetH: outH, faceBox, explicitCrop, autoReframe, mode: 'framed', framing });
    return { kind: 'frosted', crop, dest, bgHex: '#0E0E0D', allowBokeh: false };
  }
  if (tpl === 'irisSignoff') {
    const dest = { x: 0, y: 0, w: outW, h: outH };
    const crop = computePortraitReframe({ srcW, srcH, targetW: outW, targetH: outH, faceBox, explicitCrop, autoReframe, mode: 'framed', framing });
    return { kind: 'full', crop, dest, bgHex: '#060606', allowBokeh: false };
  }
  if (tpl === 'splitStage') {
    const splitGeo = resolveSplitStageGeometry(scene, layout, outW, outH);
    const dest = splitGeo.lower;
    const crop = computePortraitReframe({ srcW, srcH, targetW: dest.w, targetH: dest.h, faceBox, explicitCrop, autoReframe, mode: 'splitStage', framing });
    return { kind: 'window', crop, dest, bgHex: frameBgHex, allowBokeh: true, splitGeo };
  }
  if (tpl === 'splitWipe' && !(scene?.beforeImage || scene?.afterImage || scene?.beforeText || scene?.afterText)) {
    const dest = isFramedIp
      ? scaleLayoutRect(layout?.framedWindow || { x: 84, y: 136, w: 912, h: 1188 }, outW, outH)
      : { x: 0, y: 0, w: outW, h: outH };
    const crop = computePortraitReframe({ srcW, srcH, targetW: dest.w, targetH: dest.h, faceBox, explicitCrop, autoReframe, mode: 'framed', framing });
    return { kind: 'liveWipe', crop, dest, bgHex: frameBgHex, allowBokeh: false };
  }
  if (isFramedIp) {
    const dest = scaleLayoutRect(layout?.framedWindow || { x: 84, y: 136, w: 912, h: 1188 }, outW, outH);
    const crop = computePortraitReframe({ srcW, srcH, targetW: dest.w, targetH: dest.h, faceBox, explicitCrop, autoReframe, mode: 'framed', framing });
    return { kind: 'window', crop, dest, bgHex: frameBgHex, allowBokeh: true };
  }
  const dest = { x: 0, y: 0, w: outW, h: outH };
  const crop = computePortraitReframe({ srcW, srcH, targetW: outW, targetH: outH, faceBox, explicitCrop, autoReframe, mode: 'framed', framing });
  return { kind: 'full', crop, dest, bgHex: '#000000', allowBokeh: true };
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tb = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tb, data])), 0);
  return Buffer.concat([len, tb, data, crc]);
}

export function resolvePortraitBackgroundConfig(episode, scene, themePack) {
  const raw = scene?.backgroundBokeh ?? episode?.backgroundBokeh ?? themePack?.theme?.backgroundBokeh ?? false;
  if (raw === false || raw === 'off') return { enabled: false, style: 'studio-warm', strength: 'natural' };
  const style = String(scene?.backgroundStyle ?? episode?.backgroundStyle ?? themePack?.theme?.backgroundStyle ?? 'studio-warm');
  const strength = scene?.bokehStrength ?? episode?.bokehStrength ?? themePack?.theme?.bokehStrength ?? 'natural';
  return { enabled: Boolean(raw), style, strength };
}

export function resolveBokehSigma(destW = 1080, strength = 'natural') {
  if (strength === 'off' || strength === 'none' || strength === 0 || strength === '0') return 0;
  if (typeof strength === 'number' && Number.isFinite(strength)) return Math.max(0, Math.min(28, Math.round(strength)));
  if (strength === 'heavy' || strength === 'strong') return Math.max(14, Math.min(28, Math.round(destW * 0.022)));
  if (strength === 'soft' || strength === 'medium') return Math.max(8, Math.min(14, Math.round(destW * 0.012)));
  // 'natural' / 'light': prime-lens ~f/2.0 optical depth keeping desk computer & warm lamp silhouettes crisp
  return Math.max(4, Math.min(8, Math.round(destW * 0.0065)));
}

export function buildPortraitBgGradeFilter(style = 'studio-warm', destW = 1080, strength = 'natural') {
  const blurSigma = resolveBokehSigma(destW, strength);
  const blurPrefix = blurSigma > 0 ? `gblur=sigma=${blurSigma},` : '';
  if (style === 'studio-cool') {
    return `${blurPrefix}eq=brightness=-0.05:contrast=1.06:saturation=0.88,colorbalance=rs=-0.015:bs=0.022:rm=-0.008:bm=0.014:rh=0.008:bh=0.012`;
  }
  if (style === 'tech-warm') {
    return `${blurPrefix}eq=brightness=-0.04:contrast=1.07:saturation=0.95,colorbalance=rs=-0.012:bs=0.018:rm=0.008:gm=0.002:bm=-0.010:rh=0.026:gh=0.010:bh=-0.020`;
  }
  return `${blurPrefix}eq=brightness=-0.045:contrast=1.07:saturation=0.92,colorbalance=rs=-0.008:bs=0.012:rm=0.012:gm=0.004:bm=-0.014:rh=0.024:gh=0.008:bh=-0.022`;
}

export function ensureBgAtmospherePng(cacheDir, w, h, style = 'studio-warm') {
  mkdirSync(cacheDir, { recursive: true });
  const outPng = join(cacheDir, `bg_atm_${style}_${w}x${h}.png`);
  if (existsSync(outPng)) return outPng;

  const stride = 1 + w * 4;
  const raw = Buffer.alloc(stride * h);
  const warmCx = w * 0.78;
  const warmCy = h * 0.28;
  const warmR = Math.max(w, h) * 0.44;
  const coolCx = w * 0.16;
  const coolCy = h * 0.72;
  const coolR = Math.max(w, h) * 0.50;
  const maxR = Math.hypot(w * 0.5, h * 0.5);

  for (let y = 0; y < h; y++) {
    const rowOff = y * stride;
    raw[rowOff] = 0;
    const ny = (y - h * 0.44) / (h * 0.56);
    for (let x = 0; x < w; x++) {
      const nx = (x - w * 0.5) / (w * 0.5);
      const rad = Math.min(1.25, Math.hypot(nx * 0.92, ny * 0.85));
      const vigAlpha = Math.max(0, Math.min(0.42, (rad - 0.32) * 0.48));

      const dw = Math.hypot(x - warmCx, y - warmCy) / warmR;
      const warmFall = dw < 1 ? Math.pow(1 - dw * dw, 2) : 0;
      const warmAlpha = style === 'studio-cool' ? warmFall * 0.10 : style === 'tech-warm' ? warmFall * 0.24 : warmFall * 0.20;

      const dc = Math.hypot(x - coolCx, y - coolCy) / coolR;
      const coolFall = dc < 1 ? Math.pow(1 - dc * dc, 2) : 0;
      const coolAlpha = coolFall * 0.09;

      // Porter-Duff combine: vignette darkness + warm amber studio practical + cool ambient fill
      const totalA = Math.min(0.75, vigAlpha + warmAlpha + coolAlpha);
      let r = 0, g = 0, b = 0;
      if (totalA > 0.001) {
        const vr = 12, vg = 10, vb = 9;
        const wr = style === 'studio-cool' ? 170 : 255;
        const wg = style === 'studio-cool' ? 205 : 196;
        const wb = style === 'studio-cool' ? 245 : 132;
        const cr = style === 'tech-warm' ? 54 : 74, cg = style === 'tech-warm' ? 86 : 98, cb = style === 'tech-warm' ? 138 : 132;
        r = (vr * vigAlpha + wr * warmAlpha + cr * coolAlpha) / totalA;
        g = (vg * vigAlpha + wg * warmAlpha + cg * coolAlpha) / totalA;
        b = (vb * vigAlpha + wb * warmAlpha + cb * coolAlpha) / totalA;
      }
      const px = rowOff + 1 + x * 4;
      raw[px] = Math.max(0, Math.min(255, Math.round(r)));
      raw[px + 1] = Math.max(0, Math.min(255, Math.round(g)));
      raw[px + 2] = Math.max(0, Math.min(255, Math.round(b)));
      raw[px + 3] = Math.max(0, Math.min(255, Math.round(totalA * 255)));
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 3 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  const tmpPng = `${outPng}.tmp.${process.pid}.${Math.random().toString(36).slice(2, 8)}`;
  writeFileSync(tmpPng, png);
  renameSync(tmpPng, outPng);
  return outPng;
}

function ensureRoundedMaskPng(cacheDir, w, h, radius, bottomClearPx = 0) {
  const r = Math.max(0, Math.min(Math.round(radius || 0), Math.floor(Math.min(w, h) / 2)));
  const bc = Math.max(0, Math.min(Math.round(bottomClearPx || 0), Math.floor(h / 4)));
  const outPath = join(cacheDir, `rmask_${w}x${h}_r${r}_b${bc}.png`);
  if (existsSync(outPath)) return outPath;
  mkdirSync(cacheDir, { recursive: true });
  const raw = Buffer.alloc((1 + w) * h);
  for (let y = 0; y < h; y++) {
    const rowOff = y * (1 + w);
    raw[rowOff] = 0;
    if (bc > 0 && y >= h - bc) {
      raw.fill(0, rowOff + 1, rowOff + 1 + w);
      continue;
    }
    const dyTop = r > 0 && y < r ? (r - y - 0.5) : 0;
    const dyBot = r > 0 && y >= h - r ? (y - (h - r) + 0.5) : 0;
    const dy = dyTop || dyBot;
    if (dy === 0) {
      raw.fill(255, rowOff + 1, rowOff + 1 + w);
      continue;
    }
    for (let x = 0; x < w; x++) {
      const dxLeft = x < r ? (r - x - 0.5) : 0;
      const dxRight = x >= w - r ? (x - (w - r) + 0.5) : 0;
      const dx = dxLeft || dxRight;
      if (dx === 0) {
        raw[rowOff + 1 + x] = 255;
      } else {
        const dist = Math.hypot(dx, dy);
        const alpha = Math.max(0, Math.min(1, r - dist + 0.5));
        raw[rowOff + 1 + x] = Math.round(alpha * 255);
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 0; // grayscale
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 6 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  const tmpPath = `${outPath}.${process.pid}.tmp`;
  writeFileSync(tmpPath, png);
  renameSync(tmpPath, outPath);
  return outPath;
}

export function buildPortraitFilterParts({
  episode,
  themePack,
  dur,
  fps,
  srcW,
  srcH,
  outW,
  outH,
  layout,
  faceBox = null,
  bokehMap = {},
  bgAtmMap = {},
  clipMap = {},
}) {
  const beautyMode = resolveBeautyMode(episode, themePack);
  const isFramedIp = themePack?.theme?.id === 'framed-ip' && episode?.frameChrome !== false;
  const themeBokeh = Boolean(themePack?.theme?.backgroundBokeh);
  const hasChoreo = (episode?.scenes || []).some(s => PORTRAIT_CHOREO_TEMPLATES.has(s.template) || s.portraitCrop || s.backgroundBokeh || s.autoReframe === true);
  const useAdvanced = isFramedIp || beautyMode !== 'off' || Boolean(episode?.autoReframe) || Boolean(episode?.portraitCrop) || Boolean(episode?.backgroundBokeh) || themeBokeh || hasChoreo;

  if (!useAdvanced) {
    return {
      baseParts: [
        `[0:v]scale=${outW}:${outH}:force_original_aspect_ratio=increase,crop=${outW}:${outH},setsar=1,fps=${fps}[v0]`,
      ],
    };
  }

  const segs = quantizeSegmentFrames(buildLandscapeTimeline(episode.scenes, dur), fps);
  const paperBg = ffHexColor(themePack?.theme?.palette?.paper || '#F4F1EA', '0xF4F1EA');
  const parts = [];
  const segLabels = [];

  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const sc = seg.scene;
    const lbl = `pseg${i}`;

    if (sc && sc.mode === 'broll-full') {
      parts.push(`color=c=${paperBg}:s=${outW}x${outH}:r=${fps}:d=${(seg.qDur + 1 / fps).toFixed(4)},trim=end_frame=${seg.frameCount},setpts=PTS-STARTPTS,format=rgba[${lbl}]`);
      segLabels.push(`[${lbl}]`);
      continue;
    }

    const place = resolvePortraitScenePlacement(sc, {
      episode, themePack, srcW, srcH, outW, outH, layout, faceBox,
    });
    const { crop, dest, bgHex } = place;
    const bg = ffHexColor(bgHex, '0x0B0B0A');
    const beautyChain = buildPortraitBeautyFilter(beautyMode, `p${i}`, dest.w);
    const trimScale = `[0:v]fps=${fps},trim=start=${seg.qFromStr}:end=${seg.qToStr},setpts=PTS-STARTPTS,crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},scale=${dest.w}:${dest.h}:flags=lanczos,setsar=1`;

    if (place.kind === 'liveWipe') {
      const wipeBeauty = beautyMode === 'off' ? null : buildPortraitBeautyFilter(beautyMode, `pw${i}`, dest.w);
      const wDur = Math.max(0.4, (sc?.to ?? seg.to) - (sc?.from ?? seg.from)).toFixed(4);
      const relExpr = `(T/${wDur})`;
      const ratioExpr = `if(lt(${relExpr},0.35),0.22+0.56*(0.5-0.5*cos(PI*${relExpr}/0.35)),if(lt(${relExpr},0.65),0.78-0.28*(0.5-0.5*cos(PI*(${relExpr}-0.35)/0.30)),0.50))`;
      parts.push(
        `${trimScale},split[pw_raw0_${i}][pw_clean0_${i}]`,
        `[pw_raw0_${i}]eq=saturation=0.84:brightness=-0.03,format=rgb24[pw_left_${i}]`,
        `[pw_clean0_${i}]${wipeBeauty ? `${wipeBeauty},` : ''}format=rgb24[pw_right_full_${i}]`,
        `[pw_left_${i}][pw_right_full_${i}]blend=all_expr='if(lt(X,W*(${ratioExpr})),A,B)',pad=${outW}:${outH}:${dest.x}:${dest.y}:color=${bg},format=rgba[${lbl}]`
      );
      segLabels.push(`[${lbl}]`);
      continue;
    }

    let winLabel = `pwin${i}`;
    parts.push(`${trimScale}${beautyChain ? ',' + beautyChain : ''}[${winLabel}]`);

    const bokehInputIdx = bokehMap[i];
    if (bokehInputIdx !== undefined && place.allowBokeh) {
      const bgCfg = resolvePortraitBackgroundConfig(episode, sc, themePack);
      const bgGrade = buildPortraitBgGradeFilter(bgCfg.style, dest.w, bgCfg.strength);
      const atmIdx = bgAtmMap[i];
      if (atmIdx !== undefined) {
        parts.push(
          `[${winLabel}]${bgGrade}[pbk_bg0_${i}]`,
          `[${atmIdx}:v]format=rgba[pbk_atm_${i}]`,
          `[pbk_bg0_${i}][pbk_atm_${i}]overlay=0:0:format=auto:eof_action=repeat[pbk_bg${i}]`,
          `[${bokehInputIdx}:v]fps=${fps},scale=${dest.w}:${dest.h}:flags=lanczos[pbk_fg${i}]`,
          `[pbk_bg${i}][pbk_fg${i}]overlay=0:0:format=auto:eof_action=pass[pbk_merged${i}]`
        );
      } else {
        parts.push(
          `[${winLabel}]${bgGrade}[pbk_bg${i}]`,
          `[${bokehInputIdx}:v]fps=${fps},scale=${dest.w}:${dest.h}:flags=lanczos[pbk_fg${i}]`,
          `[pbk_bg${i}][pbk_fg${i}]overlay=0:0:format=auto:eof_action=pass[pbk_merged${i}]`
        );
      }
      winLabel = `pbk_merged${i}`;
    }

    if (place.kind === 'frosted') {
      const blurSigma = Math.max(5, Math.round(outW * 0.024));
      parts.push(`[${winLabel}]gblur=sigma=${blurSigma},eq=brightness=-0.08:saturation=0.92,format=rgba[${lbl}]`);
    } else if (place.kind === 'tilted') {
      const rad = ((place.angleDeg || -3.2) * Math.PI) / 180;
      parts.push(
        `[${winLabel}]pad=${outW}:${outH}:${dest.x}:${dest.y}:color=${bg},rotate=${rad.toFixed(5)}:c=${bg}:ow=${outW}:oh=${outH},format=rgba[${lbl}]`
      );
    } else if (dest.w === outW && dest.h === outH) {
      parts.push(`[${winLabel}]format=rgba[${lbl}]`);
    } else {
      const clipEntry = clipMap[i];
      if (clipEntry && place.splitGeo?.hasClip) {
        const { mediaRect } = place.splitGeo;
        const baseLbl = `pbase${i}`;
        const clipOutLbl = `pclip_out_${i}`;
        parts.push(`[${winLabel}]pad=${outW}:${outH}:${dest.x}:${dest.y}:color=${bg},format=rgba[${baseLbl}]`);
        parts.push(...buildPortraitClipFilterParts({
          inLabel: `${clipEntry.inputIdx}:v`,
          outLabel: clipOutLbl,
          clip: clipEntry.clip,
          clipW: clipEntry.clipW,
          clipH: clipEntry.clipH,
          segDur: seg.qDur,
          fps,
          destW: mediaRect.w,
          destH: mediaRect.h,
          idPrefix: `pclip${i}_`,
        }));
        parts.push(`[${baseLbl}][${clipOutLbl}]overlay=${mediaRect.x}:${mediaRect.y}:format=auto:eof_action=pass[${lbl}]`);
      } else {
        parts.push(`[${winLabel}]pad=${outW}:${outH}:${dest.x}:${dest.y}:color=${bg},format=rgba[${lbl}]`);
      }
    }
    segLabels.push(`[${lbl}]`);
  }

  if (segLabels.length === 1) {
    parts.push(`${segLabels[0]}copy[v0]`);
  } else {
    parts.push(`${segLabels.join('')}concat=n=${segLabels.length}:v=1:a=0[v0]`);
  }
  return { baseParts: parts, segments: segs };
}

function extractPortraitFrameJpg(videoPath, sec, outJpg, {
  episode,
  scene,
  themePack,
  vid,
  outW = 1080,
  outH = 1920,
  layout,
  faceBox = null,
  cacheDir,
  sampleIdx = 0,
  epDir = null,
}) {
  mkdirSync(dirname(outJpg), { recursive: true });
  const beautyMode = resolveBeautyMode(episode, themePack);
  const isFramedIp = themePack?.theme?.id === 'framed-ip' && episode?.frameChrome !== false;
  const bgCfg = resolvePortraitBackgroundConfig(episode, scene, themePack);
  const hasChoreo = PORTRAIT_CHOREO_TEMPLATES.has(scene?.template) || scene?.portraitCrop || scene?.autoReframe === true || bgCfg.enabled;
  if (!isFramedIp && beautyMode === 'off' && !episode?.autoReframe && !episode?.portraitCrop && !bgCfg.enabled && !hasChoreo) {
    return extractFrameJpg(videoPath, sec, outJpg, { width: outW, height: outH });
  }

  const place = resolvePortraitScenePlacement(scene, {
    episode, themePack, srcW: vid.w, srcH: vid.h, outW, outH, layout, faceBox,
  });
  const { crop, dest, bgHex } = place;
  const bg = ffHexColor(bgHex, '0x0B0B0A');
  const beautyChain = buildPortraitBeautyFilter(beautyMode, 'sh', dest.w);
  const wantBokeh = Boolean(bgCfg.enabled && place.allowBokeh && process.platform === 'darwin');

  const winJpg = wantBokeh ? join(cacheDir, `win_clean_${sampleIdx}.jpg`) : null;
  if (wantBokeh) {
    const f0 = `[0:v]crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},scale=${dest.w}:${dest.h}:flags=lanczos,setsar=1${beautyChain ? ',' + beautyChain : ''}[wout]`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(Math.max(0, sec)), '-i', videoPath, '-frames:v', '1', '-filter_complex', f0, '-map', '[wout]', '-q:v', '2', winJpg]);
    const fgPng = join(cacheDir, `win_fg_${sampleIdx}.png`);
    cutoutFrame(winJpg, fgPng, { quality: 'accurate', width: dest.w, height: dest.h });
    const atmPng = ensureBgAtmospherePng(cacheDir, dest.w, dest.h, bgCfg.style);
    const bgGrade = buildPortraitBgGradeFilter(bgCfg.style, dest.w, bgCfg.strength);
    let endTransform = '';
    if (place.kind === 'tilted') {
      const rad = ((place.angleDeg || -3.2) * Math.PI) / 180;
      endTransform = `,pad=${outW}:${outH}:${dest.x}:${dest.y}:color=${bg},rotate=${rad.toFixed(5)}:c=${bg}:ow=${outW}:oh=${outH}`;
    } else if (dest.w !== outW || dest.h !== outH) {
      endTransform = `,pad=${outW}:${outH}:${dest.x}:${dest.y}:color=${bg}`;
    }
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error', '-i', winJpg, '-i', fgPng, '-i', atmPng,
      '-filter_complex', `[0:v]${bgGrade}[bg0];[bg0][2:v]overlay=0:0:format=auto[bg];[bg][1:v]overlay=0:0${endTransform}[fout]`,
      '-map', '[fout]', '-frames:v', '1', '-q:v', '2', outJpg,
    ]);
    return outJpg;
  }

  let graph;
  if (place.kind === 'liveWipe') {
    const wipeBeauty = beautyMode === 'off' ? null : buildPortraitBeautyFilter(beautyMode, 'shw', dest.w);
    const scDur = Math.max(0.4, (scene?.to ?? 1) - (scene?.from ?? 0));
    const wipeRatio = computeSplitWipeRatio((sec - (scene?.from ?? 0)) / scDur);
    const leftW = clampEven(dest.w * wipeRatio, 2, dest.w - 2);
    const rightStage = wipeBeauty ? `[c0]${wipeBeauty}[rgt];[rgt]` : '[c0]';
    graph = `[0:v]crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},scale=${dest.w}:${dest.h}:flags=lanczos,setsar=1,split[r0][c0];[r0]eq=saturation=0.84:brightness=-0.03,crop=${leftW}:${dest.h}:0:0[lft];${rightStage}[lft]overlay=0:0,pad=${outW}:${outH}:${dest.x}:${dest.y}:color=${bg}[fout]`;
  } else if (place.kind === 'frosted') {
    const blurSigma = Math.max(5, Math.round(outW * 0.024));
    graph = `[0:v]crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},scale=${dest.w}:${dest.h}:flags=lanczos,setsar=1${beautyChain ? ',' + beautyChain : ''},gblur=sigma=${blurSigma},eq=brightness=-0.08:saturation=0.92[fout]`;
  } else if (place.kind === 'tilted') {
    const rad = ((place.angleDeg || -3.2) * Math.PI) / 180;
    graph = `[0:v]crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},scale=${dest.w}:${dest.h}:flags=lanczos,setsar=1${beautyChain ? ',' + beautyChain : ''},pad=${outW}:${outH}:${dest.x}:${dest.y}:color=${bg},rotate=${rad.toFixed(5)}:c=${bg}:ow=${outW}:oh=${outH}[fout]`;
  } else {
    const padClause = (dest.w === outW && dest.h === outH) ? '' : `,pad=${outW}:${outH}:${dest.x}:${dest.y}:color=${bg}`;
    graph = `[0:v]crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},scale=${dest.w}:${dest.h}:flags=lanczos,setsar=1${beautyChain ? ',' + beautyChain : ''}${padClause}[fout]`;
  }
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-ss', String(Math.max(0, sec)), '-i', videoPath,
    '-frames:v', '1', '-filter_complex', graph, '-map', '[fout]', '-q:v', '2', outJpg,
  ]);
  if (place.splitGeo?.hasClip && scene?.clip?.src && epDir) {
    const clipPath = resolveRel(epDir, scene.clip.src);
    if (clipPath && existsSync(clipPath)) {
      const clipInfo = probeVideo(clipPath);
      const speed = Math.max(0.1, Number(scene.clip.speed || 1));
      const clipFrom = Math.max(0, Number(scene.clip.from || 0));
      const clipTo = typeof scene.clip.to === 'number' && scene.clip.to > clipFrom ? scene.clip.to : clipInfo.duration;
      const scDur = Math.max(0.05, (scene.to ?? 1) - (scene.from ?? 0));
      const localT = Math.max(0, sec - (scene.from ?? 0));
      const clipSec = Math.min(Math.max(clipFrom, clipTo - 0.04), clipFrom + localT * speed);
      const cropRect = interpolateClipCrop(scene.clip, localT / scDur, clipInfo.w, clipInfo.h);
      const { mediaRect } = place.splitGeo;
      const clipJpg = join(cacheDir, `pclip_sheet_${sampleIdx}.jpg`);
      const clipVf = `crop=${cropRect.w}:${cropRect.h}:${cropRect.x}:${cropRect.y},scale=${mediaRect.w}:${mediaRect.h}:flags=lanczos,setsar=1`;
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-ss', String(clipSec.toFixed(3)), '-i', clipPath,
        '-frames:v', '1', '-vf', clipVf, '-q:v', '2', clipJpg,
      ]);
      const mergedJpg = join(cacheDir, `pclip_merged_${sampleIdx}.jpg`);
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-i', outJpg, '-i', clipJpg,
        '-filter_complex', `[0:v][1:v]overlay=${mediaRect.x}:${mediaRect.y}[fout]`,
        '-map', '[fout]', '-frames:v', '1', '-q:v', '2', mergedJpg,
      ]);
      renameSync(mergedJpg, outJpg);
    }
  }
  return outJpg;
}

// Detect bright desktop edge or rounded-corner bleed inside a cropped webcam PiP frame.
export function detectCameraPipEdgeBleed(rgbBuf, w, h, { radius = 12 } = {}) {
  if (!rgbBuf || rgbBuf.length < w * h * 3 || w < 24 || h < 24) {
    return { ok: true, edges: [], corners: [], trimPx: { left: 0, right: 0, top: 0, bottom: 0 } };
  }
  const lumAt = (x, y) => {
    const idx = (y * w + x) * 3;
    return 0.299 * rgbBuf[idx] + 0.587 * rgbBuf[idx + 1] + 0.114 * rgbBuf[idx + 2];
  };
  const inRoundRect = (x, y) => {
    const r = Math.min(radius, w / 2, h / 2);
    const dx = Math.max(r - x, 0, x - (w - 1 - r));
    const dy = Math.max(r - y, 0, y - (h - 1 - r));
    return dx * dx + dy * dy <= r * r + 0.5;
  };
  const WHITE_LUM = 232;
  const BRIGHT_LUM = 218;
  const bandX = Math.max(4, Math.round(w * 0.03));
  const bandY = Math.max(4, Math.round(h * 0.03));
  const innerSpan = Math.max(10, Math.round(Math.min(w, h) * 0.10));

  const edgeStats = (x0, x1, y0, y1) => {
    let total = 0, white = 0, sum = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (!inRoundRect(x, y)) continue;
        const l = lumAt(x, y);
        total++;
        sum += l;
        if (l >= WHITE_LUM) white++;
      }
    }
    return { total, whiteRatio: total ? white / total : 0, mean: total ? sum / total : 0 };
  };

  const midY0 = Math.round(h * 0.16), midY1 = Math.round(h * 0.84);
  const midX0 = Math.round(w * 0.16), midX1 = Math.round(w * 0.84);
  const checks = [
    { name: 'left',   edge: edgeStats(0, bandX, midY0, midY1),          inner: edgeStats(bandX + 4, bandX + 4 + innerSpan, midY0, midY1) },
    { name: 'right',  edge: edgeStats(w - bandX, w, midY0, midY1),      inner: edgeStats(w - bandX - 4 - innerSpan, w - bandX - 4, midY0, midY1) },
    { name: 'top',    edge: edgeStats(midX0, midX1, 0, bandY),          inner: edgeStats(midX0, midX1, bandY + 4, bandY + 4 + innerSpan) },
    { name: 'bottom', edge: edgeStats(midX0, midX1, h - bandY, h),      inner: edgeStats(midX0, midX1, h - bandY - 4 - innerSpan, h - bandY - 4) },
  ];

  const edges = [];
  for (const c of checks) {
    const contrastJump = c.edge.mean - c.inner.mean;
    if ((c.edge.whiteRatio >= 0.40 && contrastJump >= 25) || (c.edge.mean >= BRIGHT_LUM && contrastJump >= 55)) {
      edges.push(c.name);
    }
  }

  const trimPx = { left: 0, right: 0, top: 0, bottom: 0 };
  const maxTrimX = Math.floor(w * 0.25);
  const maxTrimY = Math.floor(h * 0.25);
  if (edges.includes('left')) {
    for (let x = 0; x < maxTrimX; x++) {
      if (edgeStats(x, x + 1, midY0, midY1).whiteRatio >= 0.18) trimPx.left = x + 2;
      else break;
    }
  }
  if (edges.includes('right')) {
    for (let dx = 0; dx < maxTrimX; dx++) {
      const x = w - 1 - dx;
      if (edgeStats(x, x + 1, midY0, midY1).whiteRatio >= 0.18) trimPx.right = dx + 2;
      else break;
    }
  }
  if (edges.includes('top')) {
    for (let y = 0; y < maxTrimY; y++) {
      if (edgeStats(midX0, midX1, y, y + 1).whiteRatio >= 0.18) trimPx.top = y + 2;
      else break;
    }
  }
  if (edges.includes('bottom')) {
    for (let dy = 0; dy < maxTrimY; dy++) {
      const y = h - 1 - dy;
      if (edgeStats(midX0, midX1, y, y + 1).whiteRatio >= 0.18) trimPx.bottom = dy + 2;
      else break;
    }
  }

  const corners = [];
  const cs = Math.max(10, Math.round(radius + 6));
  const cornerBoxes = [
    { name: 'top-left',     x0: 0,      x1: cs, y0: 0,      y1: cs, ix0: cs,         ix1: cs * 2,     iy0: cs,         iy1: cs * 2 },
    { name: 'top-right',    x0: w - cs, x1: w,  y0: 0,      y1: cs, ix0: w - cs * 2, ix1: w - cs,     iy0: cs,         iy1: cs * 2 },
    { name: 'bottom-left',  x0: 0,      x1: cs, y0: h - cs, y1: h,  ix0: cs,         ix1: cs * 2,     iy0: h - cs * 2, iy1: h - cs },
    { name: 'bottom-right', x0: w - cs, x1: w,  y0: h - cs, y1: h,  ix0: w - cs * 2, ix1: w - cs,     iy0: h - cs * 2, iy1: h - cs },
  ];
  for (const cb of cornerBoxes) {
    const cStat = edgeStats(cb.x0, cb.x1, cb.y0, cb.y1);
    const iStat = edgeStats(cb.ix0, cb.ix1, cb.iy0, cb.iy1);
    if (cStat.whiteRatio >= 0.18 && iStat.mean <= 195 && (cStat.mean - iStat.mean) >= 22) {
      corners.push(cb.name);
    }
  }

  return { ok: edges.length === 0 && corners.length === 0, edges, corners, trimPx };
}

function inspectCameraPipBleed(videoPath, camPip, duration) {
  if (!videoPath || !existsSync(videoPath) || !camPip?.source || !camPip?.dest) return null;
  const { source, dest } = camPip;
  const sampleTs = [...new Set([
    Math.max(0.5, Number(((duration || 10) * 0.12).toFixed(2))),
    Math.max(0.5, Number(((duration || 10) * 0.62).toFixed(2))),
  ])].filter(t => !duration || t < duration - 0.3);
  if (!sampleTs.length) sampleTs.push(0);

  const badEdges = new Set();
  const badCorners = new Set();
  const maxTrim = { left: 0, right: 0, top: 0, bottom: 0 };
  for (const t of sampleTs) {
    try {
      const buf = execFileSync('ffmpeg', [
        '-v', 'error',
        '-ss', String(t),
        '-i', videoPath,
        '-vf', `crop=${source.w}:${source.h}:${source.x}:${source.y},scale=${dest.w}:${dest.h}:flags=lanczos`,
        '-frames:v', '1',
        '-f', 'rawvideo',
        '-pix_fmt', 'rgb24',
        'pipe:1',
      ], { maxBuffer: dest.w * dest.h * 4 + 4096 });
      const res = detectCameraPipEdgeBleed(buf, dest.w, dest.h, { radius: dest.radius ?? 12 });
      for (const e of res.edges) badEdges.add(e);
      for (const c of res.corners) badCorners.add(c);
      for (const k of ['left', 'right', 'top', 'bottom']) {
        maxTrim[k] = Math.max(maxTrim[k], res.trimPx[k] || 0);
      }
    } catch {
      return null;
    }
  }
  if (!badEdges.size && !badCorners.size) return null;
  const sx = source.w / dest.w;
  const sy = source.h / dest.h;
  const insetL = Math.ceil(maxTrim.left * sx) + (badCorners.size && !maxTrim.left ? 6 : 0);
  const insetR = Math.ceil(maxTrim.right * sx) + (badCorners.size && !maxTrim.right ? 6 : 0);
  const insetT = Math.ceil(maxTrim.top * sy) + (badCorners.size && !maxTrim.top ? 6 : 0);
  const insetB = Math.ceil(maxTrim.bottom * sy) + (badCorners.size && !maxTrim.bottom ? 6 : 0);
  const suggested = [
    source.x + insetL,
    source.y + insetT,
    Math.max(16, source.w - insetL - insetR),
    Math.max(16, source.h - insetT - insetB),
  ];
  const parts = [];
  if (badEdges.size) parts.push(`edges=[${[...badEdges].join(',')}]`);
  if (badCorners.size) parts.push(`corners=[${[...badCorners].join(',')}]`);
  return `cameraPip.source [${source.x},${source.y},${source.w},${source.h}] leaks bright desktop background (${parts.join(' ')}). Tighten crop inside raw webcam window, e.g. [${suggested.join(', ')}].`;
}

export async function checkEpisode(episodePath, { dryAudio = false } = {}) {
  const absEp = resolve(episodePath);
  const epDir = dirname(absEp);
  const episode = JSON.parse(readFileSync(absEp, 'utf8'));
  const videoPath = resolveRel(epDir, episode.video);
  const videoInfo = videoPath && existsSync(videoPath) ? probeVideo(videoPath) : null;
  const val = validateEpisode(episode, videoInfo, epDir, { dryAudio });
  if (videoInfo && episode?.cameraPip?.source && isHorizontalOrientation(resolveOrientation(episode))) {
    const orient = resolveOrientation(episode);
    const themePackPre = loadTheme(resolveDefaultThemeId(episode, orient));
    const { canvas: preCanvas, layout: preLayout } = resolveThemeLayout(themePackPre.theme, orient, episode);
    const camPip = resolveCameraPip(episode, { srcW: videoInfo.w || videoInfo.width, srcH: videoInfo.h || videoInfo.height, outW: preCanvas.width, outH: preCanvas.height, layout: preLayout });
    const bleedErr = inspectCameraPipBleed(videoPath, camPip, episode.duration || videoInfo.duration);
    if (bleedErr) val.errors.push(bleedErr);
  }
  // Warn when a screenFocus spotlight covers >50% of its focus.crop (redundant box over already-cropped page)
  for (const sc of episode.scenes || []) {
    const crop = sc.focus?.crop;
    const sp = sc.spotlight;
    if (Array.isArray(crop) && crop.length === 4 && sp) {
      const spW = Array.isArray(sp) ? sp[2] : sp.w;
      const spH = Array.isArray(sp) ? sp[3] : sp.h;
      const cropArea = Math.max(1, crop[2] * crop[3]);
      const ratio = (Number(spW || 0) * Number(spH || 0)) / cropArea;
      if (ratio > 0.50) {
        val.warnings.push(`${sc.id || sc.from}: redundant spotlight covers ${Math.round(ratio * 100)}% of focus.crop — omit spotlight when the crop already isolates the subject (keep spotlight <40% for specific controls/columns).`);
      }
    }
  }
  if (val.errors.length) return { ...val, ok: false, qaIssues: [] };
  const qaIssues = [];
  const { missing } = resolveSceneAssets(applyImageEdits(episode), epDir);
  val.errors.push(...missing);
  if (!missing.length) {
    const project = await buildEpisodeProject(absEp);
    const { themePack, episode: ep } = project;
    const chromium = await loadChromium();
    const browser = await chromium.launch({
      headless: true,
      ...(existsSync(CHROME_PATH) ? { executablePath: CHROME_PATH } : {}),
    });
    try {
      const { page, templates } = await openAuditStage(browser, project);
      const tplSet = new Set(templates);
      for (const sc of ep.scenes) {
        const effTpl = sc.template || (sc.mode === 'screen-focus' ? 'screenFocus' : null);
        if (effTpl && !tplSet.has(effTpl)) {
          val.errors.push(`${sc.id || sc.from}: unknown template "${effTpl}" in theme "${themePack.theme.id}"`);
          continue;
        }
        const opening = sc === ep.scenes[0] && sc.opening?.card?.precomposed !== true ? sc.opening : null;
        const card = opening?.card;
        const auditChrome = themePack.theme.id === 'framed-ip' && project.orientation === 'portrait' && ep.frameChrome !== false && sc === ep.scenes[0];
        if (!effTpl && !opening && !auditChrome) continue;
        const sampleTs = [...new Set([
          Number((sc.from + Math.min(0.6, (sc.to - sc.from) * 0.25)).toFixed(2)),
          scenePeakTime(sc, project.fps),
          ...(opening?.titlePlate ? [Number(Math.min(1, (sc.to - sc.from) * 0.5).toFixed(3))] : []),
          ...(card ? [Number(((card.from + card.to) / 2).toFixed(3))] : []),
        ])];
        for (const t of sampleTs) {
          const res = await page.evaluate(ts => window.__qaAudit(ts), t);
          if (res.issues.length) {
            qaIssues.push(...res.issues);
          }
        }
      }
      if (qaIssues.length) {
        const first = qaIssues[0];
        const [png] = await snapshotProject(project.projectDir, [first.t], join(epDir, '.cache-sheet', 'audit'));
        execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', png, '-frames:v', '1', '-q:v', '2', join(epDir, 'qa-audit.jpg')]);
      }
    } finally {
      await browser.close();
    }
  }

  return {
    ok: val.errors.length === 0 && qaIssues.length === 0,
    errors: val.errors,
    warnings: val.warnings,
    qaIssues,
    stats: val.stats,
  };
}

export async function buildContactSheet(episodePath, outPath) {
  return buildPreview(episodePath, outPath);
}

// With no sheet destination, capture only the two opening review frames.
async function buildPreview(episodePath, outPath, at = null) {
  const absEp = resolve(episodePath);
  const epDir = dirname(absEp);
  const plan = readEpisodeForComposition(absEp);
  const episode = applyImageEdits(plan);
  const videoPath = resolveRel(epDir, episode.video);
  if (!videoPath || !existsSync(videoPath)) throw new Error(`Video not found: ${episode.video}`);

  const frameHash = outPath ? null : openingFrameHash(plan, epDir);
  const cacheDir = join(epDir, '.cache-sheet');
  const project = readEpisodeStage(absEp, join(cacheDir, 'review'));
  const { projectDir, episode: ep, vid, canvas, layout, orientation, subtitlePreset, focusGeometries, themePack } = project;
  const { width: W, height: H } = canvas;
  const effSubBase = resolveSubtitlePreset(subtitlePreset, { width: W, height: H });
  const isHoriz = isHorizontalOrientation(orientation);
  const sourceCues = loadOrBuildSubtitles(ep, epDir, { orientation, subtitlePreset });
  const kept = activeCutRanges(ep.scenes, sourceCues, project.duration, project.fps);
  const cues = sliceCuesByScenes(
    sourceCues.filter(cue => cue.omitted !== true),
    ep.scenes,
    { baseYRatio: effSubBase?.yRatio || 0.722, isLandscape: isHoriz },
  );
  const camPip = isHoriz
    ? resolveCameraPip(ep, { srcW: vid.w, srcH: vid.h, outW: W, outH: H, layout })
    : null;
  const wantFaceProbe = !episode.videoPrecomposed && orientation === 'portrait' && shouldProbePortraitFace(ep, themePack);
  const faceBox = wantFaceProbe ? resolvePortraitFaceBox(videoPath, vid.duration, cacheDir) : null;

  let samples;
  if (at !== null) {
    const duration = Math.min(project.duration, vid.duration);
    if (!Number.isFinite(at) || at < 0 || at >= duration) throw new Error('预览时间超出素材范围');
    const t = Math.floor(at * project.fps + 1e-7) / project.fps;
    if (kept && !kept.some(range => range.start <= t && t < range.end)) {
      throw new Error('此处已剪掉，可在保留的口播处预览成片画面');
    }
    const sc = episode.scenes.find(scene => scene.from <= t && t < scene.to)
      || { from: 0, to: duration, mode: 'speaker' };
    samples = [{ sc, t }];
  } else if (outPath) {
    samples = episode.scenes.filter(sc => !sc.omitted).flatMap(sc => {
      const peak = scenePeakTime(sc, project.fps);
      if (!kept) return [{ sc, t: peak }];
      // Pick the retained frame closest to the original scene sample.
      const candidates = [];
      for (const range of kept) {
        const first = Math.ceil(Math.max(sc.from, range.start) * project.fps - 1e-7);
        const last = Math.ceil(Math.min(sc.to, range.end) * project.fps - 1e-7) - 1;
        if (first <= last) candidates.push(Math.max(first, Math.min(last, Math.round(peak * project.fps))) / project.fps);
      }
      if (!candidates.length) return [];
      const t = candidates.reduce((best, next) => Math.abs(next - peak) < Math.abs(best - peak) ? next : best);
      return [{ sc, t }];
    });
    if (!samples.length) throw new Error('没有可制作联系表的保留镜头');
  } else {
    samples = openingFrameSpecs(episode).map(spec => {
      const fps = episode.fps || vid.fps || canvas.fps;
      // At a cut, take the final output frame of the requested second.
      const t = spec.second ? (Math.ceil(spec.second * fps) - 1) / fps : spec.at;
      const sc = episode.scenes.find(scene => scene.from <= t && t < scene.to);
      if (!sc || t >= vid.duration) throw new Error(`${spec.label}缺少可供审核的画面`);
      return { sc, t, previewSpec: spec };
    });
  }
  const previewSamples = [];
  const bakedStills = [];
  for (const [i, { sc, t }] of samples.entries()) {
    if (ep.videoPrecomposed === true) {
      const still = join(cacheDir, `baked_${i}.png`);
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', String(t), '-i', videoPath,
        '-map', '0:v:0', '-frames:v', '1', still]);
      bakedStills.push(still);
      continue;
    }
    const scId = sc.id || `scene#${episode.scenes.indexOf(sc) + 1}`;
    const rawJpg = join(cacheDir, `raw_${String(i + 1).padStart(2, '0')}.jpg`);

    let bgUrl = null;
    let fgCutoutUrl = null;
    let fgCutoutRect = null;
    let pipUrl = null;
    let cameraPipUrl = null;

    if (isHoriz) {
      if (sc.mode !== 'broll-full') {
        const geo = focusGeometries[scId] || resolveFocusGeometry(sc, {
          srcW: vid.w,
          srcH: vid.h,
          outW: W,
          outH: H,
          layout,
          hasCameraPip: Boolean(camPip && sc.keepPip !== false),
        });
        extractLandscapeFrameJpg(videoPath, t, rawJpg, { outW: W, outH: H, geo });
        bgUrl = copyAsset(projectDir, rawJpg);
        if (needsDepthCutout(sc) && process.platform === 'darwin') {
          const fgPng = join(cacheDir, `depthfg_${String(i + 1).padStart(2, '0')}.png`);
          cutoutFrame(rawJpg, fgPng, { quality: 'accurate', width: W, height: H });
          fgCutoutUrl = copyAsset(projectDir, fgPng);
          fgCutoutRect = { x: 0, y: 0, w: W, h: H, radius: 0 };
        }
      }
      if (camPip && sc.keepPip !== false) {
        const camJpg = join(cacheDir, `campip_${String(i + 1).padStart(2, '0')}.jpg`);
        extractCameraPipFrameJpg(videoPath, t, camJpg, camPip);
        cameraPipUrl = copyAsset(projectDir, camJpg);
      }
    } else {
      extractPortraitFrameJpg(videoPath, t, rawJpg, {
        episode: ep, scene: sc, themePack, vid, outW: W, outH: H, layout, faceBox, cacheDir, sampleIdx: i + 1, epDir,
      });
      bgUrl = copyAsset(projectDir, rawJpg);
      if (needsDepthCutout(sc) && process.platform === 'darwin') {
        const place = resolvePortraitScenePlacement(sc, {
          episode: ep, themePack, srcW: vid.w, srcH: vid.h, outW: W, outH: H, layout, faceBox,
        });
        const { crop, dest } = place;
        const beautyMode = resolveBeautyMode(ep, themePack);
        const bChain = buildPortraitBeautyFilter(beautyMode, `dfgp${i}`, dest.w);
        const fgSrcJpg = join(cacheDir, `depthfg_src_${String(i + 1).padStart(2, '0')}.jpg`);
        const vf = `crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},scale=${dest.w}:${dest.h}:flags=lanczos,setsar=1${bChain ? ',' + bChain : ''}`;
        execFileSync('ffmpeg', [
          '-y', '-loglevel', 'error', '-ss', String(t), '-i', videoPath,
          '-frames:v', '1', '-vf', vf, '-q:v', '2', fgSrcJpg,
        ]);
        const fgPng = join(cacheDir, `depthfg_${String(i + 1).padStart(2, '0')}.png`);
        cutoutFrame(fgSrcJpg, fgPng, { quality: 'accurate', width: dest.w, height: dest.h });
        fgCutoutUrl = copyAsset(projectDir, fgPng);
        fgCutoutRect = {
          x: dest.x, y: dest.y, w: dest.w, h: dest.h,
          radius: dest.radius || 0,
          bottomClear: (ep.frameChrome === false || place.kind !== 'window') ? 0 : 60,
        };
      }
      if (sc.mode === 'broll-pip') {
        const pipRawJpg = join(cacheDir, `pip_src_${String(i + 1).padStart(2, '0')}.jpg`);
        extractFrameJpg(videoPath, t, pipRawJpg, { width: W, height: H });
        const pipPng = join(cacheDir, `pip_${String(i + 1).padStart(2, '0')}.png`);
        cutoutFrame(pipRawJpg, pipPng, { quality: 'accurate', width: 454, height: 808 });
        pipUrl = copyAsset(projectDir, pipPng);
      }
    }

    const cue = subtitleAtTime(cues, t);
    const effSub = resolveSubtitlePreset(subtitlePreset, { width: W, height: H });
    const cueYRatio = cue ? subtitleYRatioForCue(ep.scenes, cue, effSub?.yRatio || 0.722, { isLandscape: isHoriz }) : null;
    previewSamples.push({ t, preview: {
      bgUrl, fgCutoutUrl, fgCutoutRect, pipUrl, cameraPipUrl, cameraPipDest: camPip?.dest,
      subtitleHtml: cue ? formatSubtitleHtml(cue.text) : '',
      hideSubtitle: subtitleHiddenAtTime(ep.scenes, t),
      subtitleTopPx: cueYRatio !== null ? Math.round(H * cueYRatio) : undefined,
      isLight: lightModeAtTime(ep.scenes, t),
    } });
  }

  if (!bakedStills.length) await writeEpisodeStage(project, previewSamples);
  if (!bakedStills.length && frameHash && !episode.scenes[0]?.opening?.card?.precomposed) {
    const chromium = await loadChromium();
    const browser = await chromium.launch({
      headless: true,
      ...(existsSync(CHROME_PATH) ? { executablePath: CHROME_PATH } : {}),
    });
    try {
      const { page } = await openAuditStage(browser, project);
      for (const { t, previewSpec } of samples) {
        const audit = await page.evaluate(ts => window.__qaAudit(ts), t);
        if (audit.issues.length) throw new Error(`${previewSpec.label}审核帧排版异常：${JSON.stringify(audit.issues)}`);
      }
    } finally {
      await browser.close();
    }
  }
  const stills = bakedStills.length ? bakedStills : await snapshotProject(projectDir, samples.map(s => s.t), join(cacheDir, 'stills'));
  if (at !== null) {
    mkdirSync(dirname(resolve(outPath)), { recursive: true });
    copyFileSync(stills[0], outPath);
    return { outPath: resolve(outPath), time: samples[0].t };
  }
  const sheetDir = join(cacheDir, 'sheet');
  const cards = [];
  for (const [i, { sc, t, previewSpec }] of samples.entries()) {
    const shotPng = stills[i];
    if (previewSpec) {
      copyFileSync(shotPng, join(epDir, previewSpec.file));
      frameHash.update(readFileSync(shotPng));
      continue;
    }
    cards.push({
      index: i + 1,
      id: sc.id || `S${String(i + 1).padStart(2, '0')}`,
      mode: sc.mode,
      pip: sc.pip || (camPip && sc.keepPip !== false ? 'cam' : null),
      template: sc.template || (sc.mode === 'screen-focus' ? 'screenFocus' : 'pure-speaker'),
      from: sc.from,
      to: sc.to,
      t,
      imgUrl: copyAsset(sheetDir, shotPng),
    });
  }

  if (frameHash) {
    writeFileSync(join(epDir, openingFrameStamp), frameHash.digest('hex'));
    return;
  }
  const isLandscape = isHorizontalOrientation(orientation);
  const cols = isLandscape
    ? (cards.length <= 4 ? 2 : 3)
    : (cards.length <= 6 ? 3 : 4);
  const rows = Math.ceil(cards.length / cols);
  const tileW = isLandscape ? 640 : 420;
  const tileH = Math.round(tileW * H / W);
  const pad = 28;
  const capH = 74;
  const headerH = 128;
  const sheetW = cols * tileW + (cols + 1) * pad;
  const sheetH = headerH + rows * (tileH + capH) + (rows + 1) * pad;

  const modeColor = m => ({
    'speaker': '#4B5563',
    'chapter-lead': '#7C4A1F',
    'screen-focus': '#9E3A26',
    'broll-pip': '#B53B27',
    'broll-full': '#255F41',
  }[m] || '#333');

  const htmlText = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const gridHtml = cards.map(c => `
    <div class="tile">
      <img src="${c.imgUrl}" />
      <div class="cap">
        <div class="row1">
          <span class="num">#${String(c.index).padStart(2, '0')} ${htmlText(c.id)}</span>
          <span class="pill" style="background:${modeColor(c.mode)}">${htmlText(c.mode)}${c.pip ? '·' + htmlText(c.pip) : ''}</span>
        </div>
        <div class="row2">${c.from.toFixed(1)}s–${c.to.toFixed(1)}s (@${c.t.toFixed(1)}s) · ${htmlText(c.template)}</div>
      </div>
    </div>
  `).join('');

  const sheetHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
    ${collectFontsCss(sheetDir)}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    #stage { width:${sheetW}px; height:${sheetH}px; background:#191714; color:#F5EFE6; font-family:'Noto Sans CJK SC','PingFang SC',sans-serif; padding:24px ${pad}px; }
    .top { display:flex; flex-direction:column; gap:8px; margin-bottom:22px; border-bottom:1px solid #3A342C; padding-bottom:16px; }
    .top h1 { font-size:34px; font-weight:700; }
    .top .meta { font-family:'Maple Mono NF CN',monospace; font-size:20px; color:#C4B8A5; }
    .grid { display:grid; grid-template-columns:repeat(${cols}, ${tileW}px); gap:${pad}px; }
    .tile { background:#24201C; border-radius:12px; overflow:hidden; border:1px solid #3C352C; }
    .tile img { display:block; width:${tileW}px; height:${tileH}px; object-fit:cover; }
    .cap { height:${capH}px; padding:10px 14px; display:flex; flex-direction:column; justify-content:center; gap:6px; }
    .row1 { display:flex; align-items:center; justify-content:space-between; }
    .num { font-family:'Maple Mono NF CN',monospace; font-size:19px; font-weight:700; color:#FFF9EB; }
    .pill { font-family:'Maple Mono NF CN',monospace; font-size:15px; font-weight:700; color:#FFF; padding:3px 10px; border-radius:99px; }
    .row2 { font-family:'Maple Mono NF CN',monospace; font-size:15px; color:#BEB3A1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  </style></head><body><div id="stage">
    <div class="top">
      <h1>Gate 2 Contact Sheet · ${htmlText(episode.title || 'Episode')}</h1>
      <div class="meta">theme:${htmlText(themePack.theme.id)} · ${orientation} (${W}x${H}) · ${cards.length} scenes · sub:${htmlText(subtitlePreset.name)}</div>
    </div>
    <div class="grid">${gridHtml}</div>
  </div></body></html>`;
  const absOut = resolve(outPath);
  mkdirSync(dirname(absOut), { recursive: true });
  await stillFromHtml(sheetDir, { width: sheetW, height: sheetH, html: sheetHtml }, absOut);
  return { outPath: absOut, scenes: cards.length, orientation };
}

function applyAudioCuts(args, ranges) {
  const filter = cutAudioFilter(ranges);
  const index = args.indexOf('-af');
  if (index >= 0) args[index + 1] += ',' + filter;
  else args.push('-af', filter);
  const codec = args.indexOf('-c:a');
  if (codec >= 0 && args[codec + 1] === 'copy') args.splice(codec, 2, '-c:a', 'aac', '-b:a', '192k');
}

export async function renderEpisode(episodePath, outPath, { alphaOut = null, skipCheck = false, cutoutQuality = 'accurate', reuseBroll = false, dryAudio = false, remuxVideo = false, remuxFrom = null } = {}) {
  const absEp = resolve(episodePath);
  const epDir = dirname(absEp);
  const plan = readEpisodeForComposition(absEp);
  requireOpeningApproval(plan, epDir);
  const episode = applyImageEdits(plan);
  const videoPath = resolveRel(epDir, episode.video);
  if (!videoPath || !existsSync(videoPath)) throw new Error(`Video not found: ${episode.video}`);

  const isSameFile = (a, b) => {
    try {
      if (realpathSync(a) === realpathSync(b)) return true;
      const sa = statSync(a);
      const sb = statSync(b);
      return sa.dev === sb.dev && sa.ino === sb.ino;
    } catch {
      return resolve(a) === resolve(b);
    }
  };

  const absOut = resolve(outPath);
  const srtPath = join(dirname(absOut), parse(absOut).name + '.srt');
  if (isSameFile(absOut, srtPath) || isSameFile(absOut, videoPath) || isSameFile(absOut, absEp) ||
      (episode.dryVideo && isSameFile(absOut, resolveRel(epDir, episode.dryVideo)))) {
    throw new Error('请为成片指定独立的输出文件名');
  }
  const replacesVideo = existsSync(absOut);
  if (!replacesVideo && existsSync(srtPath)) {
    throw new Error(`已有同名字幕 ${srtPath}，请选择新的成片文件名。`);
  }

  if (!skipCheck) {
    const chk = await checkEpisode(absEp, { dryAudio });
    if (!chk.ok) throw new Error(`QA check failed: ${JSON.stringify({ errors: chk.errors, qaIssues: chk.qaIssues }, null, 2)}`);
  }

  const runId = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const workDir = join(epDir, '.cache-render');
  mkdirSync(workDir, { recursive: true });
  const isRemuxMode = Boolean(remuxVideo || remuxFrom || episode.videoPrecomposed === true);
  const isolatedProjectDir = (!isRemuxMode && !reuseBroll && !alphaOut)
    ? join(workDir, `hf-proj-${runId}`)
    : undefined;
  let subMov = null;
  let isolatedBrollMov = null;
  let audioMixResult = null;
  const renderTmp = join(dirname(absOut), `.render-${runId}.mp4`);

  try {
  const project = await buildEpisodeProject(absEp, isolatedProjectDir);
  const { projectDir, vid, themePack, orientation, layout, episode: ep, focusGeometries,
    canvas: { width: W, height: H }, fps: FPS, duration: DUR, subtitlePreset } = project;
  const sourceCues = loadOrBuildSubtitles(episode, epDir, { orientation, subtitlePreset });
  const cuts = activeCutRanges(episode.scenes, sourceCues, DUR, FPS);
  const outputDuration = cuts ? cuts.reduce((sum, r) => sum + r.end - r.start, 0) : DUR;
  const totalFrames = Math.ceil(outputDuration * FPS - 1e-7);
  const isHoriz = isHorizontalOrientation(orientation);
  const camPip = isHoriz
    ? resolveCameraPip(ep, { srcW: vid.w, srcH: vid.h, outW: W, outH: H, layout })
    : null;

  // 1. Subtitles (.json + .srt + ProRes 4444 alpha .mov)
  const cues = sourceCues.filter(cue => cue.omitted !== true);
  mkdirSync(dirname(absOut), { recursive: true });
  const outputCues = cuts ? retimeCues(cues, cuts) : cues;
  const writeSidecar = () => {
    // Replace a link in the deliverable folder rather than writing through it.
    if (outputCues.length) {
      const temp = srtPath + '.' + runId + '.tmp';
      try {
        writeFileSync(temp, formatSrt(outputCues));
        renameSync(temp, srtPath);
      } finally { rmSync(temp, { force: true }); }
    } else if (replacesVideo) {
      rmSync(srtPath, { force: true });
    }
  };

  // Fast lossless video-copy audio remux path: keeps composited video stream while mixing from dry speech source
  if (isRemuxMode) {
    const dryVoicePath = episode.dryVideo ? resolveRel(epDir, episode.dryVideo) : videoPath;
    if (episode.dryVideo && (!dryVoicePath || !existsSync(dryVoicePath))) {
      throw new Error(`dryVideo not found: ${episode.dryVideo}`);
    }
    const dryVidInfo = dryVoicePath === videoPath ? vid : probeVideo(dryVoicePath);
    let remuxSrcPath = null;
    if (remuxFrom) {
      remuxSrcPath = existsSync(resolve(remuxFrom)) ? resolve(remuxFrom) : resolve(epDir, remuxFrom);
      if (!existsSync(remuxSrcPath)) throw new Error(`--remux-from video not found: ${remuxFrom}`);
    } else if (typeof remuxVideo === 'string' && remuxVideo.trim()) {
      remuxSrcPath = existsSync(resolve(remuxVideo)) ? resolve(remuxVideo) : resolve(epDir, remuxVideo);
      if (!existsSync(remuxSrcPath)) throw new Error(`--remux-video source not found: ${remuxVideo}`);
    } else if (episode.videoPrecomposed === true) {
      remuxSrcPath = videoPath;
    } else if (existsSync(absOut) && !isSameFile(absOut, videoPath) && !isSameFile(absOut, dryVoicePath)) {
      remuxSrcPath = absOut;
    } else {
      throw new Error(`--remux-video requires an existing composited video at "${outPath}", --remux-from <composited.mp4>, or episode.videoPrecomposed=true`);
    }
    if ((isSameFile(remuxSrcPath, dryVoicePath) || isSameFile(remuxSrcPath, videoPath)) && episode.videoPrecomposed !== true) {
      throw new Error(`--remux-video/--remux-from source "${remuxSrcPath}" cannot be the raw dry voice clip unless episode.videoPrecomposed=true`);
    }

    const muxTarget = join(dirname(absOut), `.remux-${runId}.mp4`);
    try {
      if (!dryAudio && shouldMixEpisodeAudio(episode, themePack.theme, orientation, epDir)) {
        audioMixResult = renderEpisodeAudioMix({
          episode: plan,
          videoPath: dryVoicePath,
          hasSourceAudio: Boolean(dryVidInfo.audio),
          duration: DUR,
          themeJson: themePack.theme,
          orientation,
          epDir,
          workDir,
        });
      }
      const muxArgs = ['-y', '-loglevel', 'error', '-i', remuxSrcPath];
      if (audioMixResult?.masterWav) {
        muxArgs.push('-i', audioMixResult.masterWav, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000');
      } else {
        const loudnessStats = dryVidInfo.audio ? measureAudioLoudness(dryVoicePath, DUR, workDir) : null;
        const af = dryVidInfo.audio ? buildAudioComfortFilter(ep, themePack, loudnessStats) : null;
        const voiceArgs = af
          ? ['-af', af, '-c:a', 'aac', '-b:a', '192k']
          : (dryVidInfo.audio === 'aac' ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k']);
        if (remuxSrcPath === dryVoicePath) {
          muxArgs.push('-map', '0:v:0', '-map', '0:a?', '-c:v', 'copy', ...voiceArgs);
        } else {
          muxArgs.push('-i', dryVoicePath, '-map', '0:v:0', '-map', '1:a?', '-c:v', 'copy', ...voiceArgs);
        }
      }
      if (cuts) {
        if (probeVideo(remuxSrcPath).duration < DUR - 1 / FPS) throw new Error('剪段后重混需要指定完整时长的 --remux-from 底片');
        muxArgs.splice(muxArgs.indexOf('-c:v'), 2, '-vf', cutVideoFilter(cuts, FPS), ...resolveVideoEncodeArgs(ep, { width: W, height: H, fps: FPS }));
        if (audioMixResult?.masterWav || dryVidInfo.audio) applyAudioCuts(muxArgs, cuts);
      }
      muxArgs.push('-movflags', '+faststart', '-t', String(outputDuration), muxTarget);
      execFileSync('ffmpeg', muxArgs, { stdio: 'inherit' });
      renameSync(muxTarget, absOut);
      writeSidecar();
      return {
        outPath: absOut,
        srtPath: outputCues.length ? srtPath : null,
        orientation,
        totalFrames,
        projectDir,
        reused: false,
        pipClips: 0,
        cameraPip: Boolean(camPip),
        remuxedVideo: true,
        remuxSource: remuxSrcPath,
        audio: audioMixResult ? {
          mode: 'mixed',
          bgmId: audioMixResult.plan.bgmId,
          useBedStem: audioMixResult.plan.useBedStem,
          sfxCount: audioMixResult.plan.sfxCount,
          targetLufs: audioMixResult.plan.targetLufs,
          integratedLufs: audioMixResult.stats.integratedLufs,
          truePeakDb: audioMixResult.stats.truePeakDb,
        } : {
          mode: 'dry-audio',
        },
      };
    } finally {
      rmSync(muxTarget, { force: true });
    }
  }
  subMov = join(workDir, `subtitles-${runId}.mov`);
  isolatedBrollMov = alphaOut ? null : join(workDir, `broll_alpha-${runId}.mov`);
  if (cues.length) {
    await renderSubtitleLayer({
      videoPath,
      cues,
      preset: subtitlePreset,
      outPath: subMov,
      scenes: episode.scenes,
      fps: FPS,
      duration: DUR,
      width: W,
      height: H,
    });
  }

  // 2. Portrait cutout PiP clips for broll-pip scenes (skipped automatically in landscape / 0% broll-pip!)
  const pipScenes = orientation === 'portrait'
    ? episode.scenes.filter(sc => sc.mode === 'broll-pip' && (sc.pip === 'left' || sc.pip === 'right'))
    : [];
  const pipClips = [];
  if (pipScenes.length) {
    const pipW = Math.round(W * layout.pip.left.w);
    const pipH = Math.round(pipW * 16 / 9);
    for (const sc of pipScenes) {
      const key = `${sc.id || 'pip'}_${sc.from.toFixed(2)}_${sc.to.toFixed(2)}_${cutoutQuality}_stab2.mov`.replace(/[^a-zA-Z0-9_.-]/g, '_');
      const clipMov = join(workDir, key);
      if (!existsSync(clipMov)) {
        await cutoutClipToMov(videoPath, sc.from, sc.to, clipMov, {
          fps: FPS,
          width: pipW,
          height: pipH,
          quality: cutoutQuality,
        });
      }
      const spec = layout.pip[sc.pip];
      const x = Math.round(W * spec.x);
      const y = Math.round(H - pipH + (spec.bottomBleedPx || 36));
      pipClips.push({ sc, mov: clipMov, x, y });
    }
  }

  // 3. HyperFrames exports the same timed stage that Studio previews.
  const sharedBrollMov = join(workDir, 'broll_alpha.mov');
  const fingerprint = createHash('sha256').update(readFileSync(join(projectDir, 'index.html')))
    .update(String(FPS)).update(episode.openingApproval?.reviewId || 'no-opening').digest('hex');
  const fpBrollMov = join(workDir, `broll_alpha.${fingerprint.slice(0, 12)}.mov`);
  const stamp = (alphaOut ? resolve(alphaOut) : sharedBrollMov) + '.opening-review';
  const legacyCachedOk = !alphaOut && existsSync(sharedBrollMov) && existsSync(stamp)
    && readFileSync(stamp, 'utf8') === fingerprint;
  const cachedBrollSrc = alphaOut
    ? (existsSync(resolve(alphaOut)) && existsSync(stamp) && readFileSync(stamp, 'utf8') === fingerprint ? resolve(alphaOut) : null)
    : (existsSync(fpBrollMov) ? fpBrollMov : (legacyCachedOk ? sharedBrollMov : null));
  const reused = Boolean(reuseBroll && cachedBrollSrc);
  const brollMov = reused ? cachedBrollSrc : (alphaOut ? resolve(alphaOut) : isolatedBrollMov);
  mkdirSync(dirname(brollMov), { recursive: true });
  if (!reused) {
    await renderProject(projectDir, brollMov, { fps: FPS, format: 'mov' });
  }
  const camPipAssets = camPip ? await ensureCameraPipAssets(workDir, camPip.dest, themePack.theme.palette) : null;

  // 4. Final ffmpeg composite
  const ffInputs = ['-i', videoPath, '-i', brollMov];
  const filterParts = [];
  let curLabel = 'v1';
  let nextInputIdx = 2;

  if (isHoriz) {
    const { baseParts, pipEnable } = buildLandscapeFilterParts({
      episode: ep,
      dur: DUR,
      fps: FPS,
      srcW: vid.w,
      srcH: vid.h,
      outW: W,
      outH: H,
      layout,
      palette: themePack.theme.palette,
      focusGeometries,
      camPip,
    });
    filterParts.push(...baseParts);
    filterParts.push(`[v0][1:v]overlay=0:0:format=auto:eof_action=pass[v1]`);

    if (process.platform === 'darwin') {
      const segs = quantizeSegmentFrames(buildLandscapeTimeline(ep.scenes, DUR), FPS);
      const depthSegs = segs.filter(seg => needsDepthCutout(seg.scene));
      if (depthSegs.length) {
        const videoSt = statSync(videoPath);
        const videoSig = createHash('sha256')
          .update(`${videoPath}|${videoSt.size}|${videoSt.mtimeMs}|${FPS}`)
          .digest('hex')
          .slice(0, 12);
        const defaultBg = ffHexColor(ep.matteColor || '#FFFFFF');
        for (let di = 0; di < depthSegs.length; di++) {
          const seg = depthSegs[di];
          const sc = seg.scene;
          const scId = sc.id || `scene#${ep.scenes.indexOf(sc) + 1}`;
          const geo = focusGeometries[scId] || null;
          const keyBase = buildHorizontalDepthCacheKey({
            videoSig,
            startFrame: seg.startFrame,
            endFrame: seg.endFrame,
            outW: W,
            outH: H,
            geo,
            defaultBg,
            cutoutQuality,
          });
          const fgMov = join(workDir, `${keyBase}.mov`);
          if (!existsSync(fgMov)) {
            const fgSrcMp4 = join(workDir, `${keyBase}.${process.pid}_src.mp4`);
            const fgTmpMov = join(workDir, `${keyBase}.${process.pid}.tmp.mov`);
            const fgFilterParts = [
              `[0:v]fps=${FPS},trim=start=${seg.qFromStr}:end=${seg.qToStr},setpts=PTS-STARTPTS[dfgraw]`,
            ];
            if (geo?.hasCrop) {
              fgFilterParts.push(...buildHorizontalFocusFilterParts({
                inLabel: 'dfgraw',
                outLabel: 'vout',
                segDur: seg.qDur,
                fps: FPS,
                srcW: vid.w,
                srcH: vid.h,
                outW: W,
                outH: H,
                geo,
                defaultBg,
                idPrefix: 'dfgz_',
                outputFormat: null,
              }));
            } else {
              fgFilterParts.push(
                `[dfgraw]scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${defaultBg},setsar=1[vout]`
              );
            }
            execFileSync('ffmpeg', [
              '-y', '-loglevel', 'error',
              '-i', videoPath,
              '-an', '-r', String(FPS),
              '-filter_complex', fgFilterParts.join(';'),
              '-map', '[vout]',
              '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p',
              fgSrcMp4,
            ]);
            await cutoutClipToMov(fgSrcMp4, 0, Math.max(1 / FPS, seg.qDur), fgTmpMov, {
              fps: FPS,
              width: W,
              height: H,
              quality: cutoutQuality,
            });
            renameSync(fgTmpMov, fgMov);
            rmSync(fgSrcMp4, { force: true });
          }
          const movIdx = nextInputIdx++;
          ffInputs.push('-itsoffset', seg.qFrom.toFixed(6), '-i', fgMov);
          let fgStreamLabel = `${movIdx}:v`;
          const redRes = buildDepthRedactionFilterParts(fgStreamLabel, geo?.redactions || [], `hdfgr${di}`);
          if (redRes.parts.length) {
            filterParts.push(...redRes.parts);
            fgStreamLabel = redRes.outLabel;
          }
          const outLabel = `vdfg${di}`;
          filterParts.push(
            `[${curLabel}][${fgStreamLabel}]overlay=0:0:format=auto:eof_action=pass:enable='between(n,${seg.startFrame},${seg.endFrame - 1})'[${outLabel}]`
          );
          curLabel = outLabel;
        }
      }
    }

    if (camPip && camPipAssets && pipEnable) {
      const backIdx = nextInputIdx++;
      const maskIdx = nextInputIdx++;
      ffInputs.push('-i', camPipAssets.backPng);
      ffInputs.push('-i', camPipAssets.maskPng);
      const { source, dest } = camPip;
      const backX = Math.round(dest.x - camPipAssets.pad);
      const backY = Math.round(dest.y - camPipAssets.pad);
      const enableClause = pipEnable === '1' ? '' : `:enable='${pipEnable}'`;
      filterParts.push(
        `[0:v]trim=start=0:end=${DUR.toFixed(4)},setpts=PTS-STARTPTS,fps=${FPS},crop=${source.w}:${source.h}:${source.x}:${source.y},scale=${dest.w}:${dest.h}:flags=lanczos,format=rgba[campip_raw]`,
        `[${maskIdx}:v]format=gray[campip_mask]`,
        `[campip_raw][campip_mask]alphamerge=eof_action=repeat[campip_round]`,
        `[${curLabel}][${backIdx}:v]overlay=${backX}:${backY}:format=auto:eof_action=repeat${enableClause}[v_camback]`,
        `[v_camback][campip_round]overlay=${dest.x}:${dest.y}:format=auto:eof_action=pass${enableClause}[v_cam]`
      );
      curLabel = 'v_cam';
    }
  } else {
    const wantFaceProbe = shouldProbePortraitFace(ep, themePack);
    const faceBox = wantFaceProbe ? resolvePortraitFaceBox(videoPath, DUR, workDir) : null;
    const bokehMap = {};
    const bgAtmMap = {};
    const depthFgClips = [];
    if (process.platform === 'darwin') {
      const beautyMode = resolveBeautyMode(ep, themePack);
      const videoSt = statSync(videoPath);
      const videoSig = createHash('sha256')
        .update(`${videoPath}|${videoSt.size}|${videoSt.mtimeMs}|${FPS}`)
        .digest('hex')
        .slice(0, 12);
      const segs = quantizeSegmentFrames(buildLandscapeTimeline(ep.scenes, DUR), FPS);
      for (let i = 0; i < segs.length; i++) {
        const seg = segs[i];
        const sc = seg.scene;
        if (!sc || sc.mode === 'broll-full') continue;
        const bgCfg = resolvePortraitBackgroundConfig(ep, sc, themePack);
        const wantDepth = needsDepthCutout(sc);
        if (!bgCfg.enabled && !wantDepth) continue;
        const place = resolvePortraitScenePlacement(sc, {
          episode: ep, themePack, srcW: vid.w, srcH: vid.h, outW: W, outH: H, layout, faceBox,
        });
        const wantBokeh = Boolean(bgCfg.enabled && place.allowBokeh);
        if (!wantBokeh && !wantDepth) continue;
        const { crop, dest } = place;
        const keyBase = `bokeh_${videoSig}_${i}_${seg.startFrame}_${seg.endFrame}_${crop.x}_${crop.y}_${crop.w}_${crop.h}_${dest.w}x${dest.h}_${beautyMode}_${cutoutQuality}`.replace(/[^a-zA-Z0-9_.-]/g, '_');
        const bokehFgMov = join(workDir, `${keyBase}.mov`);
        if (!existsSync(bokehFgMov)) {
          const bokehSrcMp4 = join(workDir, `${keyBase}.${process.pid}_src.mp4`);
          const bokehTmpMov = join(workDir, `${keyBase}.${process.pid}.tmp.mov`);
          const bChain = buildPortraitBeautyFilter(beautyMode, `bks${i}`, dest.w);
          const vf = `fps=${FPS},trim=start=${seg.qFromStr}:end=${seg.qToStr},setpts=PTS-STARTPTS,crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},scale=${dest.w}:${dest.h}:flags=lanczos,setsar=1${bChain ? ',' + bChain : ''}`;
          execFileSync('ffmpeg', [
            '-y', '-loglevel', 'error',
            '-i', videoPath,
            '-an', '-r', String(FPS),
            '-filter_complex', `[0:v]${vf}[vout]`,
            '-map', '[vout]',
            '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p',
            bokehSrcMp4,
          ]);
          await cutoutClipToMov(bokehSrcMp4, 0, Math.max(1 / FPS, seg.qDur), bokehTmpMov, {
            fps: FPS,
            width: dest.w,
            height: dest.h,
            quality: cutoutQuality,
          });
          renameSync(bokehTmpMov, bokehFgMov);
          rmSync(bokehSrcMp4, { force: true });
        }
        if (wantBokeh) {
          ffInputs.push('-i', bokehFgMov);
          bokehMap[i] = nextInputIdx++;
          const atmPng = ensureBgAtmospherePng(workDir, dest.w, dest.h, bgCfg.style);
          ffInputs.push('-i', atmPng);
          bgAtmMap[i] = nextInputIdx++;
        }
        if (wantDepth) {
          depthFgClips.push({
            startFrame: seg.startFrame,
            endFrame: seg.endFrame,
            qFrom: seg.qFrom,
            mov: bokehFgMov,
            dest,
            placeKind: place.kind,
          });
        }
      }
    }
    const clipMap = {};
    const clipInputCache = new Map();
    const clipSegs = quantizeSegmentFrames(buildLandscapeTimeline(ep.scenes, DUR), FPS);
    for (let ci = 0; ci < clipSegs.length; ci++) {
      const sc = clipSegs[ci].scene;
      if (sc?.template === 'splitStage' && sc?.clip?.src) {
        const clipPath = resolveRel(epDir, sc.clip.src);
        if (!clipPath || !existsSync(clipPath)) {
          throw new Error(`Clip not found for scene ${sc.id || ci}: ${sc.clip.src}`);
        }
        let info = clipInputCache.get(clipPath);
        if (!info) {
          const probed = probeVideo(clipPath);
          const inputIdx = nextInputIdx++;
          ffInputs.push('-i', clipPath);
          info = { inputIdx, clipW: probed.w, clipH: probed.h };
          clipInputCache.set(clipPath, info);
        }
        clipMap[ci] = { ...info, clip: sc.clip };
      }
    }
    const { baseParts } = buildPortraitFilterParts({
      episode: ep,
      themePack,
      dur: DUR,
      fps: FPS,
      srcW: vid.w,
      srcH: vid.h,
      outW: W,
      outH: H,
      layout,
      faceBox,
      bokehMap,
      bgAtmMap,
      clipMap,
    });
    filterParts.push(
      ...baseParts,
      `[v0][1:v]overlay=0:0:format=auto:eof_action=pass[v1]`
    );
    for (let di = 0; di < depthFgClips.length; di++) {
      const dfg = depthFgClips[di];
      const movIdx = nextInputIdx++;
      ffInputs.push('-itsoffset', dfg.qFrom.toFixed(6), '-i', dfg.mov);
      const outLabel = `vpdfg${di}`;
      const maskRadius = Math.max(0, Math.round(dfg.dest.radius || 0));
      const bottomClear = (ep.frameChrome === false || dfg.placeKind !== 'window') ? 0 : 60;
      const enableExpr = `between(n,${dfg.startFrame},${dfg.endFrame - 1})`;
      if (maskRadius > 0 || bottomClear > 0) {
        const maskPng = ensureRoundedMaskPng(workDir, dfg.dest.w, dfg.dest.h, maskRadius, bottomClear);
        const maskIdx = nextInputIdx++;
        ffInputs.push('-i', maskPng);
        filterParts.push(
          `[${movIdx}:v]format=rgba,split[dfgrgb${di}][dfgasrc${di}]`,
          `[dfgasrc${di}]alphaextract[dfga${di}]`,
          `[${maskIdx}:v]format=gray[dfgm${di}]`,
          `[dfga${di}][dfgm${di}]blend=all_mode=multiply:eof_action=repeat[dfgma${di}]`,
          `[dfgrgb${di}][dfgma${di}]alphamerge[dfgclip${di}]`,
          `[${curLabel}][dfgclip${di}]overlay=${dfg.dest.x}:${dfg.dest.y}:format=auto:eof_action=pass:enable='${enableExpr}'[${outLabel}]`
        );
      } else {
        filterParts.push(
          `[${curLabel}][${movIdx}:v]overlay=${dfg.dest.x}:${dfg.dest.y}:format=auto:eof_action=pass:enable='${enableExpr}'[${outLabel}]`
        );
      }
      curLabel = outLabel;
    }
    for (let i = 0; i < pipClips.length; i++) {
      const p = pipClips[i];
      ffInputs.push('-itsoffset', String(p.sc.from), '-i', p.mov);
      const outLabel = `vp${i}`;
      filterParts.push(
        `[${curLabel}][${nextInputIdx}:v]overlay=${p.x}:${p.y}:format=auto:eof_action=pass:enable='between(t,${p.sc.from.toFixed(3)},${p.sc.to.toFixed(3)})'[${outLabel}]`
      );
      curLabel = outLabel;
      nextInputIdx++;
    }
  }

  if (cues.length && existsSync(subMov)) {
    ffInputs.push('-i', subMov);
    filterParts.push(`[${curLabel}][${nextInputIdx}:v]overlay=0:0:format=auto:eof_action=pass[vsub]`);
    curLabel = 'vsub';
    nextInputIdx++;
  }

  const videoFinish = cuts ? cutVideoFilter(cuts, FPS) + ',scale=out_color_matrix=bt709:out_range=tv,format=yuv420p' : 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p';
  filterParts.push(`[${curLabel}]${videoFinish}[vfinal]`);

  // 5. Audio mix (Voice + sidechain-ducked BGM + editorial SFX -> two-pass linear loudnorm) unless --dry-audio
  if (!dryAudio && shouldMixEpisodeAudio(episode, themePack.theme, orientation, epDir)) {
    audioMixResult = renderEpisodeAudioMix({
      episode: plan,
      videoPath,
      hasSourceAudio: Boolean(vid.audio),
      duration: DUR,
      themeJson: themePack.theme,
      orientation,
      epDir,
      workDir,
    });
  }

  let audioArgs;
  if (audioMixResult?.masterWav) {
    const mixIdx = nextInputIdx++;
    ffInputs.push('-i', audioMixResult.masterWav);
    audioArgs = ['-map', `${mixIdx}:a:0`, '-c:a', 'aac', '-b:a', '256k', '-ar', '48000'];
  } else {
    const loudnessStats = vid.audio ? measureAudioLoudness(videoPath, DUR, workDir) : null;
    const af = vid.audio ? buildAudioComfortFilter(ep, themePack, loudnessStats) : null;
    audioArgs = af
      ? ['-map', '0:a:0?', '-af', af, '-c:a', 'aac', '-b:a', '192k']
      : ['-map', '0:a:0?', ...(vid.audio === 'aac' ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k'])];
  }

    if (cuts && (audioMixResult?.masterWav || vid.audio)) applyAudioCuts(audioArgs, cuts);
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      ...ffInputs,
      '-filter_complex', filterParts.join(';'),
      '-map', '[vfinal]',
      ...resolveVideoEncodeArgs(ep, { width: W, height: H, fps: FPS }),
      ...audioArgs,
      '-movflags', '+faststart',
      '-t', String(outputDuration),
      renderTmp,
    ], { stdio: 'inherit' });
    renameSync(renderTmp, absOut);
    writeSidecar();
    if (isolatedBrollMov && !reused && existsSync(isolatedBrollMov)) {
      // Publish content-addressed cache atomically first, then update shared alias for --reuse-broll / tests
      const tmpFp = `${fpBrollMov}.tmp.${runId}`;
      try {
        try {
          linkSync(isolatedBrollMov, fpBrollMov);
        } catch {
          if (!existsSync(fpBrollMov)) {
            copyFileSync(isolatedBrollMov, tmpFp);
            renameSync(tmpFp, fpBrollMov);
          }
        }
      } catch {} finally {
        try { rmSync(tmpFp, { force: true }); } catch {}
      }
      renameSync(isolatedBrollMov, sharedBrollMov);
    }
    if (!reused) {
      const tmpStamp = `${stamp}.tmp.${runId}`;
      writeFileSync(tmpStamp, fingerprint);
      renameSync(tmpStamp, stamp);
    }
    return {
      outPath: absOut,
      srtPath: outputCues.length ? srtPath : null,
      orientation,
      totalFrames,
      projectDir,
      reused,
      pipClips: pipClips.length,
      cameraPip: Boolean(camPip),
      audio: audioMixResult ? {
        mode: 'mixed',
        bgmId: audioMixResult.plan.bgmId,
        useBedStem: audioMixResult.plan.useBedStem,
        sfxCount: audioMixResult.plan.sfxCount,
        targetLufs: audioMixResult.plan.targetLufs,
        integratedLufs: audioMixResult.stats.integratedLufs,
        truePeakDb: audioMixResult.stats.truePeakDb,
      } : {
        mode: 'dry-audio',
      },
    };
  } finally {
    rmSync(renderTmp, { force: true });
    if (subMov) rmSync(subMov, { force: true });
    if (isolatedBrollMov) rmSync(isolatedBrollMov, { force: true });
    if (isolatedProjectDir) rmSync(isolatedProjectDir, { recursive: true, force: true });
    if (audioMixResult?.mixDir) rmSync(audioMixResult.mixDir, { recursive: true, force: true });
  }
}

async function main() {
  const args = process.argv.slice(2);
  const episodeArg = args.find(a => !a.startsWith('--'));
  const has = flag => args.includes(flag);
  const opt = flag => {
    const i = args.indexOf(flag);
    return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
  };

  if (!episodeArg) {
    console.error('usage:\n  node compose.mjs <episode.json> --project [directory]\n  node compose.mjs <episode.json> --check\n  node compose.mjs <episode.json> --opening-frames\n  node compose.mjs <episode.json> --opening-review\n  node compose.mjs <episode.json> --sheet <out.jpg>\n  node compose.mjs <episode.json> --frame <out.png> --at <seconds>\n  node compose.mjs <episode.json> --audio-preview <out.mp3|out.wav>\n  node compose.mjs <episode.json> --render <final.mp4> [--dry-audio] [--remux-video] [--alpha broll.mov] [--skip-check]');
    process.exit(1);
  }

  if (has('--frame')) {
    if (!opt('--frame') || !opt('--at')) throw new Error('Use --frame <out.png> --at <source seconds>');
    console.log(JSON.stringify(await buildPreview(episodeArg, resolve(opt('--frame')), Number(opt('--at')))));
    return;
  }
  if (has('--opening-frames')) {
    await buildPreview(episodeArg);
    return;
  }
  if (has('--opening-review')) {
    const path = resolve(episodeArg);
    console.log(JSON.stringify(openingReview(readEpisodeForComposition(path), dirname(path)), null, 2));
    return;
  }

  if (has('--project')) {
    const { projectDir } = await buildEpisodeProject(episodeArg, opt('--project'));
    console.log(projectDir);
    return;
  }

  if (has('--check')) {
    const res = await checkEpisode(episodeArg, { dryAudio: has('--dry-audio') });
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exit(1);
    return;
  }

  if (has('--sheet')) {
    const out = opt('--sheet') || join(dirname(resolve(episodeArg)), 'gate2-sheet.jpg');
    const t0 = Date.now();
    const res = await buildContactSheet(episodeArg, out);
    console.log(`contact sheet (${res.scenes} scenes, ${res.orientation}) in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${res.outPath}`);
    return;
  }

  if (has('--audio-preview')) {
    const absEp = resolve(episodeArg);
    const epDir = dirname(absEp);
    const episode = JSON.parse(readFileSync(absEp, 'utf8'));
    const orientation = resolveOrientation(episode) || 'portrait';
    const themePack = loadTheme(resolveDefaultThemeId(episode, orientation));
    const videoPath = resolveRel(epDir, episode.video);
    if (!videoPath || !existsSync(videoPath)) throw new Error(`Video not found: ${episode.video}`);
    const vid = probeVideo(videoPath);
    const dur = episode.duration || vid.duration;
    const voicePath = episode.videoPrecomposed && episode.dryVideo ? resolveRel(epDir, episode.dryVideo) : videoPath;
    const voiceInfo = voicePath === videoPath ? vid : probeVideo(voicePath);
    const workDir = join(epDir, '.cache-audio-preview');
    const res = renderEpisodeAudioMix({
      episode,
      videoPath: voicePath,
      hasSourceAudio: Boolean(voiceInfo.audio),
      duration: dur,
      themeJson: themePack.theme,
      orientation,
      epDir,
      workDir,
    });
    const out = resolve(opt('--audio-preview') || join(epDir, 'audio-preview.mp3'));
    const wav = out.toLowerCase().endsWith('.wav');
    mkdirSync(dirname(out), { recursive: true });
    try {
      if (!res?.masterWav && !voiceInfo.audio) throw new Error('源素材没有音轨，且工程未配置混音');
      const filters = [];
      if (!res?.masterWav) {
        const comfort = buildAudioComfortFilter(episode, themePack, measureAudioLoudness(voicePath, dur, workDir));
        if (comfort) filters.push(comfort);
      }
      const cues = loadOrBuildSubtitles(episode, epDir, { orientation });
      const ranges = activeCutRanges(episode.scenes, cues, dur, episode.fps || vid.fps);
      if (ranges) filters.push(cutAudioFilter(ranges));
      if (res?.masterWav && !filters.length && wav) copyFileSync(res.masterWav, out);
      else execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', res?.masterWav || voicePath, '-map', '0:a:0',
        ...(filters.length ? ['-af', filters.join(',')] : []),
        '-t', String(dur), ...(wav ? ['-c:a', 'pcm_s16le'] : ['-c:a', 'libmp3lame', '-q:a', '2']), out]);
    } finally {
      if (res?.mixDir) rmSync(res.mixDir, { recursive: true, force: true });
    }
    if (!res) {
      console.log(JSON.stringify({ mode: 'dry-audio', outPath: out }));
      return;
    }
    console.log(JSON.stringify({
      outPath: out,
      bgmId: res.plan.bgmId,
      useBedStem: res.plan.useBedStem,
      bgmEnterAt: res.plan.bgmEnterAt,
      muteRanges: res.plan.muteRanges,
      sfxCount: res.plan.sfxCount,
      events: res.plan.events.map(e => ({ at: e.at, id: e.id, reason: e.reason, gainDb: e.gainDb })),
      stats: res.stats,
    }, null, 2));
    return;
  }

  if (has('--render')) {
    const out = opt('--render') || defaultRenderOutputPath(episodeArg, JSON.parse(readFileSync(resolve(episodeArg), 'utf8')));
    const t0 = Date.now();
    const res = await renderEpisode(episodeArg, out, {
      alphaOut: opt('--alpha'),
      skipCheck: has('--skip-check'),
      cutoutQuality: opt('--cutout-quality') || 'accurate',
      reuseBroll: has('--reuse-broll'),
      dryAudio: has('--dry-audio'),
      remuxVideo: has('--remux-video'),
      remuxFrom: opt('--remux-from'),
    });
    const audioTag = res.audio?.mode === 'mixed' ? `, audio=${res.audio.bgmId || 'sfx-only'}(${res.audio.integratedLufs}LUFS,${res.audio.sfxCount}sfx)` : ', audio=dry';
    console.log(`rendered ${res.totalFrames} frames (${res.orientation}, ${res.reused ? 'cached' : 'HyperFrames'} B-roll, ${res.pipClips} cutout PiP, cameraPip=${res.cameraPip}${audioTag}) in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${res.outPath}`);
    return;
  }

  console.error('Specify one of --project [directory], --check, --opening-frames, --opening-review, --sheet <out.jpg>, --audio-preview <out.mp3>, or --render <final.mp4>');
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}

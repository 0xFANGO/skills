// Geometry for the editable monitor comes from the same placement functions as
// the MP4. Keep both possible source crops available before an edit is saved.
import { join, resolve } from 'node:path';
import {
  computeFocusGeometries, isHorizontalOrientation, resolveCameraPip, resolveFocusGeometry,
  resolvePortraitFaceBox, resolvePortraitScenePlacement, resolveThemeLayout, shouldProbePortraitFace,
} from './compose.mjs';
import { applyImageEdits } from './image-layers.mjs';
import { lightModeAtTime, resolveSubtitlePreset, subtitleHiddenAtTime, subtitleYRatioForCue } from './subtitles.mjs';

export function buildLivePreview({ episode, theme, orientation, video, duration, dir, imageLayers, themeAssets, preset, config, bgmTrack, mediaUrl }) {
  if (!video) return null;
  const { canvas: layoutCanvas, layout } = resolveThemeLayout(theme, orientation, episode);
  const canvas = episode.videoPrecomposed
    ? { ...layoutCanvas, width: video.w, height: video.h } : layoutCanvas;
  const geometry = { srcW: video.w, srcH: video.h, outW: canvas.width, outH: canvas.height, layout };
  const horizontal = isHorizontalOrientation(orientation);
  const themePack = { theme };
  const faceBox = !horizontal && shouldProbePortraitFace(episode, themePack)
    ? resolvePortraitFaceBox(resolve(dir, episode.video), duration, join(dir, '.cache-render'), { cachedOnly: true }) : null;
  const focusGeometries = computeFocusGeometries(episode, geometry);
  const fullScreen = horizontal ? resolveFocusGeometry(null, geometry) : null;
  const source = { x: 0, y: 0, w: video.w, h: video.h };
  const frame = { x: 0, y: 0, w: canvas.width, h: canvas.height };
  const cameraPip = horizontal ? resolveCameraPip(episode, geometry) : null;
  const baseY = resolveSubtitlePreset(preset, canvas)?.yRatio ?? 0.722;
  function placement(scene, index) {
    const t = (scene.from + scene.to) / 2;
    const focus = focusGeometries[scene.id || 'scene#' + (index + 1)];
    let place;
    if (episode.videoPrecomposed) place = { crop: source, dest: frame, kind: 'full' };
    else if (!horizontal) place = resolvePortraitScenePlacement(scene, { ...geometry, episode, themePack, faceBox });
    else {
      const fitted = focus?.hasCrop ? focus : fullScreen;
      place = { crop: fitted.crop, dest: fitted.dest, bgHex: focus?.bg ?? episode.matteColor ?? '#FFFFFF', kind: 'window' };
    }
    return { ...place, subtitle: {
      hidden: episode.videoPrecomposed === true || subtitleHiddenAtTime([scene], t),
      yRatio: subtitleYRatioForCue([scene], { start: scene.from, end: scene.to }, baseY, { isLandscape: horizontal }),
      light: lightModeAtTime([scene], t),
    } };
  }
  const slots = new Map();
  for (const layer of imageLayers) {
    if (layer.sceneIndex < 0) continue;
    if (!slots.has(layer.sceneIndex)) slots.set(layer.sceneIndex, []);
    slots.get(layer.sceneIndex).push(layer.slot);
  }
  const placements = episode.scenes.map((scene, i) => {
    const normal = placement(scene, i);
    const hiddenImages = slots.get(i);
    const hidden = hiddenImages && applyImageEdits({ scenes: [{ ...scene, hiddenImages }] }).scenes[0];
    return {
      normal,
      withoutImage: hidden ? placement(hidden, i) : normal,
      clipUrl: scene.clip?.src ? mediaUrl(resolve(dir, scene.clip.src), 'clip') : null,
    };
  });
  const bgmMix = {
    gain: 10 ** (config.bgmUnderVoiceDb / 20),
    baseFrom: config.bgmEnterAt, from: config.bgmEnterAt, to: duration, offset: config.bgmEnterAt,
    fadeIn: config.bgmFadeInSec, fadeOut: config.bgmFadeOutSec,
    muteRanges: config.muteRanges,
  };
  const bgm = bgmTrack ? {
    ...bgmMix, ...episode.bgmTiming, id: bgmTrack.id, title: bgmTrack.title,
    url: mediaUrl(bgmTrack.file, 'audio'), assetDuration: bgmTrack.assetDuration, loop: true,
  } : null;
  const dryVoiceUrl = episode.videoPrecomposed && episode.dryVideo
    ? mediaUrl(resolve(dir, episode.dryVideo), 'voice') : null;
  return { canvas, layout, orientation, theme, themeAssets, sourceSize: { width: video.w, height: video.h },
    duration, placements, cameraPip, focusGeometries, subtitlePreset: preset, bgm, bgmMix, dryVoiceUrl };
}

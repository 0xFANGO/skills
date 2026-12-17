// The monitor uses the same DOM stage as frame inspection and export. The
// source video supplies the moving picture and the source-time playback clock.
import { draftEffects, draftMusic } from '/audio-picker.js';
import { applyImageEdits, mapSceneImages } from '/preview/image-layers.mjs';

const frame = document.getElementById('liveStage');
const picture = document.getElementById('picture');
const camera = document.getElementById('cameraCrop');
const video = document.getElementById('video');
const clip = document.getElementById('liveClip');
const clipBox = document.getElementById('liveClipBox');
const captionButton = document.getElementById('cc');
const stage = document.getElementById('stage');
let active = false;
let project;
let options;
let draft;
let initKey;
let generation = 0;
let ready = false;
let stageFailed = false;
const status = document.getElementById('previewStatus');
let lastTime = 0;
let selectedLayer = null;
let sourceSize;
let pictureKey;
let episode = {};
let audioBeds = [];
let soundEvents = [];
let priorMix;
let sourceVolume;
let audioContext;
const gainNodes = new WeakMap();
const tracks = new Map();

function resize() {
  if (!active || !options) return;
  const { width, height } = options.canvas;
  const scale = Math.min(stage.clientWidth / width, stage.clientHeight / height);
  picture.style.width = width * scale + 'px';
  picture.style.height = height * scale + 'px';
  frame.style.width = width + 'px';
  frame.style.height = height + 'px';
  frame.style.transform = 'scale(' + scale + ')';
  frame.contentDocument?.documentElement?.style.setProperty('--selection-width', 2 / scale + 'px');
}
new ResizeObserver(resize).observe(stage);

const stageDocument = new Promise((resolve) => {
  const loaded = () => {
    if (typeof frame.contentWindow.initStage !== 'function') return;
    frame.removeEventListener('load', loaded);
    resolve(frame.contentWindow);
  };
  frame.addEventListener('load', loaded);
  frame.src = '/preview/stage.html';
});
async function sourceText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('无法载入预览模板');
  return response.text();
}
let scripts;

function updateDraft() {
  const src = draft.episode;
  const byScene = new Map();
  for (const layer of project.imageLayers || []) {
    if (!layer.thumbnailUrl) continue;
    if (!byScene.has(layer.sceneIndex)) byScene.set(layer.sceneIndex, new Map());
    byScene.get(layer.sceneIndex).set(layer.slot, layer.thumbnailUrl);
  }
  const mapped = { ...src, themeAssets: { ...options.themeAssets }, scenes: src.scenes.map((scene, i) =>
    mapSceneImages(scene, (value, slot) => byScene.get(i)?.get(slot) || '')
  ) };
  for (const slot of ['sticker', 'avatar']) {
    if (src.hiddenImages?.includes(slot) || src[slot] === false) mapped.themeAssets[slot + 'Url'] = '';
    else if (byScene.get(-1)?.has(slot)) mapped.themeAssets[slot + 'Url'] = byScene.get(-1).get(slot);
  }
  // initStage retains this object. Replacing its properties updates the
  // existing stage synchronously without navigating the iframe or reloading fonts.
  for (const key of Object.keys(episode)) delete episode[key];
  Object.assign(episode, applyImageEdits(mapped));
  const omitted = new Set(src.omittedSfx || []);
  soundEvents = draftEffects(project, src).filter((s) => s.url && !omitted.has(s.key));
  audioBeds = [];
  const bgm = draftMusic(project, src);
  if (bgm?.url) audioBeds.push({ ...bgm, key: 'bgm' });
  if (options.dryVoiceUrl) audioBeds.push({ key: 'voice', url: options.dryVoiceUrl, from: 0, gain: 1 });
  else if (!project.hasAudio && priorMix) {
    audioBeds.push({ key: 'prepared-voice', url: priorMix.url, from: 0, to: options.duration, gain: 1, outputTime: priorMix.outputTime });
  }
  pictureKey = null;
}

export function prepareLive(p, d) {
  project = p;
  options = p.livePreview;
  draft = d;
  if (!options) return;
  sourceSize = options.sourceSize;
  const key = JSON.stringify([options.canvas, options.layout, options.orientation, options.subtitlePreset, options.duration, options.focusGeometries]);
  if (key === initKey) return;
  initKey = key;
  const request = ++generation;
  ready = false;
  stageFailed = false;
  updateDraft();
  scripts ||= Promise.all([sourceText('/preview/scenes.js'), sourceText('/preview/opening-card.js')]);
  Promise.all([stageDocument, scripts]).then(async ([win, [scenesJs, openingScenesJs]]) => {
    if (request !== generation) return;
    await win.initStage({ ...options, themeJson: options.theme, episode, scenesJs, openingScenesJs });
    if (request !== generation) return;
    const css = win.document.createElement('style');
    css.textContent = `
      [data-image-slot], #preview-sub [data-layer] { pointer-events: auto; }
      [data-selected-layer] { outline: var(--selection-width, 6px) solid #326ac7 !important;
        outline-offset: calc(-1 * var(--selection-width, 6px)); }
      #preview-sub [data-selected-layer] { outline-offset: var(--selection-width, 6px); }
    `;
    win.document.getElementById('editor-selection-style')?.remove();
    css.id = 'editor-selection-style';
    win.document.head.append(css);
    ready = true;
    if (active) drawLive(lastTime);
  }).catch(error => {
    if (request === generation) {
      stageFailed = true;
      if (active) drawLive(lastTime);
      console.warn('实时预览模板加载失败', error);
    }
  });
}

export function setLive(enabled, p, d, fallbackMix) {
  priorMix = fallbackMix;
  prepareLive(p, d);
  enabled = Boolean(enabled && options);
  if (!enabled && !active) return;
  active = enabled;
  // In a precomposed source the video stream can carry yesterday's entire mix.
  // Its separate dry voice is the only voice that belongs to the editable mix.
  if (active && options.dryVoiceUrl && sourceVolume === undefined) {
    sourceVolume = video.volume;
    video.volume = 0;
  } else if ((!active || !options.dryVoiceUrl) && sourceVolume !== undefined) {
    video.volume = sourceVolume;
    sourceVolume = undefined;
  }
  picture.classList.toggle('editing-live', active);
  if (active) {
    updateDraft();
    resize();
    drawLive(lastTime);
  } else {
    frame.hidden = true;
    status.hidden = true;
    for (const track of tracks.values()) track.pause();
    clip.pause();
    clipBox.hidden = true;
    camera.removeAttribute('style');
    video.removeAttribute('style');
    picture.style.removeProperty('width');
    picture.style.removeProperty('height');
    picture.style.removeProperty('background');
    pictureKey = null;
  }
}

function viewportPlacement(place, index) {
  const { width, height } = options.canvas;
  const size = sourceSize || { width: video.videoWidth, height: video.videoHeight };
  if (!size.width || !size.height) return;
  const dest = place?.dest || { x: 0, y: 0, w: width, h: height };
  const crop = place?.crop || { x: 0, y: 0, w: size.width, h: size.height };
  const percent = (n, extent) => 100 * n / extent + '%';
  const key = [index, dest.x, dest.y, dest.w, dest.h, crop.x, crop.y, crop.w, crop.h, place?.bgHex, place?.kind].join(',');
  if (pictureKey === key) return;
  pictureKey = key;
  Object.assign(camera.style, {
    left: percent(dest.x, width), top: percent(dest.y, height),
    width: percent(dest.w, width), height: percent(dest.h, height),
    transform: place?.kind === 'tilted' ? 'rotate(' + place.angleDeg + 'deg)' : '',
    filter: place?.kind === 'blurred' ? 'blur(3px)' : '',
  });
  Object.assign(video.style, {
    left: percent(-crop.x, crop.w), top: percent(-crop.y, crop.h),
    width: percent(size.width, crop.w), height: percent(size.height, crop.h),
  });
  picture.style.background = place?.bgHex || '#141415';
}

function unlockAudio() {
  if (!options) return;
  if (!window.AudioContext) return;
  audioContext ||= new AudioContext();
  if (audioContext.state === 'suspended') void audioContext.resume().catch(() => {});
}
document.addEventListener('click', unlockAudio, true);
document.addEventListener('keydown', unlockAudio, true);

function trackFor(key, url) {
  let audio = tracks.get(key);
  if (!audio) {
    audio = new Audio();
    audio.preload = 'auto';
    tracks.set(key, audio);
  }
  if (audioContext && !gainNodes.has(audio)) {
    const source = audioContext.createMediaElementSource(audio);
    const gain = audioContext.createGain();
    source.connect(gain);
    gain.connect(audioContext.destination);
    gainNodes.set(audio, gain);
  }
  if (audio.getAttribute('src') !== url) audio.src = url;
  return audio;
}

function syncAudio(time) {
  const playing = !video.paused && !video.seeking && !video.ended;
  const sounding = new Set();
  for (const s of [...audioBeds, ...soundEvents]) {
    const from = s.from || 0, to = s.to ?? options.duration;
    // Preload nearby cues while paused or before their attack, including very short transients.
    if (time <= to && time >= from - 1) trackFor(s.key, s.url);
    if (!playing || time < from || time >= to) continue;
    const audio = trackFor(s.key, s.url);
    let offset = s.outputTime ? s.outputTime(time) : (s.offset ?? 0) + time - from;
    const sourceLength = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : s.assetDuration;
    if (sourceLength > 0) {
      if (s.loop) offset %= sourceLength;
      else if (offset >= sourceLength) continue;
    }
    sounding.add(s.key);
    if (audio.paused || Math.abs(audio.currentTime - offset) > 0.13) audio.currentTime = offset;
    let gain = s.gain ?? 1;
    if (s.fadeIn > 0) gain *= Math.min(1, (time - from) / s.fadeIn);
    if (s.fadeOut > 0) gain *= Math.min(1, (to - time) / s.fadeOut);
    if (s.muteRanges?.some(range => time >= range.from && time < range.to)) gain = 0;
    const volume = sourceVolume ?? video.volume;
    const output = gainNodes.get(audio);
    if (output) {
      output.gain.value = gain * volume;
      audio.volume = 1;
    } else audio.volume = Math.max(0, Math.min(1, gain * volume));
    audio.muted = video.muted;
    audio.playbackRate = video.playbackRate;
    audio.loop = !!s.loop;
    if (audio.paused) void audio.play().catch(() => {});
  }
  for (const [key, track] of tracks) if (!sounding.has(key) && !track.paused) track.pause();
}

function syncClip(scene, placement, time) {
  const url = placement?.clipUrl;
  const rect = placement?.clipDest || placement?.splitGeo?.mediaRect || placement?.splitGeo?.upper;
  if (!url || !rect || !scene?.clip) {
    clipBox.hidden = true;
    clip.pause();
    return;
  }
  if (clip.getAttribute('src') !== url) clip.src = url;
  clipBox.hidden = false;
  const { width, height } = options.canvas;
  Object.assign(clipBox.style, {
    left: 100 * rect.x / width + '%', top: 100 * rect.y / height + '%',
    width: 100 * rect.w / width + '%', height: 100 * rect.h / height + '%',
  });
  const target = Math.max(0, (scene.clip.from || 0) + time - scene.from);
  if (Math.abs(clip.currentTime - target) > (video.paused ? 0.01 : 0.12)) clip.currentTime = target;
  if (video.paused) clip.pause(); else if (clip.paused) void clip.play().catch(() => {});
}

function drawCameraPip(scene) {
  const pip = options.cameraPip;
  if (!pip) return;
  const wrap = frame.contentDocument.getElementById('preview-camera-pip');
  if (scene?.keepPip === false || video.readyState < 2) {
    wrap.style.display = 'none';
    return;
  }
  let canvas = wrap.querySelector('canvas');
  if (!canvas) {
    canvas = frame.contentDocument.createElement('canvas');
    wrap.querySelector('img').hidden = true;
    wrap.querySelector('img').style.display = 'none';
    wrap.append(canvas);
  }
  const { source, dest } = pip;
  if (canvas.width !== dest.w || canvas.height !== dest.h) {
    canvas.width = dest.w;
    canvas.height = dest.h;
  }
  Object.assign(wrap.style, {
    display: 'block', left: dest.x + 'px', top: dest.y + 'px',
    width: dest.w + 'px', height: dest.h + 'px', borderRadius: (dest.radius ?? 12) + 'px',
  });
  // Fill the inset with a centered, uniformly scaled part of the source crop.
  const scale = Math.max(dest.w / source.w, dest.h / source.h);
  const w = dest.w / scale, h = dest.h / scale;
  canvas.getContext('2d').drawImage(video, source.x + (source.w - w) / 2, source.y + (source.h - h) / 2, w, h, 0, 0, dest.w, dest.h);
}

export function drawLive(time) {
  if (!active) return;
  lastTime = time;
  const t = Math.min(time, Math.max(0, options.duration - 0.001));
  const index = episode.scenes.findIndex(sc => t >= sc.from && t < sc.to);
  const scene = episode.scenes[index];
  const placement = options.placements?.[index];
  const changedTemplate = scene?.template !== draft.episode.scenes[index]?.template;
  const place = changedTemplate ? placement?.withoutImage : placement?.normal;
  viewportPlacement(place, index);
  syncClip(scene, placement?.clipUrl ? { ...place, clipUrl: placement.clipUrl } : null, t);
  syncAudio(time);
  frame.hidden = !ready || !!episode.videoPrecomposed;
  status.hidden = ready || !!episode.videoPrecomposed;
  if (!status.hidden) status.textContent = stageFailed ? '实时画面载入失败，请刷新重试' : '正在载入实时画面…';
  if (frame.hidden) return;
  paintStage(t, index, place);
  drawCameraPip(scene);
}

export function setLiveSelection(key) {
  selectedLayer = key;
}

// The template identifies each painted image slot. This keeps repeated uses of
// the same file distinct and uses the browser's actual animated and clipped hit areas.
function paintStage(t, index, place) {
  const cueIndex = draft.subtitles.findIndex(c => !c.omitted && t >= c.start && t < c.end);
  const sub = place?.subtitle;
  const text = draft.subtitles[cueIndex]?.text || '';
  const html = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  frame.contentWindow.seek(t, {
    subtitleHtml: html && '<span data-layer="subtitle:' + cueIndex + '">' + html + '</span>',
    hideSubtitle: sub?.hidden || captionButton.getAttribute('aria-pressed') !== 'true',
    subtitleTopPx: sub?.yRatio != null ? sub.yRatio * options.canvas.height : undefined,
    isLight: sub?.light,
  });
  const stageDoc = frame.contentDocument;
  for (const img of stageDoc.querySelectorAll('#layer [data-image-slot]')) {
    const slot = img.dataset.imageSlot;
    const global = slot === 'sticker' || (slot === 'avatar' && !episode.scenes[index]?.avatar);
    img.dataset.layer = 'image:' + (global ? -1 : index) + ':' + slot;
  }
  if (selectedLayer) {
    stageDoc.querySelector('[data-layer="' + CSS.escape(selectedLayer) + '"]')?.setAttribute('data-selected-layer', '');
  }
}

export function layerAtPoint(clientX, clientY, time) {
  if (!ready || !options || episode.videoPrecomposed) return null;
  const { width, height } = options.canvas;
  const bounds = (active ? frame : video).getBoundingClientRect();
  const scale = Math.min(bounds.width / width, bounds.height / height);
  if (!scale) return null;
  const x = (clientX - bounds.left - (bounds.width - width * scale) / 2) / scale;
  const y = (clientY - bounds.top - (bounds.height - height * scale) / 2) / scale;
  if (x < 0 || y < 0 || x >= width || y >= height) return null;
  const wasHidden = frame.hidden;
  try {
    if (wasHidden) {
      // Hit-test the editable stage even when the visible video is a saved export.
      updateDraft();
      frame.style.width = width + 'px';
      frame.style.height = height + 'px';
      frame.hidden = false;
      const t = Math.min(time, Math.max(0, options.duration - 0.001));
      const i = episode.scenes.findIndex(scene => t >= scene.from && t < scene.to);
      const placement = options.placements?.[i];
      const normal = episode.scenes[i]?.template === draft.episode.scenes[i]?.template;
      paintStage(t, i, normal ? placement?.normal : placement?.withoutImage);
    }
    return frame.contentDocument.elementsFromPoint(x, y)
      .find(node => node.dataset?.layer && node.checkVisibility?.({ opacityProperty: true }) !== false)?.dataset.layer || null;
  } finally {
    frame.hidden = wasHidden;
  }
}

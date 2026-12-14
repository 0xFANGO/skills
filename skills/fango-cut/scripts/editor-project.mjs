// The browser edits the same episode that compose renders. Source media and references
// are selected when the local server starts and stay outside the browser's write API.
import { createHash, randomUUID } from 'node:crypto';
import {
  closeSync, existsSync, openSync, readFileSync, realpathSync, renameSync,
  statSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual as equal } from 'node:util';
import { listTemplates } from '../themes/framed-ip/scenes.js';
import { loadOrBuildSubtitles, loadTheme, resolveDefaultThemeId, resolveOrientation, resolveThemeLayout } from './compose.mjs';
import { isAudioTiming, sfxDuration, listSfxLayers, loadAudioCatalog, planSceneSfxEvents, resolveAudioConfig, resolveBgmSelection } from './audio-mix.mjs';
import { readProjectAudioLibrary, resolvePickerAudioConfig } from './editor-audio-library.mjs';
import { setEpisodeBgm } from './editor-audio.mjs';
import { buildLivePreview } from './editor-live-preview.mjs';
import { listImageLayers } from './image-layers.mjs';
import { expandHome } from './config.mjs';
import { openingFrameSpecs, openingFrameStamp } from './opening-qa.mjs';
import { activeCutRanges } from './edit-cuts.mjs';
import { loadPreset, probeVideo } from './subtitles.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
// A reopened editor must rebuild a movie if its compositor changed between sessions.
// Compute once from content so identical installations can reuse matching exports.
const rendererVersion = (() => {
  const digest = createHash('sha256');
  for (const file of [
    'compose.mjs', 'image-layers.mjs', 'edit-cuts.mjs', 'subtitles.mjs', 'audio-mix.mjs',
    'cutout.mjs', 'cutout.swift', 'fonts.mjs', 'hyperframes.mjs', '../templates/editorial-stage.html',
    '../templates/opening-card.js', '../templates/float-visual.css',
  ]) digest.update(file).update(readFileSync(new URL(file, import.meta.url)));
  return digest.digest('hex');
})();
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const templates = new Set(listTemplates());
const episodeFields = new Set(['title', 'coverTitle', 'palette', 'scenes', 'hiddenImages', 'omittedSfx', 'audio', 'sfxReplacements', 'bgmTiming', 'sfxTimings']);
const sceneText = ['title', 'note', 'topText', 'bottomText', 'caption', 'badge', 'arcText', 'chars', 'handle', 'cta', 'subnote', 'pill'];
const sceneFields = new Set([...sceneText, 'id', 'from', 'to', 'template', 'omitted', 'hiddenImages']);
const cueFields = new Set(['start', 'end', 'text', 'omitted']);
const lockedFields = (obj, editable) => Object.fromEntries(Object.entries(obj).filter(([key]) => !editable.has(key)));

function failure(message, status = 422) {
  return Object.assign(new Error(message), { status, statusCode: status });
}

function readEpisode(path) {
  const episode = JSON.parse(readFileSync(path, 'utf8'));
  if (!record(episode) || !Array.isArray(episode.scenes) || !episode.scenes.length || !episode.scenes.every(record)) {
    throw failure('工程需要至少一个有效镜头（episode.scenes）。');
  }
  return episode;
}

export async function resolveVideoPath(episodePath) {
  const { video } = readEpisode(episodePath);
  if (typeof video !== 'string' || !video) throw failure('工程尚未配置原片（episode.video）。', 404);
  return resolve(dirname(episodePath), video);
}

// Stat external media once per path; opening a long episode must not copy or hash
// the footage just to detect replacements. Inode and ctime also catch renames.
function fileVersion(path) {
  const file = statSync(path, { bigint: true, throwIfNoEntry: false });
  return file ? [path, file.dev, file.ino, file.size, file.mtimeNs, file.ctimeNs].join(':') : path + ':missing';
}

let lastVideo;
function inspectVideo(dir, file) {
  if (typeof file !== 'string' || !file) return null;
  const path = resolve(dir, file);
  if (!existsSync(path)) return null;
  const signature = fileVersion(path);
  if (lastVideo?.signature !== signature) lastVideo = { ...probeVideo(path), signature };
  return lastVideo;
}

let lastAudio;
function audioVersions(episode, dir, config, duration) {
  if (!config.enabled) return { versions: [], bgmTrack: null };
  const { events } = planSceneSfxEvents(episode, config, { duration });
  const ids = [...new Set(events.map(event => event.id))];
  if (!config.bgm && !ids.length) return { versions: [], bgmTrack: null };
  const catalogVersion = fileVersion(join(config.libraryDir, 'catalog.json'));
  const key = JSON.stringify([catalogVersion, dir, config, ids]);
  if (lastAudio?.key !== key || (lastAudio.bgmPath && lastAudio.bgmVersion !== fileVersion(lastAudio.bgmPath))) {
    // The mixer's BGM selector can verify the track checksum. Cache its path
    // selection, then restat just the chosen files on subsequent version checks.
    const files = new Set();
    let bgmTrack = null;
    let bgmPath = null;
    try {
      const catalog = loadAudioCatalog(config.libraryDir);
      const bgm = resolveBgmSelection(config, catalog, { epDir: dir });
      bgmPath = bgm.absPath;
      if (bgmPath) files.add(bgmPath);
      if (bgmPath && !bgm.error) {
        const { id, title } = bgm.entry;
        bgmTrack = { file: bgmPath, id, assetDuration: sfxDuration(bgmPath, {}, statSync(bgmPath)), title: title && title !== config.bgm ? title : basename(title || id) };
      }
      for (const id of ids) {
        const file = catalog?.sfxById.get(id)?.path;
        if (file) files.add(join(config.libraryDir, file));
      }
    } catch (err) {
      // A malformed catalog can still be repaired while the episode is open.
      // The catalog version above invalidates this result after that repair.
      if (!(err instanceof SyntaxError)) throw err;
    }
    lastAudio = { key, files, bgmTrack, bgmPath, bgmVersion: bgmPath && fileVersion(bgmPath) };
  }
  return { versions: [catalogVersion, ...Array.from(lastAudio.files, fileVersion)], bgmTrack: lastAudio.bgmTrack };
}

function mediaVersions(episode, dir, themeDir, theme) {
  const files = new Set();
  function add(path) {
    if (typeof path === 'string' && path) files.add(resolve(dir, path));
  }
  for (const field of ['dryVideo', 'subtitles', 'transcript', 'fixes']) add(episode[field]);
  const mascotVal = episode.mascot !== undefined ? episode.mascot : episode.sticker;
  if (mascotVal !== false) {
    add(typeof mascotVal === 'string' ? expandHome(mascotVal) : theme.assets?.sticker && join(themeDir, theme.assets.sticker));
  }
  if (episode.avatar !== false) {
    add(typeof episode.avatar === 'string' ? expandHome(episode.avatar) : theme.assets?.avatar && join(themeDir, theme.assets.avatar));
  }
  if (episode.scenes[0]?.opening) {
    add(openingFrameStamp);
    for (const frame of openingFrameSpecs(episode)) add(frame.file);
  }
  for (const scene of episode.scenes) {
    add(scene.clip?.src);
    // These are the file-backed image slots consumed by compose.resolveSceneAssets.
    const images = [scene.image, scene.avatar, scene.beforeImage, scene.afterImage, scene.preview?.image,
      scene.preview?.afterImage, scene.slip?.sticker,
      ...(Array.isArray(scene.images) ? scene.images : []),
      ...(Array.isArray(scene.items) ? scene.items.map(item => item?.image) : [])];
    for (const image of images) {
      if (typeof image === 'string' && !/^(data:|https?:)/.test(image)) {
        add(image.startsWith('file:') ? fileURLToPath(image) : image);
      }
    }
  }
  return Array.from(files, fileVersion);
}

const imageExtensions = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.svg']);

function themeImages(episode, theme, themeDir) {
  const images = {};
  const mascotVal = episode.mascot !== undefined ? episode.mascot : episode.sticker;
  if (mascotVal !== false) {
    const fallback = theme.assets?.sticker && join(themeDir, theme.assets.sticker);
    if (typeof mascotVal === 'string') images.sticker = mascotVal;
    else if (fallback && existsSync(fallback)) images.sticker = fallback;
  }
  if (episode.avatar !== false) {
    const fallback = theme.assets?.avatar && join(themeDir, theme.assets.avatar);
    if (typeof episode.avatar === 'string') images.avatar = episode.avatar;
    else if (fallback && existsSync(fallback)) images.avatar = fallback;
  }
  return images;
}

function projectImages(episode, theme, themeDir, duration) {
  return listImageLayers(episode, themeImages(episode, theme, themeDir), duration);
}

function thumbnail(source, dir) {
  if (/^https?:\/\//i.test(source) || /^data:image\/(png|jpeg|webp|gif|avif);base64,/i.test(source)) {
    return { url: source };
  }
  if (source.startsWith('data:')) return {};
  const path = source.startsWith('file:') ? fileURLToPath(source) : resolve(dir, expandHome(source));
  if (!imageExtensions.has(extname(path).toLowerCase())) return {};
  return { path, url: '/media/image/' + hash(fileVersion(path)) };
}

// Only serve files referenced by the current project. The URL carries no filesystem path.
export function resolveProjectImage(episodePath, url) {
  const episode = readEpisode(episodePath);
  const orientation = resolveOrientation(episode) || 'portrait';
  const { theme, themeDir } = loadTheme(resolveDefaultThemeId(episode, orientation));
  const branding = themeImages(episode, theme, themeDir);
  const sources = listImageLayers(episode, branding).map(layer => layer.source);
  for (const source of [...sources, ...Object.values(branding)]) {
    const image = thumbnail(source, dirname(episodePath));
    if (image.path && image.url === url) return image.path;
  }
  throw failure('这个工程没有这张图片。', 404);
}

const playableAudio = new Set(['.mp3', '.wav', '.flac', '.m4a', '.ogg', '.opus', '.aac', '.aif', '.aiff']);
const playableVideo = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv']);

export function resolvePreviewMedia(episodePath, url) {
  const files = new Map();
  const path = resolve(episodePath);
  const project = snapshot(path, files);
  let file = files.get(url);
  if (!file && savedHistory?.path === path && savedHistory.revision === project.revision) {
    const old = savedHistory.audio.find(entry => entry.track?.url === url)?.track;
    if (old && old.url === '/media/preview/' + hash('audio:' + fileVersion(old.file))) file = old.file;
  }
  if (!file) throw failure('此媒体不属于当前工程。', 404);
  return file;
}

function snapshot(path, mediaFiles) {
  const dir = dirname(path);
  const episode = readEpisode(path);
  const orientation = resolveOrientation(episode) || 'portrait';
  const { theme, themeDir, themeCss, scenesJs } = loadTheme(resolveDefaultThemeId(episode, orientation));
  const preset = loadPreset(episode.subtitlePreset || (episode.topWave && 's4-top-wave') || theme.subtitlePreset || 'f1-cream-round');
  const subtitles = loadOrBuildSubtitles(episode, dir, { orientation, subtitlePreset: preset });
  if (!Array.isArray(subtitles) || !subtitles.every(record)) throw failure('字幕数据需要 cues 数组。');
  const video = inspectVideo(dir, episode.video);
  const fps = episode.fps || video?.fps || resolveThemeLayout(theme, orientation).canvas.fps;
  const duration = episode.duration || video?.duration || Math.max(...episode.scenes.map(sc => sc.to));
  if (!Number.isFinite(duration) || duration <= 0) throw failure('无法确定工程时长。');
  const { config } = resolveAudioConfig(episode, theme, orientation, { epDir: dir });
  const branding = themeImages(episode, theme, themeDir);
  const themeAssets = Object.fromEntries(Object.entries(branding).map(([slot, source]) => [slot + 'Url', thumbnail(source, dir).url]));
  const imageLayers = listImageLayers(episode, branding, duration).map(({ source, ...layer }) => ({
    ...layer, thumbnailUrl: thumbnail(source, dir).url,
    filename: /^(data:|https?:)/i.test(source) ? undefined : basename(source),
  }));
  function mediaUrl(file, kind = 'audio') {
    const ext = extname(file).toLowerCase();
    if ((kind === 'audio' && !playableAudio.has(ext)) || (kind === 'clip' && !playableVideo.has(ext)) ||
        (kind === 'voice' && !playableAudio.has(ext) && !playableVideo.has(ext))) return null;
    const url = '/media/preview/' + hash(kind + ':' + fileVersion(file));
    mediaFiles?.set(url, file);
    return url;
  }
  const sfxLayers = listSfxLayers(episode, config, { duration, mediaUrl });
  const audio = audioVersions(episode, dir, config, duration);
  const previewConfig = config.enabled ? config : resolvePickerAudioConfig(episode, theme, orientation, dir);
  const livePreview = buildLivePreview({
    episode, theme, orientation, video, duration, dir, imageLayers, themeAssets, preset, config: previewConfig, bgmTrack: audio.bgmTrack, mediaUrl,
  });
  let bgm = livePreview?.bgm ?? null;
  if (!bgm && audio.bgmTrack) {
    const { id, title, file, assetDuration } = audio.bgmTrack;
    const baseFrom = previewConfig.bgmEnterAt;
    bgm = { id, title, url: mediaUrl(file), assetDuration, baseFrom, from: baseFrom, to: duration, offset: baseFrom, ...episode.bgmTiming };
  } else if (!bgm && config.bgm && config.explicitBgm) {
    bgm = { id: config.bgm, title: basename(config.bgm), unavailable: true };
  }
  const revision = hash(JSON.stringify([
    rendererVersion, episode, subtitles, video?.signature, theme, themeCss, scenesJs, preset,
    mediaVersions(episode, dir, themeDir, theme), audio.versions,
  ]));
  const projectName = episode.title || basename(basename(dir) === '_work' ? dirname(dir) : dir);
  return { episode, revision, duration, subtitles, projectName, fps, imageLayers, sfxLayers, livePreview, bgm, hasAudio: Boolean(video?.audio), videoUrl: video ? '/media/source' : null };
}

// Expose cues only once. Browser undo snapshots remain usable after the first
// transcript-derived edit materializes subtitleCues in the manifest.
function editorView(project) {
  const { subtitleCues, ...episode } = project.episode;
  return { ...project, episode };
}

export async function loadProject(episodePath) {
  return editorView(snapshot(resolve(episodePath)));
}

function checkRange(start, end, previousEnd, duration, label) {
  if (![start, end].every(Number.isFinite) || start < 0 || end <= start || start < previousEnd - 0.001 || end > duration) {
    throw failure(`${label} 时间无效，请检查起止时间、相邻片段重叠及原片时长。`);
  }
}

function checkScenes(items, old, duration, fps, previousScenes) {
  if (!Array.isArray(items) || !items.length || !items.every(record)) throw failure('工程至少需要一个镜头。');
  const originals = new Map(old.filter(sc => sc.id).map(sc => [sc.id, sc]));
  const trusted = [...old, ...previousScenes];
  const originalSettings = trusted.map(sc => lockedFields(sc, sceneFields));
  const ids = new Set();
  let previous = 0;
  for (const [index, scene] of items.entries()) {
    const original = originals.get(scene.id) ?? (!scene.id ? old[index] : undefined);
    const label = `镜头 ${index + 1}`;
    if (scene.id !== undefined) {
      if ((!original && (typeof scene.id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(scene.id))) || ids.has(scene.id)) {
        throw failure(`${label} 的标识无效或重复。`);
      }
      ids.add(scene.id);
    }
    const settings = lockedFields(scene, sceneFields);
    const matches = original
      ? equal(settings, lockedFields(original, sceneFields)) || previousScenes.some(sc => sc.id === scene.id && equal(settings, lockedFields(sc, sceneFields)))
      : equal(settings, { mode: 'speaker' }) || originalSettings.some(known => equal(settings, known));
    if (!matches) throw failure(`${label} 的素材或高级配置已改变，请在 episode.json 中编辑。`);
    for (const key of sceneText) {
      if (scene[key] !== undefined && typeof scene[key] !== 'string' && !equal(scene[key], original?.[key])) {
        throw failure(`${label}.${key} 需要文本。`);
      }
    }
    if (scene.template !== undefined && scene.template !== original?.template && !templates.has(scene.template)) {
      throw failure(`${label} 使用了未知模板。`);
    }
    if (scene.omitted !== undefined && typeof scene.omitted !== 'boolean') throw failure(`${label}.omitted 需要布尔值。`);
    // Historic manifests and ASR can round the final frame slightly past the end.
    const max = original && scene.to === original.to ? Math.max(duration, original.to) : duration + 0.5 / fps;
    checkRange(scene.from, scene.to, previous, max, label);
    previous = scene.to;
  }
}

function checkSubtitles(cues, previousCues, duration, fps) {
  if (!Array.isArray(cues) || !cues.every(record)) throw failure('字幕需要是数组。');
  const known = previousCues.map(cue => lockedFields(cue, cueFields));
  const oldEnds = new Set(previousCues.map(cue => cue.end));
  let end = 0;
  for (const [index, cue] of cues.entries()) {
    if (typeof cue.text !== 'string' || !cue.text.trim()) throw failure(`第 ${index + 1} 条字幕没有文字。`);
    if (cue.omitted !== undefined && typeof cue.omitted !== 'boolean') throw failure(`第 ${index + 1} 条字幕的 omitted 需要布尔值。`);
    const fields = lockedFields(cue, cueFields);
    if (Object.keys(fields).length && !known.some(original => equal(fields, original))) throw failure('字幕仅支持修改文本和时间。');
    const max = oldEnds.has(cue.end) ? Math.max(cue.end, duration) : duration + 0.5 / fps;
    checkRange(cue.start, cue.end, end, max, `字幕 ${index + 1}`);
    end = cue.end;
  }
}

function checkLayerSelection(selection, previous, available) {
  if (selection === undefined || equal(selection, previous)) return;
  const allowed = new Set([...available, ...(Array.isArray(previous) ? previous : [])]);
  if (selection.some(key => !allowed.has(key))) throw failure('所选元素不属于此工程。');
}

// Expose only catalog selections. Library paths, license settings, mix levels and
// automatic sound settings still come from the project on disk.
function checkAudioEdits(ep, old, history, path, duration) {
  const changedBgm = !equal(ep.audio, old.audio) && !history.some(entry => equal(entry.audio, ep.audio));
  const changedEffects = !equal(ep.sfxReplacements, old.sfxReplacements);
  const changedTimes = !equal(ep.sfxTimings, old.sfxTimings);
  if (!equal(ep.bgmTiming, old.bgmTiming) && ep.bgmTiming !== undefined && !isAudioTiming(ep.bgmTiming, duration)) {
    throw failure('背景音乐需要有效的起止时间与素材起点。');
  }
  if (!changedBgm && !changedEffects && !changedTimes) return;
  let catalog;
  const choices = kind => (catalog ??= readProjectAudioLibrary(path).listing)[kind];
  if (changedBgm) {
    const selection = ep.audio?.bgm;
    if (selection !== false && (typeof selection !== 'string' || !choices('bgm').some(item => item.id === selection))) {
      throw failure('请选择素材库中的背景音乐。');
    }
    const expected = { audio: structuredClone(old.audio) };
    setEpisodeBgm(expected, selection);
    if (!equal(expected.audio, ep.audio)) throw failure('仅可在工作台选择背景音乐。');
  }
  if (changedTimes && ep.sfxTimings !== undefined && !record(ep.sfxTimings)) throw failure('音效时间需要对应到片中的音效。');
  if (changedEffects && ep.sfxReplacements !== undefined && !record(ep.sfxReplacements)) throw failure('音效选择需要对应到片中的音效。');
  if (!(changedEffects && ep.sfxReplacements) && !(changedTimes && ep.sfxTimings)) return;
  const orientation = resolveOrientation(ep) || 'portrait';
  const { theme } = loadTheme(resolveDefaultThemeId(ep, orientation));
  const { config } = resolveAudioConfig(ep, theme, orientation, { epDir: dirname(path) });
  const occurrences = new Set(planSceneSfxEvents({ ...ep, omittedSfx: [], sfxTimings: undefined }, config, { duration }).events.map(event => event.key));
  for (const [key, timing] of Object.entries(ep.sfxTimings ?? {})) {
    if (Object.hasOwn(old.sfxTimings ?? {}, key) && equal(old.sfxTimings[key], timing)) continue;
    if (!occurrences.has(key) || !isAudioTiming(timing, duration)) throw failure('所选音效或起止时间无效。');
  }
  for (const [key, id] of Object.entries(ep.sfxReplacements ?? {})) {
    if (Object.hasOwn(old.sfxReplacements ?? {}, key) && old.sfxReplacements[key] === id) continue;
    if (!occurrences.has(key) || !choices('sfx').some(item => item.id === id)) throw failure('请选择片中的音效和素材库中的替换声音。');
  }
}

function editedEpisode(current, draft, previousScenes, audioHistory, path) {
  const dir = dirname(path);
  if (!record(draft) || !record(draft.episode) || !Array.isArray(draft.subtitles)) throw failure('保存请求缺少工程或字幕。', 400);
  if (draft.revision !== current.revision) throw failure('工程已在其他窗口或磁盘上更新。请重新载入后再编辑。', 409);
  const ep = structuredClone(draft.episode);
  const old = current.episode;
  if (Object.hasOwn(ep, 'subtitleCues')) throw failure('请通过字幕轨修改字幕。');
  if (Object.hasOwn(old, 'subtitleCues')) ep.subtitleCues = old.subtitleCues;
  if (!equal(lockedFields(ep, episodeFields), lockedFields(old, episodeFields))) throw failure('工程素材、路径与高级配置须在 episode.json 中编辑。');
  for (const key of ['title', 'coverTitle', 'palette']) {
    if (ep[key] !== undefined && !equal(ep[key], old[key]) && typeof ep[key] !== 'string') throw failure(`${key} 需要文本。`);
  }
  if (!equal(ep.scenes, old.scenes)) checkScenes(ep.scenes, old.scenes, current.duration, current.fps, previousScenes);
  checkAudioEdits(ep, old, audioHistory, path, current.duration);
  // Validate against the proposed scene layout too, so a split, undo or template
  // change can be saved together with its layer selections.
  const masksChanged = !equal(ep.hiddenImages, old.hiddenImages) ||
    !equal(ep.omittedSfx, old.omittedSfx) || ep.scenes.some((scene, i) =>
      !equal(scene.hiddenImages, old.scenes[i]?.hiddenImages));
  if (masksChanged) {
    for (const selection of [ep.hiddenImages, ep.omittedSfx, ...ep.scenes.map(scene => scene.hiddenImages)]) {
      if (selection !== undefined && (!Array.isArray(selection) || selection.some(key => typeof key !== 'string') ||
          new Set(selection).size !== selection.length)) throw failure('移除的元素需要有效且唯一的标识。');
    }
    const orientation = resolveOrientation(ep) || 'portrait';
    const { theme, themeDir } = loadTheme(resolveDefaultThemeId(ep, orientation));
    const layers = projectImages(ep, theme, themeDir, current.duration);
    const slots = i => layers.filter(layer => layer.sceneIndex === i).map(layer => layer.slot);
    checkLayerSelection(ep.hiddenImages, old.hiddenImages, slots(-1));
    for (const [i, scene] of ep.scenes.entries()) {
      const original = scene.id ? old.scenes.find(sc => sc.id === scene.id) : old.scenes[i];
      checkLayerSelection(scene.hiddenImages, original?.hiddenImages, slots(i));
    }
    if (!equal(ep.omittedSfx, old.omittedSfx)) {
      const { config } = resolveAudioConfig(ep, theme, orientation, { epDir: dir });
      const effects = listSfxLayers(ep, config, { duration: current.duration });
      checkLayerSelection(ep.omittedSfx, old.omittedSfx, effects.map(effect => effect.key));
    }
  }
  if (ep.title !== old.title && ep.scenes[0]?.opening?.titlePlate) {
    const plate = ep.scenes[0].opening.titlePlate;
    const numbered = /^(EP\d+)\s*[·:：|｜—-]\s*(.+)$/iu.exec(ep.title?.trim() || '');
    plate.title = numbered?.[2] ?? ep.title;
    if (numbered) plate.episode = numbered[1];
  }
  if (!equal(draft.subtitles, current.subtitles)) {
    checkSubtitles(draft.subtitles, current.subtitles, current.duration, current.fps);
    ep.subtitleCues = draft.subtitles;
  }
  try { activeCutRanges(ep.scenes, draft.subtitles, current.duration, current.fps); }
  catch (err) { throw failure(err.message); }
  return ep;
}

// A merge can remove an image-bearing scene. Keep the browser's undo horizon
// so it can restore that scene, without accepting novel asset paths over HTTP.
let savedHistory;

export async function saveProject(episodePath, draft) {
  const path = resolve(episodePath);
  const target = realpathSync(path);
  const lock = target + '.editor-lock';
  let fd;
  try { fd = openSync(lock, 'wx', 0o600); }
  catch (err) {
    if (err.code === 'EEXIST') throw failure(`已有保存进行中，请稍后重试。若编辑器在保存中退出，关闭该工程的编辑器后删除 ${basename(lock)}。`, 409);
    throw err;
  }
  const tmp = join(dirname(target), `.${basename(target)}.${randomUUID()}.tmp`);
  try {
    const files = new Map();
    const current = snapshot(path, files);
    const previous = savedHistory?.path === path && savedHistory.revision === current.revision ? savedHistory : {};
    const history = previous.scenes ?? [];
    const audio = previous.audio ?? [];
    const episode = editedEpisode(current, draft, history.flat(), audio, path);
    if (equal(episode, current.episode)) return editorView(current);
    writeFileSync(tmp, JSON.stringify(episode, null, 2) + '\n', { flag: 'wx', mode: statSync(target).mode & 0o777 });
    // Recheck after staging, including external subtitle edits made by another tool.
    if (snapshot(path).revision !== current.revision) throw failure('保存期间磁盘上的工程有更新，请重新载入。', 409);
    renameSync(tmp, target);
    const saved = snapshot(path);
    if (!equal(episode.scenes, current.episode.scenes)) history.push(current.episode.scenes);
    if (!equal(episode.audio, current.episode.audio)) {
      // Undo can audition a previously approved custom file even before the next save.
      const url = current.bgm?.url;
      audio.push({ audio: current.episode.audio, track: files.has(url) ? { url, file: files.get(url) } : null });
    }
    savedHistory = { path, revision: saved.revision, scenes: history.slice(-70), audio: audio.slice(-70) };
    return editorView(saved);
  } finally {
    closeSync(fd);
    if (existsSync(tmp)) unlinkSync(tmp);
    unlinkSync(lock);
  }
}

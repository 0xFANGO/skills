// The browser edits the same episode that compose renders. Source media and references
// are selected when the local server starts and stay outside the browser's write API.
import { createHash, randomUUID } from 'node:crypto';
import {
  closeSync, existsSync, openSync, readFileSync, realpathSync, renameSync,
  statSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual as equal } from 'node:util';
import { listTemplates } from '../themes/framed-ip/scenes.js';
import { loadOrBuildSubtitles, loadTheme, resolveDefaultThemeId, resolveOrientation, resolveThemeLayout } from './compose.mjs';
import { loadAudioCatalog, planSceneSfxEvents, resolveAudioConfig, resolveBgmSelection } from './audio-mix.mjs';
import { expandHome } from './config.mjs';
import { openingFrameSpecs, openingFrameStamp } from './opening-qa.mjs';
import { activeCutRanges } from './edit-cuts.mjs';
import { loadPreset, probeVideo } from './subtitles.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const templates = new Set(listTemplates());
const episodeFields = new Set(['title', 'coverTitle', 'palette', 'scenes']);
const sceneText = ['title', 'note', 'topText', 'bottomText', 'caption', 'badge', 'arcText', 'chars', 'handle', 'cta', 'subnote', 'pill'];
const sceneFields = new Set([...sceneText, 'id', 'from', 'to', 'template', 'omitted']);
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
function audioVersions(episode, dir, theme, orientation, duration) {
  const { config } = resolveAudioConfig(episode, theme, orientation, { epDir: dir });
  if (!config.enabled) return [];
  const { events } = planSceneSfxEvents(episode, config, { duration });
  const ids = [...new Set(events.map(event => event.id))];
  if (!config.bgm && !ids.length) return [];
  const catalogVersion = fileVersion(join(config.libraryDir, 'catalog.json'));
  const key = JSON.stringify([catalogVersion, dir, config, ids]);
  if (lastAudio?.key !== key) {
    // The mixer's BGM selector can verify the track checksum. Cache its path
    // selection, then restat just the chosen files on subsequent version checks.
    const files = new Set();
    try {
      const catalog = loadAudioCatalog(config.libraryDir);
      const bgm = resolveBgmSelection(config, catalog, { epDir: dir });
      if (bgm.absPath) files.add(bgm.absPath);
      for (const id of ids) {
        const file = catalog?.sfxById.get(id)?.path;
        if (file) files.add(join(config.libraryDir, file));
      }
    } catch (err) {
      // A malformed catalog can still be repaired while the episode is open.
      // The catalog version above invalidates this result after that repair.
      if (!(err instanceof SyntaxError)) throw err;
    }
    lastAudio = { key, files };
  }
  return [catalogVersion, ...Array.from(lastAudio.files, fileVersion)];
}

function mediaVersions(episode, dir, themeDir, theme) {
  const files = new Set();
  function add(path) {
    if (typeof path === 'string' && path) files.add(resolve(dir, path));
  }
  for (const field of ['dryVideo', 'subtitles', 'transcript', 'fixes']) add(episode[field]);
  for (const key of ['sticker', 'avatar']) {
    if (episode[key] === false) continue;
    add(typeof episode[key] === 'string' ? expandHome(episode[key]) : theme.assets?.[key] && join(themeDir, theme.assets[key]));
  }
  if (episode.scenes[0]?.opening) {
    add(openingFrameStamp);
    for (const frame of openingFrameSpecs(episode)) add(frame.file);
  }
  for (const scene of episode.scenes) {
    add(scene.clip?.src);
    // These are the file-backed image slots consumed by compose.resolveSceneAssets.
    const images = [scene.image, scene.beforeImage, scene.afterImage, scene.preview?.image,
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

function snapshot(path) {
  const dir = dirname(path);
  const episode = readEpisode(path);
  const orientation = resolveOrientation(episode) || 'portrait';
  const { theme, themeDir, themeCss, scenesJs } = loadTheme(resolveDefaultThemeId(episode, orientation));
  const preset = loadPreset(episode.subtitlePreset || theme.subtitlePreset || 'f1-cream-round');
  const subtitles = loadOrBuildSubtitles(episode, dir, { orientation, subtitlePreset: preset });
  if (!Array.isArray(subtitles) || !subtitles.every(record)) throw failure('字幕数据需要 cues 数组。');
  const video = inspectVideo(dir, episode.video);
  const fps = episode.fps || video?.fps || resolveThemeLayout(theme, orientation).canvas.fps;
  const duration = episode.duration || video?.duration || Math.max(...episode.scenes.map(sc => sc.to));
  if (!Number.isFinite(duration) || duration <= 0) throw failure('无法确定工程时长。');
  const revision = hash(JSON.stringify([
    episode, subtitles, video?.signature, theme, themeCss, scenesJs, preset,
    mediaVersions(episode, dir, themeDir, theme), audioVersions(episode, dir, theme, orientation, duration),
  ]));
  const projectName = episode.title || basename(basename(dir) === '_work' ? dirname(dir) : dir);
  return { episode, revision, duration, subtitles, projectName, fps, hasAudio: Boolean(video?.audio), videoUrl: video ? '/media/source' : null };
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

function editedEpisode(current, draft, previousScenes) {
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
    const current = snapshot(path);
    const history = savedHistory?.path === path && savedHistory.revision === current.revision ? savedHistory.scenes : [];
    const episode = editedEpisode(current, draft, history.flat());
    if (equal(episode, current.episode)) return editorView(current);
    writeFileSync(tmp, JSON.stringify(episode, null, 2) + '\n', { flag: 'wx', mode: statSync(target).mode & 0o777 });
    // Recheck after staging, including external subtitle edits made by another tool.
    if (snapshot(path).revision !== current.revision) throw failure('保存期间磁盘上的工程有更新，请重新载入。', 409);
    renameSync(tmp, target);
    const saved = snapshot(path);
    if (!equal(episode.scenes, current.episode.scenes)) history.push(current.episode.scenes);
    savedHistory = { path, revision: saved.revision, scenes: history.slice(-70) };
    return editorView(saved);
  } finally {
    closeSync(fd);
    if (existsSync(tmp)) unlinkSync(tmp);
    unlinkSync(lock);
  }
}

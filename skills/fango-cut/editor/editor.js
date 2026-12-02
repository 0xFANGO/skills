import { bindTimeline, placementAfterDrag, timelineDragging } from '/timeline-edit.js';
import { drawLive, layerAtPoint, prepareLive, setLive, setLiveSelection } from '/live-monitor.js';
import { draftEffects, draftMusic, openAudioPicker, rememberProjectAudio, setPickerLocked } from '/audio-picker.js';
import { setEpisodeBgm } from '/editor-audio.mjs';
import { keptRanges } from '/edit-cuts.mjs';
// Fango Cut local workbench. Episode and cue objects are edited in place so
// renderer-specific fields survive operations which do not target them.
const $ = (id) => document.getElementById(id);
const video = $('video');
let project,
  doc,
  saved,
  savedAudio;
let pos = 0,
  saving = false,
  conflict = false;
let past = [],
  future = [],
  exportJob,
  latestResults = [];
const scenes = () => doc.episode.scenes;
const copy = structuredClone;
const dirty = () => doc && JSON.stringify(doc) !== saved;
function clock(value) {
  const cs = Math.round(Math.max(0, value || 0) * 100);
  return (
    String(Math.floor(cs / 6000)).padStart(2, '0') +
    ':' +
    String(Math.floor(cs / 100) % 60).padStart(2, '0') +
    '.' +
    String(cs % 100).padStart(2, '0')
  );
}
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}
function action(text, fn, cls) {
  const button = el('button', cls, text);
  button.onclick = fn;
  return button;
}
function notice(message, clash = false) {
  $('notice').hidden = !message;
  $('message').textContent = message;
  $('reload').hidden = !clash;
  $('draftCopy').hidden = !clash;
}
async function api(path, options = {}) {
  const response = await fetch('/api/' + path, {
    cache: 'no-store',
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || '请求失败 (' + response.status + ')');
    error.status = response.status;
    throw error;
  }
  return data;
}
function documentFrom(result) {
  return { episode: result.episode, subtitles: result.subtitles || [] };
}
function accept(result) {
  project = result;
  savedAudio = copy(result.episode.audio);
  rememberProjectAudio(project);
  doc = documentFrom(result);
  prepareLive(project, doc);
  saved = JSON.stringify(doc);
  conflict = false;
  $('projectName').textContent = result.projectName || doc.episode.title || '未命名工程';
  $('baked').hidden = !doc.episode.videoPrecomposed;
}
function checkpoint(snapshot) {
  if (snapshot === JSON.stringify(doc)) return;
  past.push(snapshot);
  if (past.length > 70) past.shift();
  future.length = 0;
}
// The same frame-aligned ranges drive the browser clock and the export.
let kept = [];
let live = false;
let outputDuration = 0;
let audition = null;
let editRow = null;
let autoSaveTimer;
let rendered = null;
let lastVoicedRender = null;
let pendingSeek = null;

function currentRender() {
  return (
    project &&
    !dirty() &&
    latestResults.find(
      (result) => result.action === 'render' && result.url && result.revision === project.revision
    )
  );
}
function setMedia(artifact = null, keepPlaying = false) {
  const url = artifact?.url || project.videoUrl;
  if (artifact?.hasAudio && artifact.id !== rendered?.id && !project.livePreview?.bgm && !project.sfxLayers?.some(sound => !sound.removed && sound.url))
    lastVoicedRender = { url: artifact.url, ranges: JSON.stringify(kept), outputTime: sourceToOutput };
  rendered = artifact;
  if (video.getAttribute('src') !== url) {
    const resume = keepPlaying && !video.paused;
    video.pause();
    pendingSeek = artifact ? sourceToOutput(pos) : pos;
    if (url) {
      video.src = url;
      if (resume) void video.play().catch(error => {
        if (error.name !== 'AbortError') notice('播放失败。' + error.message);
      });
    }
    else {
      video.removeAttribute('src');
      video.load();
    }
  }
  $('videoHint').hidden = !!url;
  if (!url) $('videoHint').textContent = '工程未连接原片';
}
function previewState() {
  if (!doc) return;
  const artifact = currentRender();
  const inspectLive = !!(layerKey && project.livePreview && project.videoUrl);
  const useRender = !inspectLive && artifact && !audition && (!live || video.paused);
  const useLive = project.livePreview && project.videoUrl &&
    (!audition || audition.live) && !useRender && (!artifact || inspectLive || live || audition?.live);
  live = Boolean(useLive);
  const movie = audition ? audition.artifact : useRender ? artifact : null;
  setMedia(movie, true);
  const guideVoice = live && !project.hasAudio && lastVoicedRender?.ranges === JSON.stringify(kept) ? lastVoicedRender : null;
  setLive(live, project, doc, guideVoice);
  if (live) drawLive(pos);
  const exporting = exportJob?.revision === project.revision && !dirty();
  $('monitorTitle').textContent = audition ? '音效试听' : live ? '实时预览' : rendered ? '成片预览' : '原片预览';
  $('sourceType').textContent = live ? '工程声音'
    : rendered ? rendered.hasAudio === false ? '无音轨' : '成片声音'
    : '原片原声';
  $('downloadVideo').hidden = !artifact;
  $('downloadSubs').hidden = !artifact?.srtUrl;
  if (artifact) {
    $('downloadVideo').href = artifact.url;
    $('downloadVideo').download = project.projectName + '.mp4';
    if (artifact.srtUrl) {
      $('downloadSubs').href = artifact.srtUrl;
      $('downloadSubs').download = project.projectName + '.srt';
    }
  }
  const generate = document.querySelector('[data-action="render"]');
  generate.hidden = !!artifact;
  generate.textContent = exporting ? '正在导出…' : '导出 MP4';
  generate.setAttribute('aria-busy', String(!!exporting));
  generate.disabled = !!exporting || saving || conflict;
  $('restart').disabled = $('play').disabled = !video.getAttribute('src');
  $('seek').setAttribute('aria-label', !audition ? '剪后播放位置' : '原片播放位置');
  mediaState();
}
function refreshRanges() {
  kept = keptRanges(scenes(), project.duration, project.fps, doc.subtitles);
  outputDuration = kept.reduce((total, range) => total + range.end - range.start, 0);
}

function sourceToOutput(t) {
  let output = 0;
  for (const range of kept) {
    if (t < range.start) break;
    output += Math.min(t, range.end) - range.start;
    if (t < range.end) break;
  }
  return Math.max(0, output);
}
function outputToSource(time) {
  let remaining = time;
  for (const range of kept) {
    const length = range.end - range.start;
    if (remaining < length) return range.start + remaining;
    remaining -= length;
  }
  return kept.at(-1)?.end ?? 0;
}
function queueSave() {
  clearTimeout(autoSaveTimer);
  if (dirty() && !conflict && !saving)
    autoSaveTimer = setTimeout(() => {
      if (!editRow && !timelineDragging) void save();
    }, 450);
}

function openTextEditor(row, layer) {
  const cue = layer.cue;
  if (saving || editRow) return;
  video.pause();
  const original = cue.text;
  const textButton = row.querySelector('.sentence-text');
  const editButton = row.querySelector('.edit-word');
  const editAction = editButton.onclick;
  const input = el('textarea', 'sentence-input');
  input.setAttribute('aria-label', '修改字幕文字');
  input.rows = 2;
  input.value = original;
  textButton.hidden = true;
  textButton.after(input);
  editButton.textContent = '完成';
  const initial = JSON.stringify(doc);
  let finished = false;
  function finish(cancel = false) {
    if (finished) return;
    finished = true;
    const value = input.value.trim();
    if (!cancel && !value) notice('已保留原字幕。');
    cue.text = !cancel && value ? value : original;
    editRow = null;
    checkpoint(initial);
    textButton.hidden = false;
    input.remove();
    editButton.textContent = '改字';
    row.classList.remove('editing');
    textButton.textContent = layer.title = cue.text;
    editButton.onclick = editAction;
    editButton.onpointerdown = null;
    row.querySelector('.locate-layer').setAttribute('aria-label', '定位字幕：' + layer.title);
    // A blur may be the pointer-down on another row or clip. Preserve that
    // target through the subsequent click, updating only this caption in place.
    const bar = $('layerTracks').querySelector('[data-layer="' + CSS.escape(layer.id) + '"]');
    if (bar) setTrackLabel(bar, layer);
    updateTime();
    controls();
    queueSave();
  }
  editRow = { finish };
  row.classList.add('editing');
  editButton.onpointerdown = (event) => event.preventDefault();
  editButton.onclick = () => finish();
  input.oninput = () => {
    cue.text = input.value;
    controls();
    updateTime();
  };
  input.onkeydown = (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey)) {
      event.preventDefault();
      finish(event.key === 'Escape');
      editButton.focus();
    }
  };
  input.onblur = () => finish();
  input.focus();
  input.select();
}

const layerNames = { image: '图片', subtitle: '字幕', sfx: '音效' };
let layerFilter = 'all';
let layerKey = null;
let layerRows = [];
let layers = [];

function projectLayers() {
  const images = (project.imageLayers || []).flatMap((image) => {
    const owner = image.sceneIndex === -1 ? doc.episode : scenes()[image.sceneIndex];
    if (!owner) return [];
    return [
      {
        id: 'image:' + image.sceneIndex + ':' + image.slot,
        kind: 'image',
        title: image.filename || image.label,
        roleLabel: image.label,
        from: image.start,
        to: image.end,
        thumb: image.thumbnailUrl,
        owner,
        field: 'hiddenImages',
        key: image.slot,
        removed: owner.hiddenImages?.includes(image.slot),
      },
    ];
  });
  const effects = draftEffects(project, doc.episode).map((sound) => ({
    id: 'sfx:' + sound.key,
    kind: 'sfx',
    title: sound.label,
    assetId: sound.assetId,
    assetDuration: sound.assetDuration,
    offset: sound.offset ?? 0,
    sourceId: sound.sourceId,
    unavailable: sound.unavailable || !sound.url,
    from: sound.from,
    to: sound.to,
    owner: doc.episode,
    field: 'omittedSfx',
    key: sound.key,
    removed: doc.episode.omittedSfx?.includes(sound.key),
  }));
  const captions = doc.subtitles.map((cue, i) => ({
    id: 'subtitle:' + i,
    kind: 'subtitle',
    title: cue.text,
    from: cue.start,
    to: cue.end,
    cue,
    omitted: !!cue.omitted,
  }));
  return [...images, ...effects, ...captions].sort((a, b) => a.from - b.from);
}

function layerTime(layer) {
  const from = sourceToOutput(layer.from),
    to = sourceToOutput(layer.to);
  return clock(from) + (to - from >= 1 / project.fps ? ' – ' + clock(to) : '');
}

function locateLayer(layer, reveal = false, atTime) {
  layerKey = layer.id;
  video.pause();
  audition = null;
  previewState();
  // Pick a retained frame when an element extends across a cut.
  const visible = kept.find((range) => range.end > layer.from && range.start < layer.to);
  const from = visible ? Math.max(layer.from, visible.start) : layer.from;
  const to = visible ? Math.min(layer.to, visible.end) : layer.to;
  // Image entrances often start transparent; land where the image can be inspected.
  const inside = layer.kind === 'image' ? Math.min(0.6, (to - from) / 2) : 0;
  const target = atTime ?? (visible ? from + inside : outputToSource(sourceToOutput(from)));
  seek(target);
  if (reveal) {
    if (layerFilter !== 'all' && layerFilter !== layer.kind) layerFilter = layer.kind;
    renderLayerList();
    const selectedRow = layerRows.find((entry) => entry.layer.id === layer.id)?.row;
    if (selectedRow) {
      const list = $('layerList');
      const bounds = list.getBoundingClientRect(), item = selectedRow.getBoundingClientRect();
      if (item.top < bounds.top) list.scrollTop += item.top - bounds.top;
      else if (item.bottom > bounds.bottom) list.scrollTop += item.bottom - bounds.bottom;
      selectedRow.querySelector('.locate-layer').focus({ preventScroll: true });
    }
  }
  updateLayerTime();
}

async function auditionEffect(layer) {
  if (!video.paused && audition?.layerId === layer.id) {
    video.pause();
    return;
  }
  const artifact = currentRender();
  locateLayer(layer);
  const useLiveSound = !artifact && !!project.livePreview && !!project.videoUrl;
  if (!useLiveSound && (!artifact || !artifact.hasAudio)) {
    notice('此处没有可试听的音轨。');
    return;
  }
  // Audition the mix at the event, including its attack and short decay.
  const from = Math.max(0, layer.from - 0.08);
  const to = Math.min(project.duration, Math.max(layer.from + 0.25, layer.to) + 0.12);
  if (sourceToOutput(to) <= sourceToOutput(from)) return;
  audition = { layerId: layer.id, start: from, end: to, artifact, live: useLiveSound };
  previewState();
  seek(from);
  try {
    await video.play();
  } catch (error) {
    audition = null;
    if (error.name !== 'AbortError') notice(error.message);
  }
}

function toggleLayer(layer) {
  if (saving || conflict) return;
  if (video.paused) locateLayer(layer);
  else layerKey = layer.id;
  change(() => {
    const values = layer.owner[layer.field] || [];
    const next = values.includes(layer.key)
      ? values.filter((key) => key !== layer.key)
      : [...values, layer.key];
    if (next.length) layer.owner[layer.field] = next;
    else delete layer.owner[layer.field];
  });
}

function editAudio(layer = null) {
  if (saving || conflict) return;
  video.pause();
  audition = null;
  if (layer) locateLayer(layer);
  const current = layer ? layer.assetId : draftMusic(project, doc.episode)?.id;
  openAudioPicker(layer ? 'sfx' : 'bgm', current, (asset) => {
    if (saving || conflict) {
      notice('工程正在保存或处理，请稍后再选。');
      return;
    }
    change(() => {
      if (!layer) {
        setEpisodeBgm(doc.episode, asset.id, savedAudio);
        return;
      }
      const replacements = { ...doc.episode.sfxReplacements };
      if (asset.id === layer.sourceId) delete replacements[layer.key];
      else replacements[layer.key] = asset.id;
      if (Object.keys(replacements).length) doc.episode.sfxReplacements = replacements;
      else delete doc.episode.sfxReplacements;
      if (doc.episode.omittedSfx?.includes(layer.key)) {
        doc.episode.omittedSfx = doc.episode.omittedSfx.filter(key => key !== layer.key);
        if (!doc.episode.omittedSfx.length) delete doc.episode.omittedSfx;
      }
    });
    if (!project.videoUrl) return;
    if (layer) {
      const selected = projectLayers().find(item => item.id === layer.id);
      if (selected) void auditionEffect(selected);
    } else {
      const bed = draftMusic(project, doc.episode);
      if (bed && (pos < bed.from || pos >= (kept.at(-1)?.end ?? project.duration) - 0.01))
        seek(bed.from || 0);
      void togglePlay();
    }
  });
}
function locateMusic(time) {
  const music = draftMusic(project, doc.episode);
  if (!music) return editAudio();
  const from = time ?? Number($('layerTracks').querySelector('[data-layer="bgm"]')?.dataset.start ?? music.from ?? 0);
  locateLayer({ id: 'bgm', kind: 'bgm', from, to: project.duration });
}
$('musicTitle').onclick = () => locateMusic();
$('musicBed').onclick = event => {
  if (!event.target.closest('button')) locateMusic();
};
function renderMusic() {
  const music = draftMusic(project, doc.episode);
  const from = music ? sourceToOutput(music.from || 0) : 0;
  const to = music ? sourceToOutput(music.to ?? project.duration) : outputDuration;
  $('musicSpan').textContent = from > 0 || to < outputDuration ? clock(from) + ' – ' + clock(to) : '全片 ' + clock(outputDuration);
  $('musicTitle').textContent = music ? (music.title || music.id || '工程配乐') + (music.unavailable ? '（素材不可用）' : '') : '未添加';
  $('musicBed').classList.toggle('has-music', !!music);
  $('musicTitle').setAttribute('aria-label', music ? '定位背景音乐：' + $('musicTitle').textContent : '选择背景音乐');
  $('pickBgm').textContent = music ? '更换' : '选择音乐';
  $('pickBgm').setAttribute('aria-label', music ? '更换背景音乐' : '选择背景音乐');
  $('pickBgm').disabled = $('removeBgm').disabled = saving || conflict;
  $('removeBgm').hidden = !music;
}
$('pickBgm').onclick = () => editAudio();
$('removeBgm').setAttribute('aria-label', '移除背景音乐');
$('removeBgm').onclick = () => {
  if (saving || conflict) return;
  change(() => setEpisodeBgm(doc.episode, false, savedAudio));
};

function renderLayerList() {
  const filters = document.createDocumentFragment();
  for (const [kind, name] of Object.entries({ all: '全部', ...layerNames })) {
    const button = action(name, () => {
      layerFilter = kind;
      renderLayerList();
      updateLayerTime();
    });
    button.dataset.kind = kind;
    button.setAttribute('aria-pressed', String(kind === layerFilter));
    if (kind !== 'all') button.append(el('span', '', layers.filter((layer) => layer.kind === kind).length));
    filters.append(button);
  }
  $('layerFilters').replaceChildren(filters);
  const fragment = document.createDocumentFragment();
  layerRows = [];
  for (const layer of layers) {
    if (layerFilter !== 'all' && layer.kind !== layerFilter) continue;
    const row = el('article', 'element-row');
    row.dataset.kind = layer.kind;
    row.dataset.layer = layer.id;
    row.classList.toggle('removed', !!layer.removed);
    row.onclick = event => {
      if (!event.target.closest('button, textarea, input, select, a')) locateLayer(layer);
    };
    const auditionable =
      layer.kind === 'sfx' && !layer.unavailable && !layer.removed && sourceToOutput(layer.to) > sourceToOutput(layer.from);
    const locate = action(
      '',
      () => (auditionable ? auditionEffect(layer) : locateLayer(layer)),
      'locate-layer'
    );
    locate.setAttribute('aria-label', '定位' + layerNames[layer.kind] + '：' + layer.title);
    if (auditionable) {
      locate.title = '试听此处成片';
      locate.setAttribute('aria-label', '试听此处音效：' + layer.title);
    }
    if (layer.thumb) {
      const image = el('img', 'layer-thumb');
      image.src = layer.thumb;
      image.alt = '';
      image.loading = 'lazy';
      locate.append(image);
    } else {
      const icon = el(
        'span',
        'layer-icon',
        { image: '▧', subtitle: 'Tt', sfx: auditionable ? '▶' : '♪' }[layer.kind]
      );
      icon.setAttribute('aria-hidden', 'true');
      locate.append(icon);
    }
    const body = el('div', 'element-body');
    const meta = el('div', 'element-meta');
    meta.append(
      el('span', '', layer.roleLabel || layerNames[layer.kind]),
      el('time', '', layerTime(layer))
    );
    if (layer.removed) meta.append(el('span', 'element-state', '已移除'));
    else if (layer.unavailable) meta.append(el('span', 'element-state', '素材不可用'));
    else if (layer.kind === 'subtitle' && doc.episode.videoPrecomposed)
      meta.append(el('span', 'element-state', '仅改字幕文件'));
    else if (layer.to > layer.from && sourceToOutput(layer.to) === sourceToOutput(layer.from))
      meta.append(el('span', 'element-state', '片段已剪'));
    const title = action(layer.title, () => locateLayer(layer), 'sentence-text');
    body.append(meta, title);
    let edit;
    if (layer.kind === 'subtitle') {
      edit = action(
        '改字',
        () => {
          locateLayer(layer);
          openTextEditor(row, layer);
        },
        'edit-word'
      );
      edit.title = '修改字幕文字';
    } else {
      edit = action(layer.removed ? '恢复' : '移除', () => toggleLayer(layer), 'remove-layer');
      edit.title =
        (layer.removed ? '恢复' : '从成片移除') + '这' + (layer.kind === 'image' ? '张图片' : '条音效');
    }
    edit.disabled = saving || conflict;
    const buttons = el('div', 'layer-actions');
    if (layer.cue?.omitted) {
      const restore = action('恢复这段', () => change(() => { delete layer.cue.omitted; }), 'remove-layer');
      restore.disabled = edit.disabled;
      buttons.append(restore);
    }
    if (layer.kind === 'sfx') {
      const replace = action('更换', () => editAudio(layer), 'pick-sound');
      replace.disabled = edit.disabled;
      replace.setAttribute('aria-label', '更换音效：' + layer.title);
      buttons.append(replace);
    }
    buttons.append(edit);
    row.append(locate, body, buttons);
    fragment.append(row);
    layerRows.push({ layer, row });
  }
  $('layerList').replaceChildren(fragment);
  $('layerEmpty').hidden = !!layerRows.length;
  $('layerEmpty').textContent =
    layerFilter === 'all'
      ? '工程里还没有可编辑元素'
      : '这条片子没有单独的' + layerNames[layerFilter] + '元素';
}

function setTrackLabel(bar, layer) {
  bar.textContent = layer.title;
  bar.title = layerNames[layer.kind] + ' · ' + layer.title + ' · ' + layerTime(layer);
  bar.setAttribute('aria-label', bar.title);
}
function musicClip() {
  const music = draftMusic(project, doc.episode);
  return music?.url && { ...music, id: 'bgm', kind: 'bgm', from: music.from ?? 0,
    to: music.to ?? project.duration, offset: music.offset ?? music.from ?? 0 };
}

function trimHandles(track, layer) {
  for (const part of ['start', 'move', 'end']) {
    const handle = el('button', 'trim-handle');
    handle.dataset.timing = layer.id;
    handle.dataset.trim = part;
    const name = { start: '调整起点', move: '移动片段', end: '调整终点' }[part];
    handle.setAttribute('aria-label', name + '：' + layer.title);
    handle.title = name + ' · 方向键微调';
    const left = sourceToOutput(layer.from) / outputDuration;
    const right = sourceToOutput(layer.to) / outputDuration;
    if (part === 'move') {
      handle.textContent = '↔';
      handle.dataset.fraction = right - left;
      handle.hidden = true;
    } else handle.hidden = layerKey !== layer.id;
    handle.style.setProperty('--edge', 100 * (part === 'start' ? left : right) + '%');
    handle.style.setProperty('--mid', 50 * (left + right) + '%');
    track.append(handle);
  }
}

function sourceAtEnd(output) {
  let rest = output;
  for (const range of kept) {
    if (rest <= range.end - range.start + 1e-8) return Math.min(range.end, range.start + rest);
    rest -= range.end - range.start;
  }
  return kept.at(-1)?.end ?? 0;
}

function beginTiming(key, part) {
  if (saving || conflict || editRow) return;
  const clip = key === 'bgm' ? musicClip() : projectLayers().find(item => item.id === key);
  if (!clip || clip.omitted || clip.removed || clip.unavailable) return;
  const before = JSON.stringify(doc);
  const fps = project.fps || 30;
  const index = clip.cue ? doc.subtitles.indexOf(clip.cue) : -1;
  const prev = index > 0 ? doc.subtitles[index - 1] : null;
  const next = index >= 0 ? doc.subtitles[index + 1] : null;
  const prevEnd = prev?.end, nextStart = next?.start;
  const min = prev ? (prev.omitted ? prev.end : Math.min(prev.end, prev.start + 1 / fps)) : 0;
  const max = next ? (next.omitted ? next.start : Math.max(next.start, next.end - 1 / fps)) : project.duration;
  clearTimeout(autoSaveTimer);
  layerKey = key;
  audition = null;
  video.pause();
  let previous;
  return {
    update(delta) {
      const range = placementAfterDrag(clip, part, delta, { fps, min, max,
        fromOutput: outputToSource, toOutput: sourceToOutput, endAt: sourceAtEnd });
      if (previous?.from === range.from && previous.to === range.to) return;
      previous = range;
      if (clip.cue) {
        clip.cue.start = range.from;
        clip.cue.end = range.to;
        if (prev && !prev.omitted) prev.end = Math.min(prevEnd, range.from);
        if (next && !next.omitted) next.start = Math.max(nextStart, range.to);
      } else {
        let offset = clip.offset;
        if (part === 'start') {
          offset += range.from - clip.from;
          const length = clip.assetDuration;
          if (length > 0 && offset < 0) offset = ((offset % length) + length) % length;
        }
        const timing = { ...range, offset: Number(Math.max(0, offset).toFixed(6)) };
        if (key === 'bgm') doc.episode.bgmTiming = timing;
        else (doc.episode.sfxTimings ??= {})[clip.key] = timing;
      }
      renderLayers();
      previewState();
      seek(part === 'end' ? Math.max(range.from, range.to - 1 / fps) : range.from);
      $('layerTimelineClock').textContent = clock(sourceToOutput(range.from)) + ' – ' + clock(sourceToOutput(range.to));
    },
    finish(cancelled) {
      // A blocked nudge or a drag back to the original position must not turn
      // unedited default audio into an explicit timing override.
      if (cancelled || !previous || (previous.from === clip.from && previous.to === clip.to))
        doc = JSON.parse(before);
      else checkpoint(before);
      paint();
      queueSave();
    },
  };
}
bindTimeline($('layerTimeline'), { begin: beginTiming, duration: () => outputDuration, fps: () => project.fps || 30 });

function renderLayerTracks() {
  const focused = document.activeElement;
  const focusKey = focused?.dataset.timing, focusTrim = focused?.dataset.trim;
  const tracks = document.createDocumentFragment();
  const duration = outputDuration || 1;
  for (const [kind, name] of Object.entries(layerNames)) {
    const label = action(
      name,
      () => {
        layerFilter = kind;
        renderLayerList();
        updateLayerTime();
      },
      'layer-lane-name'
    );
    label.dataset.kind = kind;
    const track = el('div', 'layer-lane');
    track.dataset.kind = kind;
    const levels = [];
    for (const layer of layers.filter((entry) => entry.kind === kind)) {
      const from = sourceToOutput(layer.from),
        to = sourceToOutput(layer.to);
      if (layer.to > layer.from && to === from) continue;
      let level = levels.findIndex((end) => end <= from);
      if (level === -1) level = levels.length;
      levels[level] = Math.max(to, from + 0.001);
      const bar = action(layer.title, () => locateLayer(layer, true), 'layer-clip');
      bar.dataset.layer = layer.id;
      if (kind !== 'image' && !layer.omitted && !layer.removed && !layer.unavailable) {
        bar.dataset.timing = layer.id;
        trimHandles(track, layer);
      }
      setTrackLabel(bar, layer);
      bar.classList.toggle('removed', !!layer.removed);
      bar.style.left = Math.min(99.65, (from / duration) * 100) + '%';
      bar.style.width = Math.min(100, ((to - from) / duration) * 100) + '%';
      bar.style.top = level * 25 + 3 + 'px';
      track.append(bar);
    }
    track.style.setProperty('--lane-height', Math.max(1, levels.length) * 25 + 6 + 'px');
    track.onclick = (event) => {
      if (event.target !== track) return;
      const rect = track.getBoundingClientRect();
      video.pause();
      seek(outputToSource(((event.clientX - rect.left) / rect.width) * duration));
    };
    tracks.append(label, track);
  }
  const music = musicClip();
  const label = action('配乐', () => editAudio(), 'layer-lane-name');
  label.setAttribute('aria-label', music ? '更换时间线上的背景音乐' : '选择背景音乐');
  const track = el('div', 'layer-lane music-lane');
  label.dataset.kind = track.dataset.kind = 'bgm';
  if (music) {
    trimHandles(track, music);
    let start = music.from;
    const addSpan = (end, muted = false) => {
      const left = sourceToOutput(start), right = sourceToOutput(Math.min(end, music.to));
      if (right <= left) return;
      const source = outputToSource(left);
      const bar = action(music.title || music.id || '背景音乐', () => locateMusic(source), 'layer-clip');
      bar.dataset.layer = bar.dataset.timing = 'bgm';
      if (muted) {
        bar.classList.add('music-muted');
        bar.textContent += ' · 静音';
      }
      bar.dataset.leftEdge = String(start === music.from);
      bar.dataset.rightEdge = String(end >= music.to);
      bar.dataset.start = source;
      bar.title = '配乐 · ' + bar.textContent + ' · ' + clock(left) + ' – ' + clock(right);
      bar.style.left = left / duration * 100 + '%';
      bar.style.width = (right - left) / duration * 100 + '%';
      track.append(bar);
    };
    for (const range of music.muteRanges || []) {
      addSpan(range.from);
      start = Math.max(start, range.to);
    }
    addSpan(music.to);
    // A short selection can sit entirely inside an authored music pause.
    // Keep that interval editable so the user can move it back into the mix.
    if (!track.querySelector('.layer-clip')) {
      start = music.from;
      addSpan(music.to, true);
    }
  } else {
    const add = action(draftMusic(project, doc.episode) ? '更换配乐' : '＋ 添加配乐', () => editAudio(), 'empty-music');
    add.disabled = saving || conflict;
    track.append(add);
  }
  tracks.append(label, track);
  $('layerTracks').replaceChildren(tracks);
  delete $('layerTracks').dataset.trimFor;
  if (focusKey) {
    const selector = '[data-timing="' + CSS.escape(focusKey) + '"]' + (focusTrim ? '[data-trim="' + focusTrim + '"]' : ':not([data-trim])');
    $('layerTracks').querySelector(selector)?.focus({ preventScroll: true });
  }
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => el('span', '', clock(duration * f)));
  $('layerRuler').replaceChildren(...ticks);
}

// A short cue keeps its true length in the timeline. Its separate move
// grip gives touch users a target without covering a neighboring cue.
function syncTrimHandles() {
  const root = $('layerTracks');
  root.dataset.trimFor = layerKey ?? '';
  for (const track of root.querySelectorAll('.layer-lane')) {
    const selectedMove = layerKey && track.querySelector('[data-trim="move"][data-timing="' + CSS.escape(layerKey) + '"]');
    const short = !!selectedMove && track.clientWidth * Number(selectedMove.dataset.fraction) < 30;
    track.classList.toggle('short-selection', short);
    track.classList.toggle('trimming', !!selectedMove);
    for (const handle of track.querySelectorAll('.trim-handle')) {
      handle.hidden = handle.dataset.timing !== layerKey || (handle.dataset.trim === 'move' && !short);
    }
  }
}
new ResizeObserver(syncTrimHandles).observe($('layerTimeline'));

function updateLayerTime() {
  if (!doc) return;
  $('layerTimelineClock').textContent = clock(sourceToOutput(pos)) + ' / ' + clock(outputDuration);
  $('layerTracks').style.setProperty(
    '--playhead',
    (outputDuration ? (sourceToOutput(pos) / outputDuration) * 100 : 0) + '%'
  );
  for (const { layer, row } of layerRows) {
    row.classList.toggle('selected', layer.id === layerKey);
    row.querySelector('.sentence-text').setAttribute('aria-pressed', String(layer.id === layerKey));
    if (layer.kind === 'sfx' && !layer.removed) {
      const icon = row.querySelector('.layer-icon');
      if (icon && row.querySelector('.locate-layer').title) {
        const listening = !video.paused && audition?.layerId === layer.id;
        const glyph = listening ? 'Ⅱ' : '▶';
        if (icon.textContent !== glyph) icon.textContent = glyph;
      }
    }
    row.classList.toggle('at-playhead', !layer.removed && pos >= layer.from && pos < layer.to);
  }
  $('musicBed').classList.toggle('selected', layerKey === 'bgm');
  $('musicTitle').setAttribute('aria-pressed', String(layerKey === 'bgm'));
  if ($('layerTracks').dataset.trimFor !== (layerKey ?? '')) syncTrimHandles();
  const active = $('layerTracks').querySelector('.selected');
  if ((active?.dataset.layer ?? null) !== layerKey) {
    for (const bar of $('layerTracks').querySelectorAll('.selected')) {
      bar.classList.remove('selected');
      bar.setAttribute('aria-pressed', 'false');
    }
    if (layerKey) for (const bar of $('layerTracks').querySelectorAll('[data-layer="' + CSS.escape(layerKey) + '"]')) {
      bar.classList.add('selected');
      bar.setAttribute('aria-pressed', 'true');
    }
  }
}

function renderLayers() {
  if (editRow) return;
  layers = projectLayers();
  renderMusic();
  renderLayerList();
  renderLayerTracks();
}

function change(edit) {
  if (saving || conflict) return;
  const before = JSON.stringify(doc);
  if (audition?.artifact) audition = null;
  edit();
  checkpoint(before);
  paint();
  queueSave();
}
function undo(redo = false) {
  if (saving || conflict || timelineDragging || !doc) return;
  const stack = redo ? future : past;
  if (!stack.length) return;
  (redo ? past : future).push(JSON.stringify(doc));
  audition = null;
  doc = JSON.parse(stack.pop());
  notice('');
  paint();
  queueSave();
}
function seek(time) {
  if (!project) return;
  pos = Math.max(0, Math.min(project.duration, Number(time) || 0));
  const t = rendered ? sourceToOutput(pos) : pos;
  if (!video.readyState) pendingSeek = t;
  else if (Math.abs(video.currentTime - t) > 0.001) video.currentTime = t;
  updateTime();
}
function updateTime() {
  if (!doc) return;
  setLiveSelection(layerKey);
  if (live) drawLive(pos);
  const outputClock = (!audition || rendered);
  const clockTime = outputClock ? sourceToOutput(pos) : pos;
  const total = outputClock ? outputDuration : project.duration;
  $('duration').textContent = clock(total);
  $('now').textContent = clock(clockTime);
  $('seek').max = total;
  $('seek').value = clockTime;
  updateLayerTime();
  const subIndex = doc.subtitles.findIndex(cue => cue.start <= pos && pos < cue.end);
  const caption = $('caption');
  const cue = doc.subtitles[subIndex];
  caption.textContent = cue && (!cue.omitted || audition) ? cue.text : '';
  caption.hidden = live || !!rendered || !caption.textContent || $('cc').getAttribute('aria-pressed') !== 'true';
  caption.toggleAttribute('data-selected-layer', !!cue && layerKey === 'subtitle:' + subIndex);
}
function skipOmitted() {
  if (!video.readyState || pendingSeek !== null || video.seeking) return false;
  const t = video.currentTime;
  if (audition) {
    const stopTime = rendered ? sourceToOutput(audition.end) : audition.end;
    if (t >= stopTime - 0.002) {
      const stop = audition.end;
      video.pause();
      seek(stop);
      return true;
    }
    return false;
  }
  if (rendered) return false;
  const next = kept.find((range) => t < range.end);
  if (!next) {
    video.pause();
    seek(project.duration);
    return true;
  }
  if (t < next.start) {
    seek(next.start);
    return true;
  }
  return false;
}
video.addEventListener('timeupdate', () => {
  if (!doc || !video.readyState || pendingSeek !== null) return;
  if (!video.paused && skipOmitted()) return;
  pos = rendered ? outputToSource(video.currentTime) : video.currentTime;
  updateTime();
});
// timeupdate can be 250 ms apart. Check cuts on every displayed source frame.
if (video.requestVideoFrameCallback) {
  let callback;
  const onFrame = () => {
    if (video.paused || video.ended) return;
    if (doc && !video.seeking && !skipOmitted() && live) drawLive(video.currentTime);
    callback = video.requestVideoFrameCallback(onFrame);
  };
  video.addEventListener('playing', () => {
    if (callback !== undefined) video.cancelVideoFrameCallback(callback);
    callback = video.requestVideoFrameCallback(onFrame);
  });
}
video.addEventListener('loadedmetadata', () => {
  const canvas = live && project?.livePreview?.canvas;
  $('picture').style.aspectRatio = canvas ? canvas.width + '/' + canvas.height : video.videoWidth + '/' + video.videoHeight;
  $('videoHint').hidden = true;
  if (pendingSeek !== null) {
    video.currentTime = pendingSeek;
    pendingSeek = null;
  }
});
video.addEventListener('error', () => {
  $('videoHint').textContent = '浏览器未能播放原片。';
  $('videoHint').hidden = false;
});
function mediaState() {
  const label = video.paused
    ? rendered
      ? '播放成片'
      : live ? '播放预览'
      : audition
        ? '试听'
        : '播放预览'
    : '暂停';
  $('play').textContent = (video.paused ? '▶ ' : 'Ⅱ ') + label;
  $('play').setAttribute('aria-label', label);
  $('stagePlay').hidden = (live && (layerKey || dirty() || past.length > 0)) || !video.paused || !doc || !video.getAttribute('src');
  $('stagePlay').querySelector('b').textContent = video.ended ? '重新播放' : label;
  $('stagePlay').setAttribute('aria-label', '在画面中' + label);
  $('mute').textContent = video.muted ? '已静音' : '声音开';
  $('mute').setAttribute('aria-label', video.muted ? '开启声音' : '静音');
  $('mute').setAttribute('aria-pressed', String(video.muted));
}
video.addEventListener('play', mediaState);
video.addEventListener('volumechange', mediaState);
video.addEventListener('pause', () => {
  if (!video.paused) return;
  audition = null;
  if (doc) {
    previewState();
    updateTime();
  }
});
async function togglePlay() {
  if (!doc) return;
  if (!video.paused) {
    video.pause();
    return;
  }
  audition = null;
  previewState();
  try {
    if (video.ended || pos >= (kept.at(-1)?.end || project.duration) - 0.01)
      seek(kept[0]?.start || 0);
    skipOmitted();
    await video.play();
  } catch (error) {
    if (error.name !== 'AbortError') notice('视频播放失败。' + error.message);
  }
}
$('play').onclick = togglePlay;
$('stagePlay').onclick = togglePlay;
$('picture').onclick = event => {
  const key = (live || rendered) && layerAtPoint(event.clientX, event.clientY, pos);
  const hit = key && layers.find(layer => layer.id === key);
  if (hit) locateLayer(hit, true, pos);
  else togglePlay();
};
$('seek').oninput = () => {
  const time = Number($('seek').value);
  const useSource = (!!audition && !rendered);
  audition = null;
  seek(useSource ? time : outputToSource(time));
};
$('restart').onclick = async () => {
  if (!doc || !video.getAttribute('src')) return;
  audition = null;
  previewState();
  seek(kept[0]?.start || 0);
  try {
    await video.play();
  } catch (error) {
    notice(error.message);
  }
};
$('cc').onclick = () => {
  $('cc').setAttribute('aria-pressed', String($('cc').getAttribute('aria-pressed') !== 'true'));
  updateTime();
};
$('mute').onclick = () => {
  video.muted = !video.muted;
  $('mute').setAttribute('aria-pressed', String(video.muted));
  if (live) drawLive(pos);
  mediaState();
};
function controls() {
  const loaded = !!doc,
    locked = !loaded || saving;
  const changed = loaded && dirty();
  setPickerLocked(!!locked || conflict);
  $('undo').disabled = locked || !past.length;
  $('redo').disabled = locked || !future.length;
  $('saveStatus').textContent = !loaded
    ? '等待工程'
    : saving
      ? '保存中'
      : conflict
        ? '存在版本冲突'
        : changed
          ? '有未保存修改'
          : '已保存';
  $('saveStatus').classList.toggle('dirty', !!(changed || conflict));
  for (const btn of document.querySelectorAll('[data-action]')) btn.disabled = !!locked || conflict;
  previewState();
}
function paint() {
  if (!doc) return;
  try {
    refreshRanges();
  } catch (error) {
    notice(error.message);
  }
  renderLayers();
  updateTime();
  controls();
}
async function save() {
  clearTimeout(autoSaveTimer);
  if (!doc || saving || conflict || timelineDragging) return false;
  editRow?.finish();
  if (!document.activeElement?.closest('#layerTracks')) document.activeElement?.blur();
  if (!dirty()) return true;
  if (doc.subtitles.some((cue) => !cue.text || !cue.text.trim())) {
    notice('字幕文案不能为空。');
    return false;
  }
  saving = true;
  notice('');
  controls();
  try {
    const result = await api('project', {
      method: 'PUT',
      body: JSON.stringify({ revision: project.revision, ...doc }),
    });
    accept(result);
    if (exportJob && exportJob.revision !== result.revision) exportJob = null;
    return true;
  } catch (error) {
    conflict = error.status === 409;
    notice(
      conflict ? '保存未完成，磁盘工程已更新或正在运行任务。可备份当前修改后重新加载。' : error.message,
      conflict
    );
    return false;
  } finally {
    saving = false;
    paint();
  }
}
$('undo').onclick = () => undo();
$('redo').onclick = () => undo(true);
$('dismiss').onclick = () => {
  if (!conflict) notice('');
};
$('draftCopy').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }));
  const a = el('a');
  a.href = url;
  a.download = 'fango-cut-editor-draft.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('reload').onclick = () => {
  if (!dirty() || confirm('重新加载磁盘工程会丢弃未保存的修改。继续吗？')) load();
};
async function pollExport(active) {
  if (active !== exportJob) return;
  try {
    const state = await api('jobs/' + encodeURIComponent(active.id));
    if (active !== exportJob) return;
    if (state.state === 'running') {
      setTimeout(() => pollExport(active), 750);
      return;
    }
    exportJob = null;
    if (state.state === 'error') {
      $('log').textContent = state.log;
      $('logPanel').hidden = !state.log;
      notice('导出失败，请重试。');
    } else if (state.url) {
      latestResults = latestResults.filter(result => result.id !== state.id);
      latestResults.push(state);
    }
    controls();
    if (active.download && state.url && active.revision === project.revision && !dirty()) $('downloadVideo').click();
  } catch (error) {
    if (active !== exportJob) return;
    if (error.status !== 404) {
      setTimeout(() => pollExport(active), 1800);
      return;
    }
    exportJob = null;
    controls();
    notice('找不到这次导出，请重试。');
  }
}
async function exportMovie() {
  if (!doc || saving || !(await save()) || exportJob?.revision === project.revision) return;
  const active = { revision: project.revision, download: true };
  exportJob = active;
  notice('');
  $('logPanel').hidden = true;
  controls();
  try {
    const reply = await api('jobs', { method: 'POST', body: JSON.stringify({ action: 'render', revision: active.revision }) });
    active.id = reply.id;
    pollExport(active);
  } catch (error) {
    if (active !== exportJob) return;
    exportJob = null;
    controls();
    notice(error.message);
  }
}
document.querySelector('[data-action="render"]').onclick = exportMovie;
document.addEventListener('keydown', (event) => {
  const editing = event.target.closest('input,textarea,select,[contenteditable=true]');
  if ($('audioPicker').open || !doc || event.isComposing) return;
  if (event.metaKey || event.ctrlKey) {
    if (event.key.toLowerCase() === 's') {
      event.preventDefault();
      save();
    }
    if (!editing && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      undo(event.shiftKey);
    }
  } else if (!editing) {
    if (event.code === 'Space' && !event.target.closest('button,a,summary')) {
      event.preventDefault();
      togglePlay();
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      video.pause();
      seek(pos + (event.key === 'ArrowRight' ? 1 : -1) / (project.fps || 30));
    }
  }
});
window.addEventListener('beforeunload', (event) => {
  if (dirty()) {
    event.preventDefault();
    event.returnValue = '';
  }
});
async function load() {
  try {
    const [result, history] = await Promise.all([api('project'), api('jobs')]);
    video.pause();
    lastVoicedRender = null;
    layerKey = null;
    past = [];
    future = [];
    latestResults = [];
    latestResults = history.artifacts || [];
    if (history.preview && !latestResults.some((a) => a.id === history.preview.id))
      latestResults.push(history.preview);
    exportJob = null;
    audition = null;
    accept(result);
    notice('');
    paint();
    seek(0);
    const last = history.latest;
    if (last?.action === 'render' && last.state === 'running' && last.revision === project.revision) {
      exportJob = last;
      controls();
      pollExport(last);
    }
  } catch (error) {
    notice('打开工程失败。' + error.message);
    $('reload').hidden = false;
    controls();
  }
}
controls();
load();

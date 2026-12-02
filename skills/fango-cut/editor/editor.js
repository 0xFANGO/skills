import { drawLive, prepareLive, setLive } from '/live-monitor.js';
import { draftEffects, draftMusic, openAudioPicker, rememberProjectAudio, setPickerLocked } from '/audio-picker.js';
import { setEpisodeBgm } from '/editor-audio.mjs';
import { keptRanges } from '/edit-cuts.mjs';
// Fango Cut local workbench. Episode and cue objects are edited in place so
// renderer-specific fields survive operations which do not target them.
const $ = (id) => document.getElementById(id);
const video = $('video');
const names = {
  speaker: '主讲',
  'chapter-lead': '章节导入',
  'screen-focus': '录屏聚焦',
  'broll-full': '全屏插画',
  'broll-pip': '画中画',
};
const templates = {
  '': '基础画框',
  cornerNote: '角标注释',
  cornerChars: '四角大字',
  tiltAside: '侧身批注',
  splitStage: '分屏展示',
  splitWipe: '擦拭分屏',
  frostedBeat: '毛玻璃转折',
  circleAvatar: '圆形人像',
  framePullback: '镜头拉远',
  irisSignoff: '虹膜收尾',
};
const palettes = {
  Y1: '奶油芥末黄',
  Y2: '海盐冰川蓝',
  Y3: '开心果奶绿',
  Y4: '暖杏西柚粉',
  Y5: '长春花紫',
  Y6: '奶酪柠檬',
  Y7: '燕麦鲜奶白',
  Y8: '水洗丹宁蓝',
  B1: '孔版群青蓝',
  F4: '暖黄网格',
};
const taskName = {
  check: '工程质检',
  sheet: '构图样张',
  audio: '混音试听',
  render: '成片导出',
  frame: '合成帧',
};
let project,
  doc,
  saved,
  savedAudio,
  tab = 'scenes',
  inspector = 'scenes',
  selected = { scenes: 0, subtitles: 0 };
let pos = 0,
  job = null,
  saving = false,
  frame = null,
  conflict = false,
  draftDirty = false;
let past = [],
  future = [],
  historyStart = null,
  jobTimer,
  latestResults = [];
const scenes = () => doc.episode.scenes;
const list = (kind) => (kind === 'scenes' ? scenes() : doc.subtitles);
const start = (item, kind) => (kind === 'scenes' ? item.from : item.start);
const end = (item, kind) => (kind === 'scenes' ? item.to : item.end);
const round = (value) => Number(value.toFixed(4));
const copy = structuredClone;
const dirty = () => doc && (draftDirty || JSON.stringify(doc) !== saved);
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
function label(item, kind) {
  if (kind === 'subtitles') return item.text;
  return (
    item.title || item.note || templates[item.template] || item.template || names[item.mode] || item.mode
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
  draftDirty = false;
  conflict = false;
  $('projectName').textContent = result.projectName || doc.episode.title || '未命名工程';
  $('baked').hidden = !doc.episode.videoPrecomposed;
  $('format').textContent = project.fps ? Number(project.fps.toFixed(2)) + ' FPS' : '';
}
function checkpoint(snapshot) {
  if (snapshot === JSON.stringify(doc)) return;
  past.push(snapshot);
  if (past.length > 70) past.shift();
  future.length = 0;
}
function finishInput() {
  if (historyStart != null) {
    checkpoint(historyStart);
    queueSave();
  }
  historyStart = null;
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
let preferSource = false;
let pendingSeek = null;
let backgroundRender = null;
let previewTimer;
let previewGeneration = 0;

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
  const useRender = scriptView() && artifact && !preferSource && !audition && (!live || video.paused);
  const useLive = scriptView() && project.livePreview && project.videoUrl && !preferSource &&
    (!audition || audition.live) && !useRender && (!artifact || live || audition?.live);
  live = Boolean(useLive);
  const movie = audition ? audition.artifact : useRender ? artifact : null;
  setMedia(movie, true);
  const guideVoice = live && !project.hasAudio && lastVoicedRender?.ranges === JSON.stringify(kept) ? lastVoicedRender : null;
  setLive(live, project, doc, guideVoice);
  if (live) drawLive(pos);
  const current = backgroundRender?.revision === project.revision ? backgroundRender : null;
  const working = current?.state === 'running' || job?.action === 'render';
  const failed = current?.state === 'error';
  if (!frame)
    $('monitorTitle').textContent = scriptView()
      ? audition ? (audition.layerId ? '音效试听' : '单句试听') : live ? '实时预览' : rendered ? '成片预览' : '原片试剪'
      : '原片监看';
  $('sourceType').textContent = live ? '工程声音'
    : rendered ? rendered.hasAudio === false ? '无音轨' : '成片声音'
    : '原片原声';
  $('sourceType').setAttribute('aria-busy', String(!!working && !rendered));
  $('mediaSwitch').hidden = !artifact || !project.videoUrl;
  $('mediaSwitch').textContent = rendered ? '原片试剪' : '返回成片';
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
  generate.textContent =
    working || (live && !artifact && !failed) ? '正在更新成片…' : failed ? '重新生成成片' : '生成成片';
  generate.disabled = !!working || !!(live && !artifact && !failed) || saving || !!job || conflict;
  $('restart').disabled = $('play').disabled = !video.getAttribute('src');
  $('seek').setAttribute('aria-label', scriptView() && !audition ? '剪后播放位置' : '原片播放位置');
  mediaState();
}
function watchPreview(delay = 800) {
  clearTimeout(previewTimer);
  const generation = ++previewGeneration;
  previewTimer = setTimeout(async () => {
    try {
      const history = await api('jobs');
      if (generation !== previewGeneration || !project) return;
      latestResults = history.artifacts || [];
      if (history.preview && !latestResults.some((a) => a.id === history.preview.id))
        latestResults.push(history.preview);
      backgroundRender = history.latest?.action === 'render' ? history.latest : null;
      renderResults();
      previewState();
      updateTime(false);
      if (!project.hasAudio && scriptView()) renderScript();
      const failedHere =
        backgroundRender?.revision === project.revision && backgroundRender.state === 'error';
      if (!currentRender() && !failedHere) watchPreview(1400);
    } catch {
      if (generation === previewGeneration) watchPreview(2200);
    }
  }, delay);
}
$('mediaSwitch').onclick = () => {
  video.pause();
  audition = null;
  preferSource = !!rendered;
  previewState();
  updateTime(false);
};

const scriptView = () => document.body.dataset.view === 'script';
const scriptKind = () => (doc.subtitles.length ? 'subtitles' : 'scenes');

function setView(mode) {
  if (!doc) return;
  document.activeElement?.blur();
  video.pause();
  audition = null;
  preferSource = false;
  $('toolsMenu').open = false;
  document.body.dataset.view = mode;
  $('scriptMode').setAttribute('aria-pressed', String(scriptView()));
  $('timelineMode').setAttribute('aria-pressed', String(!scriptView()));
  setSource();
  paint();
}
$('scriptMode').onclick = () => setView('script');
$('timelineMode').onclick = () => setView('timeline');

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
function canCut(item) {
  const previous = item.omitted;
  item.omitted = true;
  try {
    return keptRanges(scenes(), project.duration, project.fps, doc.subtitles).length > 0;
  } catch {
    return false;
  } finally {
    if (previous === undefined) delete item.omitted;
    else item.omitted = previous;
  }
}

function queueSave() {
  clearTimeout(autoSaveTimer);
  if (dirty() && !job && !conflict && !saving)
    autoSaveTimer = setTimeout(() => {
      if (!editRow && !document.activeElement.closest('#fields')) void save();
    }, 450);
}

function changeCut(item) {
  if (!item.omitted && !canCut(item)) {
    notice('请至少保留一段画面。');
    return;
  }
  video.pause();
  audition = null;
  change(() => {
    if (item.omitted) delete item.omitted;
    else item.omitted = true;
  });
}

function openTextEditor(row, item, kind) {
  if (saving || job || editRow) return;
  video.pause();
  const original = kind === 'subtitles' ? item.text : item.title || '';
  const textButton = row.querySelector('.sentence-text');
  const editButton = row.querySelector('.edit-word');
  const input = el('textarea', 'sentence-input');
  input.setAttribute('aria-label', kind === 'subtitles' ? '修改字幕文字' : '修改镜头标题');
  input.rows = 2;
  input.value = original;
  textButton.hidden = true;
  textButton.after(input);
  editButton.textContent = '完成';
  const initial = JSON.stringify(doc);
  const field = kind === 'subtitles' ? 'text' : 'title';
  let finished = false;
  function finish(cancel = false) {
    if (finished) return;
    finished = true;
    const value = input.value.trim();
    if (cancel || (!value && kind === 'subtitles')) {
      if (!cancel && !value) notice('已保留原字幕。');
      if (original || kind === 'subtitles') item[field] = original;
      else delete item[field];
    } else item[field] = value;
    editRow = null;
    checkpoint(initial);
    textButton.hidden = false;
    input.remove();
    editButton.textContent = '改字';
    row.classList.remove('editing');
    textButton.textContent = label(item, kind);
    editButton.onclick = () => openTextEditor(row, item, kind);
    if (row.closest('#layerList')) renderLayers();
    updateTime(false);
    controls();
    renderResults();
    queueSave();
  }
  editRow = { finish };
  row.classList.add('editing');
  editButton.onpointerdown = (event) => event.preventDefault();
  editButton.onclick = () => finish();
  input.oninput = () => {
    item[field] = input.value;
    controls();
    updateTime(false);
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

async function listenTo(item, index, kind) {
  if (audition?.index === index && !video.paused) {
    video.pause();
    return;
  }
  video.pause();
  const from = start(item, kind),
    to = end(item, kind);
  const artifact = project.hasAudio && project.videoUrl ? null : currentRender();
  if (!artifact && !project.hasAudio) return;
  audition = { index, start: from, end: to, artifact };
  setMedia(artifact);
  seek(from, { sync: false });
  previewState();

  try {
    await video.play();
  } catch (error) {
    audition = null;
    notice(error.message);
  }
  markSentence();
}

const layerNames = { image: '图片', subtitle: '字幕', sfx: '音效' };
let layerFilter = 'all';
let layerKey = null;
let layerRows = [];
let layers = [];

function setPanel(panel) {
  editRow?.finish();
  document.body.dataset.panel = panel;
  $('elementsPane').hidden = panel !== 'layers';
  $('transcriptPane').hidden = panel !== 'transcript';
  $('layerTimeline').hidden = panel !== 'layers';
  $('layerMode').setAttribute('aria-pressed', String(panel === 'layers'));
  $('transcriptMode').setAttribute('aria-pressed', String(panel === 'transcript'));
  if (doc) paint();
}
$('layerMode').onclick = () => setPanel('layers');
$('transcriptMode').onclick = () => setPanel('transcript');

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
  }));
  return [...images, ...effects, ...captions].sort((a, b) => a.from - b.from);
}

function layerTime(layer) {
  const from = sourceToOutput(layer.from),
    to = sourceToOutput(layer.to);
  return clock(from) + (to - from >= 1 / project.fps ? ' – ' + clock(to) : '');
}

function locateLayer(layer, reveal = false) {
  video.pause();
  audition = null;
  preferSource = false;
  previewState();
  layerKey = layer.id;
  // Pick a retained frame when an element extends across a cut.
  const visible = kept.find((range) => range.end > layer.from && range.start < layer.to);
  const from = visible ? Math.max(layer.from, visible.start) : layer.from;
  const to = visible ? Math.min(layer.to, visible.end) : layer.to;
  // Image entrances often start transparent; land where the image can be inspected.
  const inside = layer.kind === 'image' ? Math.min(0.6, (to - from) / 2) : 0;
  const target = visible && pos >= from + inside && pos < to ? pos : from + inside;
  seek(target, { sync: false });
  if (reveal) {
    if (layerFilter !== 'all' && layerFilter !== layer.kind) layerFilter = layer.kind;
    renderLayerList();
    const selectedRow = layerRows.find((entry) => entry.layer.id === layer.id)?.row;
    if (selectedRow) {
      const list = $('layerList');
      list.scrollTop += selectedRow.getBoundingClientRect().top - list.getBoundingClientRect().top;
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
  audition = { index: -1, layerId: layer.id, start: from, end: to, artifact, live: useLiveSound };
  previewState();
  seek(from, { sync: false });
  try {
    await video.play();
  } catch (error) {
    audition = null;
    if (error.name !== 'AbortError') notice(error.message);
  }
}

function toggleLayer(layer) {
  if (saving || job || conflict) return;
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
  if (saving || job || conflict) return;
  video.pause();
  audition = null;
  const current = layer ? layer.assetId : draftMusic(project, doc.episode)?.id;
  openAudioPicker(layer ? 'sfx' : 'bgm', current, (asset) => {
    if (saving || job || conflict) {
      notice('工程正在保存或处理，请稍后再选。');
      return;
    }
    preferSource = false;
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
        seek(bed.from || 0, { sync: false });
      void togglePlay();
    }
  });
}
function renderMusic() {
  const music = draftMusic(project, doc.episode);
  const from = music ? sourceToOutput(music.from || 0) : 0;
  $('musicSpan').textContent = from > 0 ? clock(from) + ' – ' + clock(outputDuration) : '全片 ' + clock(outputDuration);
  $('musicTitle').textContent = music ? (music.title || music.id || '工程配乐') + (music.unavailable ? '（素材不可用）' : '') : '未添加';
  $('musicBed').classList.toggle('has-music', !!music);
  $('pickBgm').textContent = music ? '更换' : '选择音乐';
  $('pickBgm').setAttribute('aria-label', music ? '更换背景音乐' : '选择背景音乐');
  $('pickBgm').disabled = $('removeBgm').disabled = saving || !!job || conflict;
  $('removeBgm').hidden = !music;
}
$('pickBgm').onclick = () => editAudio();
$('removeBgm').setAttribute('aria-label', '移除背景音乐');
$('removeBgm').onclick = () => {
  if (saving || job || conflict) return;
  preferSource = false;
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
          openTextEditor(row, layer.cue, 'subtitles');
        },
        'edit-word'
      );
      edit.title = '修改字幕文字';
    } else {
      edit = action(layer.removed ? '恢复' : '移除', () => toggleLayer(layer), 'remove-layer');
      edit.title =
        (layer.removed ? '恢复' : '从成片移除') + '这' + (layer.kind === 'image' ? '张图片' : '条音效');
    }
    edit.disabled = saving || !!job || conflict;
    const buttons = el('div', 'layer-actions');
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

function renderLayerTracks() {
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
      bar.title = name + ' · ' + layer.title + ' · ' + layerTime(layer);
      bar.setAttribute('aria-label', bar.title);
      bar.classList.toggle('removed', !!layer.removed);
      bar.style.left = Math.min(99.65, (from / duration) * 100) + '%';
      bar.style.width = Math.min(100, ((to - from) / duration) * 100) + '%';
      bar.style.top = level * 20 + 3 + 'px';
      track.append(bar);
    }
    track.style.height = Math.max(1, levels.length) * 20 + 6 + 'px';
    track.onclick = (event) => {
      if (event.target !== track) return;
      const rect = track.getBoundingClientRect();
      video.pause();
      seek(outputToSource(((event.clientX - rect.left) / rect.width) * duration));
    };
    tracks.append(label, track);
  }
  const music = draftMusic(project, doc.episode);
  if (music?.url) {
    const label = action('配乐', () => editAudio(), 'layer-lane-name');
    label.setAttribute('aria-label', '更换时间线上的背景音乐');
    const track = el('div', 'layer-lane music-lane');
    label.dataset.kind = track.dataset.kind = 'bgm';
    let start = music.from || 0;
    const addSpan = (end) => {
      const left = sourceToOutput(start), right = sourceToOutput(end);
      if (right <= left) return;
      const bar = action(music.title || music.id || '背景音乐', () => { video.pause(); seek(outputToSource(left)); }, 'layer-clip');
      bar.title = '配乐 · ' + bar.textContent + ' · ' + clock(left) + ' – ' + clock(right);
      bar.style.left = left / duration * 100 + '%';
      bar.style.width = (right - left) / duration * 100 + '%';
      track.append(bar);
    };
    for (const range of music.muteRanges || []) {
      addSpan(range.from);
      start = Math.max(start, range.to);
    }
    addSpan(project.duration);
    tracks.append(label, track);
  }
  $('layerTracks').replaceChildren(tracks);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => el('span', '', clock(duration * f)));
  $('layerRuler').replaceChildren(...ticks);
}

function updateLayerTime() {
  if (!doc || !scriptView() || document.body.dataset.panel !== 'layers') return;
  $('layerTimelineClock').textContent = clock(sourceToOutput(pos)) + ' / ' + clock(outputDuration);
  $('layerTracks').style.setProperty(
    '--playhead',
    (outputDuration ? (sourceToOutput(pos) / outputDuration) * 100 : 0) + '%'
  );
  for (const { layer, row } of layerRows) {
    row.classList.toggle('selected', layer.id === layerKey);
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
  const active = $('layerTracks').querySelector('.selected');
  if (active?.dataset.layer !== layerKey) {
    active?.classList.remove('selected');
    if (layerKey)
      $('layerTracks')
        .querySelector('[data-layer="' + CSS.escape(layerKey) + '"]')
        ?.classList.add('selected');
  }
}

function renderLayers() {
  if (editRow || document.body.dataset.panel !== 'layers') return;
  layers = projectLayers();
  renderMusic();
  renderLayerList();
  renderLayerTracks();
}

function renderScript() {
  if (!scriptView() || editRow || document.body.dataset.panel !== 'transcript') return;
  const kind = scriptKind(),
    items = list(kind),
    fragment = document.createDocumentFragment();
  $('scriptTitle').textContent = kind === 'subtitles' ? '口播稿' : '镜头清单';
  const shorten = (t) => (t < 60 ? Number(t.toFixed(2)) + ' 秒' : clock(t));
  $('scriptStats').textContent =
    outputDuration < project.duration - 0.001
      ? '原片 ' + shorten(project.duration) + ' → 剪后 ' + shorten(outputDuration)
      : items.length + (kind === 'subtitles' ? ' 句' : ' 镜') + ' · ' + shorten(project.duration);
  const artifact = currentRender();
  items.forEach((item, i) => {
    const from = start(item, kind),
      to = end(item, kind);
    const keptSeconds = sourceToOutput(to) - sourceToOutput(from);
    const inherited = kind === 'subtitles' && !item.omitted && keptSeconds < 0.5 / project.fps;
    const cut = item.omitted || inherited;
    const row = el('article', 'sentence');
    row.classList.toggle('is-cut', !!cut);
    row.dataset.index = i;
    const head = el('div', 'sentence-meta');
    const time = el('time', '', clock(from));
    const hear = action('▶ 试听', () => listenTo(item, i, kind), 'listen');
    hear.setAttribute(
      'aria-label',
      '试听' + (kind === 'subtitles' ? '第 ' + (i + 1) + ' 句' : '镜头 ' + (i + 1))
    );
    head.append(hear, time);
    const body = el('div', 'sentence-body');
    const textButton = action(label(item, kind), () => listenTo(item, i, kind), 'sentence-text');
    if (!(project.videoUrl && project.hasAudio) && !(artifact && artifact.hasAudio !== false && !cut)) {
      hear.disabled = true;
      textButton.disabled = true;
    }
    const actions = el('div', 'sentence-actions');
    const edit = action('改字', () => openTextEditor(row, item, kind), 'edit-word');
    const toggle = action(
      inherited ? '查看已剪镜头' : cut ? '恢复' : '剪掉',
      () => {
        if (inherited) {
          const s = scenes().findIndex((scene) => scene.omitted && scene.from < to && from < scene.to);
          if (s >= 0) {
            setView('timeline');
            selectItem('scenes', s);
          }
        } else changeCut(item);
      },
      'cut-toggle'
    );
    edit.disabled = toggle.disabled = saving || !!job || conflict;
    actions.append(edit, toggle);
    body.append(textButton, actions);
    row.append(head, body);
    fragment.append(row);
  });
  $('sentenceList').replaceChildren(fragment);
  markSentence();
}
let activeRow = null;
function markSentence() {
  if (!doc || !scriptView() || document.body.dataset.panel !== 'transcript') return;
  const index = audition && !video.paused ? audition.index : atIndex(scriptKind());
  const row = index < 0 ? null : $('sentenceList').children[index];
  if (activeRow !== row) {
    activeRow?.classList.remove('is-active');
    row?.classList.add('is-active');
    if (row && !video.paused && !audition && !editRow && !document.activeElement.closest('#sentenceList')) {
      const list = $('sentenceList');
      const r = row.getBoundingClientRect(),
        box = list.getBoundingClientRect();
      if (r.bottom > box.bottom || r.top < box.top)
        list.scrollTop += r.top - box.top - list.clientHeight / 3;
    }
    activeRow = row;
  }
  const playing = $('sentenceList').querySelector('.is-listening');
  const next = audition && !video.paused ? row : null;
  if (playing !== next) {
    if (playing) {
      playing.classList.remove('is-listening');
      playing.querySelector('.listen').textContent = '▶ 试听';
    }
    if (next) {
      next.classList.add('is-listening');
      next.querySelector('.listen').textContent = 'Ⅱ 暂停';
    }
  }
}
function change(edit) {
  if (saving || job) return;
  finishInput();
  const before = JSON.stringify(doc);
  if (audition?.artifact) audition = null;
  edit();
  checkpoint(before);
  paint();
  queueSave();
}
function undo(redo = false) {
  if (saving || job || !doc) return;
  finishInput();
  const stack = redo ? future : past;
  if (!stack.length) return;
  (redo ? past : future).push(JSON.stringify(doc));
  audition = null;
  doc = JSON.parse(stack.pop());
  draftDirty = false;
  notice('');
  paint();
  queueSave();
}
function setSource() {
  frame = null;
  $('composition').hidden = true;
  $('frameInfo').hidden = true;
  $('picture').hidden = false;
}
function showFrame(result) {
  video.pause();
  frame = result;
  $('picture').hidden = true;
  $('composition').src = result.url;
  $('composition').hidden = false;
  $('frameInfo').hidden = false;
  $('monitorTitle').textContent = '合成帧预览';
  updateFrameStatus();
}
function updateFrameStatus() {
  if (!frame) return;
  const stale = frame.revision !== project.revision || dirty();
  $('frameInfo').querySelector('span').textContent = clock(frame.at) + (stale ? ' · 修改前' : ' · 已合成');
}
function seek(time, { sync = true } = {}) {
  if (!project) return;
  setSource();
  pos = Math.max(0, Math.min(project.duration, Number(time) || 0));
  const t = rendered ? sourceToOutput(pos) : pos;
  if (!video.readyState) pendingSeek = t;
  else if (Math.abs(video.currentTime - t) > 0.001) video.currentTime = t;
  updateTime(sync);
}
function selectItem(kind, index, jump = true, time) {
  const item = list(kind)[index];
  if (!item) return;
  finishInput();
  if (jump) {
    video.pause();
    seek(time ?? start(item, kind), { sync: false });
  }
  tab = inspector = kind;
  selected[kind] = index;
  paint(false);
}
function atIndex(kind) {
  return list(kind).findIndex((item) => start(item, kind) <= pos && pos < end(item, kind));
}
function updateTime(sync = true) {
  if (!doc) return;
  if (live) drawLive(pos);
  const outputClock = scriptView() && (!audition || rendered);
  const clockTime = outputClock ? sourceToOutput(pos) : pos;
  const total = outputClock ? outputDuration : project.duration;
  $('duration').textContent = clock(total);
  $('now').textContent = clock(clockTime);
  $('seek').max = total;
  $('seek').value = clockTime;
  markSentence();
  updateLayerTime();
  $('playhead').style.left = (100 * pos) / project.duration + '%';
  const subIndex = atIndex('subtitles');
  const caption = $('caption');
  const cue = doc.subtitles[subIndex];
  caption.textContent = cue && (!cue.omitted || audition) ? cue.text : '';
  caption.hidden = live || !!rendered || !caption.textContent || $('cc').getAttribute('aria-pressed') !== 'true';
  if (
    !scriptView() &&
    sync &&
    inspector !== 'project' &&
    !document.activeElement.closest('#fields') &&
    !draftDirty
  ) {
    const index = tab === 'subtitles' ? subIndex : atIndex('scenes');
    if (index >= 0 && index !== selected[tab]) {
      selected[tab] = index;
      renderItems();
      renderTracks();
      renderFields();
      controls();
    }
  }
  updateEditButtons();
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
  $('videoHint').textContent = '浏览器未能播放原片。可生成合成帧或构图样张检查画面。';
  $('videoHint').hidden = false;
});
function mediaState() {
  const label = video.paused
    ? rendered
      ? '播放成片'
      : live ? '播放预览'
      : audition
        ? '试听'
        : scriptView()
          ? '播放试剪'
          : '播放'
    : '暂停';
  $('play').textContent = (video.paused ? '▶ ' : 'Ⅱ ') + label;
  $('play').setAttribute('aria-label', label);
  $('stagePlay').hidden = (live && (dirty() || past.length > 0)) || !video.paused || !doc || !video.getAttribute('src') || !scriptView() || !!frame;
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
    updateTime(false);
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
  setSource();
  try {
    if (video.ended || pos >= (kept.at(-1)?.end || project.duration) - 0.01)
      seek(scriptView() ? kept[0]?.start || 0 : 0);
    skipOmitted();
    await video.play();
  } catch (error) {
    if (error.name !== 'AbortError') notice('视频播放失败。' + error.message);
  }
}
$('play').onclick = togglePlay;
$('stagePlay').onclick = togglePlay;
$('picture').onclick = () => {
  if (scriptView()) togglePlay();
};
$('source').onclick = setSource;
$('seek').oninput = () => {
  const time = Number($('seek').value);
  const useSource = (!!audition && !rendered) || !scriptView();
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
  updateTime(false);
};
$('mute').onclick = () => {
  video.muted = !video.muted;
  $('mute').setAttribute('aria-pressed', String(video.muted));
  if (live) drawLive(pos);
  mediaState();
};
function renderItems() {
  const isScene = tab === 'scenes',
    items = list(tab),
    search = $('search').value.trim().toLowerCase();
  $('itemCount').textContent = items.length;
  $('scenesTab').setAttribute('aria-pressed', String(isScene));
  $('subsTab').setAttribute('aria-pressed', String(!isScene));
  $('search').placeholder = isScene ? '搜索镜头或文案' : '搜索字幕';
  $('addItem').textContent = isScene ? '＋ 在播放头添加镜头' : '＋ 在播放头添加字幕';
  const fragment = document.createDocumentFragment();
  items.forEach((item, i) => {
    const id = isScene ? item.id || '#' + (i + 1) : String(i + 1).padStart(2, '0');
    const title = label(item, tab);
    if (!(id + ' ' + title + ' ' + (item.note || '')).toLowerCase().includes(search)) return;
    const b = action('', () => selectItem(tab, i), 'item' + (item.omitted ? ' omitted' : ''));
    b.setAttribute('aria-current', String(i === selected[tab] && inspector === tab));
    const small = el('small');
    small.append(el('span', '', id), el('span', '', clock(start(item, tab))));
    b.append(small, el('strong', '', (item.omitted ? '剪掉 · ' : '') + title));
    b.title = title;
    fragment.append(b);
  });
  if (!fragment.childNodes.length)
    fragment.append(
      el(
        'p',
        'empty',
        search ? '没有匹配的条目' : isScene ? '当前工程没有镜头' : '尚无字幕，可在播放头处添加'
      )
    );
  $('items').replaceChildren(fragment);
}
let peaks = [];
function drawWaveform() {
  const canvas = $('wave');
  const width = Math.max(1, Math.min(8192, Math.round(canvas.clientWidth)));
  canvas.width = width;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#7893ba';
  for (let x = 0; x < width && peaks.length; x++) {
    const begin = Math.floor((x * peaks.length) / width);
    const end = Math.min(peaks.length, Math.max(begin + 1, Math.ceil(((x + 1) * peaks.length) / width)));
    let peak = 0;
    for (let i = begin; i < end; i++) peak = Math.max(peak, peaks[i]);
    const height = Math.max(1, Math.round(23 * Math.sqrt(peak / 255)));
    ctx.fillRect(x, 24 - height, 1, height * 2);
  }
}
new ResizeObserver(drawWaveform).observe($('wave'));
function renderTracks() {
  const width = Number($('zoom').value),
    duration = project.duration || 1;
  $('trackArea').style.width = width * 100 + '%';
  const labels = document.createDocumentFragment();
  const count = Math.min(100, Math.max(2, Math.floor(($('timelineScroll').clientWidth * width) / 95)));
  for (let i = 0; i < count; i++) {
    const time = clock((duration * i) / count);
    const tick = el('span', 'tick', duration / count < 1 ? time : time.slice(0, 5));
    tick.style.left = (i / count) * 100 + '%';
    labels.append(tick);
  }
  $('ruler').replaceChildren(labels);
  for (const [kind, container] of [
    ['scenes', 'sceneTrack'],
    ['subtitles', 'subTrack'],
  ]) {
    const fragment = document.createDocumentFragment();
    for (const [i, item] of list(kind).entries()) {
      const from = start(item, kind),
        to = end(item, kind);
      const name = kind === 'scenes' ? (item.id || i + 1) + '  ' + label(item, kind) : item.text;
      const b = action(
        name,
        (event) => {
          event.stopPropagation();
          const box = $('trackArea').getBoundingClientRect();
          const clicked = event.detail ? ((event.clientX - box.left) / box.width) * duration : from;
          selectItem(kind, i, true, Math.min(Math.max(from, clicked), Math.max(from, to - 0.001)));
        },
        'clip'
      );
      b.classList.toggle('selected', inspector === kind && i === selected[kind]);
      b.classList.toggle('sub', kind === 'subtitles');
      b.classList.toggle('omitted', !!item.omitted);
      b.title = clock(from) + ' — ' + clock(to) + ' · ' + name;
      b.style.left = (100 * from) / duration + '%';
      b.style.width = (100 * (to - from)) / duration + '%';
      fragment.append(b);
    }
    $(container).replaceChildren(fragment);
  }
  $('timelineStats').textContent = scenes().length + ' 镜 · 成片 ' + clock(outputDuration);
}
for (const id of ['ruler', 'sceneTrack', 'subTrack', 'wave']) {
  $(id).onclick = (event) => {
    const box = $('trackArea').getBoundingClientRect();
    seek(((event.clientX - box.left) / box.width) * project.duration);
  };
}
$('zoom').oninput = () => doc && renderTracks();
new ResizeObserver(() => {
  if (doc) renderTracks();
}).observe($('timelineScroll'));
function switchTab(kind) {
  tab = inspector = kind;
  $('search').value = '';
  paint(false);
}
$('scenesTab').onclick = () => switchTab('scenes');
$('subsTab').onclick = () => switchTab('subtitles');
$('projectTab').onclick = () => {
  if (doc) {
    inspector = inspector === 'project' ? tab : 'project';
    paint(false);
  }
};
$('search').oninput = () => doc && renderItems();
function inputField(container, text, value, options, onEdit) {
  const wrap = el('label', '', text),
    type = options.type || 'text';
  let input;
  if (options.choices) {
    input = el('select');
    const choices = new Map(Object.entries(options.choices));
    if (!choices.has(String(value ?? ''))) choices.set(String(value ?? ''), String(value ?? ''));
    for (const [key, caption] of choices) {
      const option = el('option', '', caption);
      option.value = key;
      input.append(option);
    }
  } else if (type === 'textarea') input = el('textarea');
  else {
    input = el('input');
    input.type = type;
    if (type === 'number') {
      input.step = 'any';
      input.min = '0';
      input.max = project.duration;
    }
  }
  input.value = value ?? '';
  input.disabled = !!job || saving;
  wrap.append(input);
  container.append(wrap);
  input.onfocus = () => {
    finishInput();
    historyStart = JSON.stringify(doc);
  };
  const edit = () => {
    if (historyStart === null) historyStart = JSON.stringify(doc);
    onEdit(type === 'number' ? input.valueAsNumber : input.value, input);
    try {
      refreshRanges();
    } catch {
      /* An invalid draft stays editable until saved. */
    }
    renderItems();
    renderTracks();
    controls();
    updateTime(false);
    renderResults();
  };
  if (type === 'number') {
    input.oninput = () => {
      draftDirty = true;
      controls();
    };
    input.onchange = () => {
      draftDirty = false;
      edit();
    };
  } else input.oninput = edit;
  input.onblur = () => {
    finishInput();
    controls();
  };
  return input;
}
function timeFields(container, item, kind, index) {
  const pair = el('div', 'pair');
  container.append(pair);
  const isScene = kind === 'scenes',
    first = isScene ? 'from' : 'start',
    last = isScene ? 'to' : 'end';
  for (const key of [first, last]) {
    inputField(
      pair,
      (key === first ? '开始' : '结束') + '（秒）',
      item[key],
      { type: 'number' },
      (value, input) => {
        const items = list(kind),
          prev = items[index - 1],
          next = items[index + 1];
        const linksPrev = key === first && isScene && prev && Math.abs(prev.to - item.from) < 0.0001;
        const linksNext = key === last && isScene && next && Math.abs(next.from - item.to) < 0.0001;
        const lo =
          key === last ? item[first] + 0.0001 : linksPrev ? prev[first] + 0.0001 : prev?.[last] || 0;
        const hi =
          key === first
            ? item[last] - 0.0001
            : linksNext
              ? next[last] - 0.0001
              : (next?.[first] ?? project.duration);
        if (!Number.isFinite(value) || value < lo || value > hi) {
          input.value = item[key];
          notice('切点超出可用范围（' + round(lo) + ' 至 ' + round(hi) + ' 秒），已还原。');
          return;
        }
        item[key] = round(value);
        if (linksPrev) prev.to = item.from;
        if (linksNext) next.from = item.to;
      }
    );
  }
}
const captionFields = {
  topText: '上方文案',
  bottomText: '下方文案',
  caption: '图注',
  badge: '徽标',
  arcText: '弧线文字',
  chars: '角字',
  handle: '账号落款',
  cta: '收尾文案',
  subnote: '小注',
  pill: '标签',
};
function renderFields() {
  const box = $('fields'),
    fragment = document.createDocumentFragment();
  $('projectTab').setAttribute('aria-pressed', String(inspector === 'project'));
  if (inspector === 'project') {
    const ep = doc.episode;
    fragment.append(el('h3', '', '工程设置'), el('p', 'detail-tag', project.projectName));
    inputField(fragment, '工程标题', ep.title, {}, (v) => (ep.title = v));
    if (!ep.videoPrecomposed && typeof ep.coverTitle === 'string')
      inputField(fragment, '封面标题', ep.coverTitle, {}, (v) => (ep.coverTitle = v));
    if (!ep.videoPrecomposed && (!ep.theme || ep.theme === 'framed-ip') && typeof ep.palette !== 'object') {
      inputField(
        fragment,
        '主题配色',
        ep.palette || '',
        {
          choices: {
            '': '主题默认',
            ...Object.fromEntries(Object.entries(palettes).map(([k, v]) => [k, k + ' · ' + v])),
          },
        },
        (v) => {
          if (v) ep.palette = v;
          else delete ep.palette;
        }
      );
    }
  } else {
    const kind = inspector,
      index = selected[kind],
      item = list(kind)[index];
    if (!item)
      fragment.append(el('p', 'empty', kind === 'scenes' ? '请选择一个镜头' : '请选择或添加一条字幕'));
    else if (kind === 'scenes') {
      fragment.append(
        el('h3', '', item.id || '镜头 ' + (index + 1)),
        el(
          'p',
          'detail-tag',
          (names[item.mode] || item.mode) + (item.template ? ' / ' + item.template : '')
        )
      );
      timeFields(fragment, item, kind, index);
      const portrait = !['landscape', '16:9', '4:3', 'standard'].includes(
        doc.episode.orientation || doc.episode.aspect
      );
      if (
        !doc.episode.videoPrecomposed &&
        item.mode === 'speaker' &&
        portrait &&
        (!doc.episode.theme || doc.episode.theme === 'framed-ip')
      ) {
        inputField(fragment, '镜头版式', item.template || '', { choices: templates }, (v) => {
          if (v) item.template = v;
          else delete item.template;
        });
      }
      inputField(fragment, '镜头标题', item.title, {}, (v) => (item.title = v));
      for (const [k, name] of Object.entries(captionFields)) {
        if (typeof item[k] === 'string') inputField(fragment, name, item[k], {}, (v) => (item[k] = v));
      }
      inputField(fragment, '分镜备注', item.note, { type: 'textarea' }, (v) => (item.note = v));
      const cutButton = action(
        item.omitted ? '恢复这段' : '剪掉这段',
        () => {
          changeCut(item);
        },
        'danger'
      );
      cutButton.disabled = saving || !!job;
      fragment.append(cutButton);
    } else {
      fragment.append(
        el('h3', '', '字幕 ' + String(index + 1).padStart(2, '0')),
        el('p', 'detail-tag', clock(item.start) + ' — ' + clock(item.end))
      );
      timeFields(fragment, item, kind, index);
      inputField(fragment, '字幕文案', item.text, { type: 'textarea' }, (v) => (item.text = v));
      const del = action('删除此字幕', () => change(() => doc.subtitles.splice(index, 1)), 'danger');
      del.disabled = saving || !!job;
      fragment.append(del);
    }
  }
  box.replaceChildren(fragment);
}
function newId() {
  const ids = new Set(scenes().map((s) => s.id));
  let n = 1;
  while (ids.has('S' + String(n).padStart(2, '0'))) n++;
  return 'S' + String(n).padStart(2, '0');
}
function splitAt(index, time, plain = false) {
  const scene = scenes()[index];
  const t = round(Math.round(time * project.fps) / project.fps);
  if (!scene || !(t > scene.from && t < scene.to)) {
    notice('请把播放头移到镜头内部，切点两侧各保留一帧。');
    return;
  }
  // Embedded clips and opening cards carry offsets relative to their scene.
  // The editor keeps these in the first half; show the replacement before editing.
  if (scene.opening?.card && scene.opening.card.to > t) {
    notice('开场浮卡跨过切点，请将播放头移到浮卡结束后再分割。');
    return;
  }
  const basic = plain || scene.clip || scene.clipAnnotations || scene.opening;
  if (
    basic &&
    (scene.template || scene.mode !== 'speaker' || scene.opening || scene.clip || scene.clipAnnotations) &&
    !confirm('前半段保留当前版式及素材，后半段使用基础画框。继续分割吗？')
  )
    return;
  change(() => {
    const next = basic ? { mode: 'speaker', ...(scene.omitted ? { omitted: true } : {}) } : copy(scene);
    Object.assign(next, { id: newId(), from: t, to: scene.to });
    scene.to = t;
    scenes().splice(index + 1, 0, next);
    selected.scenes = index + 1;
    inspector = tab = 'scenes';
  });
}
function addItem() {
  const isScene = tab === 'scenes',
    items = list(tab),
    t = round(pos);
  if (t >= project.duration) {
    notice('请把播放头移到原片结束之前。');
    return;
  }
  const i = atIndex(tab);
  if (i !== -1 && isScene) {
    splitAt(i, t, true);
    return;
  }
  if (i !== -1) {
    notice('当前位置已有字幕，请在字幕间隙添加。');
    return;
  }
  const after = items.findIndex((it) => start(it, tab) > t);
  const stop = after === -1 ? project.duration : start(items[after], tab);
  const insert = after === -1 ? items.length : after;
  change(() => {
    const item = isScene
      ? { id: newId(), mode: 'speaker', from: t, to: stop }
      : { text: '新字幕', start: t, end: round(Math.min(t + 2, stop)) };
    items.splice(insert, 0, item);
    selected[tab] = insert;
    inspector = tab;
  });
}
function merge() {
  const index = selected.scenes,
    left = scenes()[index],
    right = scenes()[index + 1];
  if (!left || !right || inspector !== 'scenes') return;
  if (
    !confirm('合并将采用 ' + (left.id || '当前镜头') + ' 的版式、文案和剪除状态，覆盖后一镜设置。继续吗？')
  )
    return;
  change(() => {
    left.to = right.to;
    scenes().splice(index + 1, 1);
  });
}
$('addItem').onclick = addItem;
$('split').onclick = () => splitAt(selected.scenes, pos);
$('merge').onclick = merge;
function updateEditButtons() {
  if (!doc) return;
  const s = scenes()[selected.scenes],
    locked = job || saving || inspector !== 'scenes';
  $('split').disabled = !!locked || !s || round(pos) <= s.from || round(pos) >= s.to;
  $('merge').disabled =
    !!locked ||
    !s ||
    selected.scenes >= scenes().length - 1 ||
    (s.omitted && scenes().filter((scene, i) => i !== selected.scenes + 1 && !scene.omitted).length === 0);
}
function controls() {
  const loaded = !!doc,
    locked = !loaded || saving || !!job;
  const changed = loaded && dirty();
  setPickerLocked(!!locked || conflict);
  $('save').disabled = locked || !changed || conflict;
  $('undo').disabled = locked || (!past.length && historyStart === null);
  $('redo').disabled = locked || !future.length;
  $('addItem').disabled = !!locked;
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
  updateEditButtons();
  updateFrameStatus();
  previewState();
}
function paint(resetInputs = true) {
  if (!doc) return;
  for (const key of ['scenes', 'subtitles'])
    selected[key] = Math.min(Math.max(0, selected[key]), Math.max(0, list(key).length - 1));
  if (resetInputs) finishInput();
  try {
    refreshRanges();
  } catch (error) {
    notice(error.message);
  }
  if (!scriptView()) {
    renderItems();
    renderFields();
    renderTracks();
  } else if (document.body.dataset.panel === 'layers') renderLayers();
  else renderScript();
  updateTime(false);
  controls();
  renderResults();
}
async function save() {
  clearTimeout(autoSaveTimer);
  if (!doc || saving || job || conflict) return false;
  editRow?.finish();
  document.activeElement?.blur();
  finishInput();
  if (!dirty()) return true;
  if (doc.subtitles.some((cue) => !cue.text || !cue.text.trim())) {
    notice('字幕文案不能为空。');
    return false;
  }
  saving = true;
  notice('');
  controls();
  renderFields();
  try {
    const result = await api('project', {
      method: 'PUT',
      body: JSON.stringify({ revision: project.revision, ...doc }),
    });
    accept(result);
    watchPreview(150);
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
$('save').onclick = save;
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
function renderResults() {
  const fragment = document.createDocumentFragment();
  for (const result of latestResults) {
    const old = result.revision !== project.revision || dirty();
    if (scriptView()) continue;
    const label =
      (result.action === 'render' ? '成片' : taskName[result.action]) + (old ? '（修改前）' : '');
    if (result.url) {
      fragment.append(
        action(
          (result.action === 'render' ? '播放' : '查看') + label,
          () => review(result, label),
          'artifact'
        )
      );
      const a = el('a', 'artifact', '下载' + label);
      a.href = result.url;
      a.download = '';
      fragment.append(a);
    }
    if (result.srtUrl) {
      const a = el('a', 'artifact', '下载 SRT' + (old ? '（修改前）' : ''));
      a.href = result.srtUrl;
      a.download = '';
      fragment.append(a);
    }
  }
  $('results').replaceChildren(fragment);
}
function review(result, title) {
  video.pause();
  const kind =
    result.action === 'sheet' || result.action === 'frame'
      ? 'img'
      : result.action === 'audio'
        ? 'audio'
        : 'video';
  const media = el(kind);
  media.src = result.url;
  if (kind === 'img') media.alt = title;
  else media.controls = true;
  $('reviewTitle').textContent = title;
  $('reviewMedia').replaceChildren(media);
  $('review').showModal();
}
$('closeReview').onclick = () => $('review').close();
$('review').onclose = () => $('reviewMedia').replaceChildren();
async function pollJob() {
  const active = job;
  if (!active) return;
  try {
    const state = await api('jobs/' + encodeURIComponent(active.id));
    if (job !== active) return;
    $('log').textContent = Array.isArray(state.log) ? state.log.join('\n') : String(state.log || '');
    $('logPanel').hidden = !$('log').textContent || (scriptView() && state.state !== 'error');
    if (state.state === 'running') {
      jobTimer = setTimeout(pollJob, 750);
      return;
    }
    job = null;
    controls();
    renderFields();
    if (state.state === 'error') {
      $('jobStatus').textContent = taskName[active.action] + '失败';
      $('logPanel').open = true;
      notice('任务失败，请查看任务日志并修正后重试。');
      return;
    }
    $('jobStatus').textContent =
      active.action === 'render' ? '视频已导出' : taskName[active.action] + '完成';
    if (state.url || state.srtUrl) {
      const artifact = { ...active, ...state };
      latestResults = latestResults.filter((r) => r.action !== artifact.action);
      latestResults.push(artifact);
      renderResults();
      if (active.action === 'frame' && state.url) showFrame(artifact);
      if (active.action === 'sheet' || active.action === 'audio') review(artifact, taskName[active.action]);
    }
  } catch (error) {
    if (job !== active) return;
    if (error.status === 404) {
      job = null;
      controls();
      renderFields();
      notice('任务记录不存在，请重新运行。');
      return;
    }
    $('jobStatus').textContent = '读取任务状态失败，正在重连…';
    jobTimer = setTimeout(pollJob, 1800);
  }
}
async function runJob(which) {
  if (job || saving || !doc) return;
  if (which === 'render') {
    if (!(await save())) return;
    try {
      const revision = project.revision;
      const reply = await api('jobs', {
        method: 'POST',
        body: JSON.stringify({ action: 'render', revision }),
      });
      backgroundRender = { id: reply.id, action: 'render', state: 'running', revision };
      preferSource = false;
      previewState();
      watchPreview(200);
    } catch (error) {
      notice(error.message);
    }
    return;
  }
  const at = Math.min(round(pos), Math.max(0, project.duration - 1 / (project.fps || 30)));
  video.pause();
  if (!(await save())) return;
  if (job || saving) return;
  notice('');
  const active = { action: which, at, revision: project.revision };
  job = active;
  controls();
  renderFields();
  $('jobStatus').textContent = taskName[which] + '进行中…';
  $('log').textContent = '';
  $('logPanel').hidden = true;
  try {
    const reply = await api('jobs', {
      method: 'POST',
      body: JSON.stringify({
        action: which,
        revision: active.revision,
        ...(which === 'frame' ? { at } : {}),
      }),
    });
    active.id = reply.id;
    pollJob();
  } catch (error) {
    job = null;
    controls();
    renderFields();
    $('jobStatus').textContent = '任务未启动';
    notice(error.message, error.status === 409);
  }
}
for (const button of document.querySelectorAll('[data-action]'))
  button.onclick = () => runJob(button.dataset.action);
document.addEventListener('keydown', (event) => {
  const editing = event.target.closest('input,textarea,select,[contenteditable=true]');
  if ($('review').open || $('audioPicker').open || !doc || event.isComposing) return;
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
    if (!scriptView() && event.key.toLowerCase() === 's' && !$('split').disabled) {
      event.preventDefault();
      splitAt(selected.scenes, pos);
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
    setSource();
    lastVoicedRender = null;
    past = [];
    future = [];
    latestResults = [];
    historyStart = null;
    latestResults = history.artifacts || [];
    if (history.preview && !latestResults.some((a) => a.id === history.preview.id))
      latestResults.push(history.preview);
    backgroundRender = history.latest?.action === 'render' ? history.latest : null;
    preferSource = false;
    audition = null;
    accept(result);
    notice('');
    paint();
    seek(0);
    renderResults();
    const last = history.latest;
    if (!currentRender()) watchPreview();
    if (last && last.action !== 'render') {
      job = last;
      $('jobStatus').textContent = taskName[last.action] + (last.state === 'running' ? '进行中…' : '');
      controls();
      renderFields();
      if (last.state === 'running') pollJob();
      else {
        job = null;
        $('jobStatus').textContent = taskName[last.action] + (last.state === 'error' ? '失败' : '完成');
        $('log').textContent = last.log;
        $('logPanel').hidden = !last.log || (scriptView() && last.state !== 'error');
        controls();
        renderFields();
      }
    }
    peaks = [];
    drawWaveform();
    if (result.hasAudio) {
      api('waveform')
        .then((data) => {
          peaks = data;
          drawWaveform();
        })
        .catch((error) => {
          $('wave').title = error.message;
        });
    }
  } catch (error) {
    notice('打开工程失败。' + error.message);
    $('reload').hidden = false;
    controls();
  }
}
controls();
load();

// Keep the saved mix and previous picks available while editing or undoing,
// including theme-inherited music and custom files outside the catalog.
let library = { bgm: [], sfx: [] };
const musicBySetting = new Map();
const soundsByCue = new Map();

function musicSetting(episode) {
  const audio = episode.audio;
  if (audio === false || audio === 'off' || audio?.enabled === false) return false;
  if (audio?.bgm === false || audio?.bgm === null || ['off', 'none'].includes(audio?.bgm)) return false;
  return audio?.bgm ?? JSON.stringify(['inherited', audio?.mood]);
}

export function rememberProjectAudio(project) {
  const bed = project.livePreview?.bgm || project.bgm || null;
  musicBySetting.set(musicSetting(project.episode), bed);
  for (const sound of project.sfxLayers || []) {
    if (!soundsByCue.has(sound.key)) soundsByCue.set(sound.key, new Map());
    soundsByCue.get(sound.key).set(sound.assetId, sound);
  }
}

export function draftMusic(project, episode) {
  const id = musicSetting(episode);
  if (id === false) return null;
  const known = musicBySetting.get(id);
  const asset = library.bgm.find(item => item.id === (known?.id || id));
  if (!known && !asset) return null;
  const mix = project.livePreview?.bgmMix || {};
  const baseFrom = mix.baseFrom ?? known?.baseFrom ?? mix.from ?? known?.from ?? 0;
  const track = asset ? {
    ...known, id: asset.id, url: asset.url, title: asset.title, unavailable: false,
    assetDuration: asset.duration ?? known?.assetDuration, gain: asset.gain ?? mix.gain,
  } : known;
  return {
    ...track, ...mix, baseFrom, from: baseFrom, to: project.duration, offset: baseFrom,
    ...episode.bgmTiming, loop: true,
  };
}

export function draftEffects(project, episode) {
  return (project.sfxLayers || []).map(sound => {
    const id = episode.sfxReplacements?.[sound.key] || sound.sourceId;
    const known = soundsByCue.get(sound.key)?.get(id);
    const asset = library.sfx.find(item => item.id === id);
    const source = known || sound;
    const track = asset ? {
      ...source, assetId: id, label: asset.title, url: asset.url, unavailable: false,
      gain: asset.gain == null ? source.gain : asset.gain * 10 ** ((sound.gainOffsetDb || 0) / 20),
    } : source;
    // A saved span may already be trimmed or moved. Undo and asset replacement
    // always start from the event's original time and the chosen file's length.
    const baseFrom = sound.baseFrom ?? sound.from;
    const assetDuration = asset?.duration ?? track.assetDuration ?? (track.to - track.from);
    const timing = episode.sfxTimings?.[sound.key];
    return {
      ...track, baseFrom, assetDuration, from: baseFrom, to: Math.min(project.duration, baseFrom + assetDuration),
      offset: 0, ...timing, loop: !!timing,
    };
  });
}

const byId = id => document.getElementById(id);
const dialog = byId('audioPicker');
const search = byId('audioSearch');
const status = byId('audioListStatus');
const results = byId('audioList');
const apply = byId('applyAudio');
const player = new Audio();
player.preload = 'none';
let picker;
let candidate;
let listening;
let loaded = false;
let editLocked = false;
let rows = [];
function node(tag, className, label) {
  const item = document.createElement(tag);
  item.className = className;
  item.textContent = label;
  return item;
}
function shortTime(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return '';
  if (seconds < 10) return Number(seconds.toFixed(2)) + ' 秒';
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}
function markSelection() {
  for (const { item, row, hear, choose } of rows) {
    const selected = candidate?.id === item.id;
    row.classList.toggle('chosen', selected);
    choose.setAttribute('aria-pressed', String(selected));
    const playing = listening === item.id;
    hear.textContent = playing ? 'Ⅱ' : '▶';
    hear.setAttribute('aria-label', (playing ? '暂停试听' : '试听') + ' ' + item.title);
    hear.setAttribute('aria-pressed', String(playing));
  }
  byId('audioSelection').textContent = candidate?.title || '尚未选择';
  apply.disabled = editLocked || !candidate;
}
export function setPickerLocked(locked) {
  editLocked = locked;
  if (dialog.open) apply.disabled = locked || !candidate;
}
function stopSample() {
  player.pause();
  listening = null;
}
async function auditionAsset(item) {
  const wasListening = listening === item.id;
  stopSample();
  candidate = item;
  if (wasListening) {
    markSelection();
    return;
  }
  listening = item.id;
  player.src = item.url;
  markSelection();
  try {
    await player.play();
  } catch (error) {
    if (listening !== item.id || error.name === 'AbortError') return;
    stopSample();
    markSelection();
    status.textContent = '试听失败，请重新播放。';
  }
}
player.onended = () => { listening = null; markSelection(); };
function renderResults() {
  if (!picker || !loaded) return;
  const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const items = library[picker.kind];
  const fragment = document.createDocumentFragment();
  rows = [];
  for (const item of items) {
    const keywords = [item.title, item.id, item.category, ...(item.tags || []), item.folderPath].join(' ').toLowerCase();
    if (!terms.every(term => keywords.includes(term))) continue;
    const row = node('div', 'audio-option', '');
    const hear = node('button', 'sample-audio', '▶');
    hear.onclick = () => auditionAsset(item);
    const choose = node('button', 'choose-audio', '');
    const title = node('strong', '', item.title);
    const detail = node('small', '', [item.category, shortTime(item.duration), picker.currentId === item.id ? '片中使用' : ''].filter(Boolean).join(' · '));
    choose.append(title, detail);
    choose.onclick = () => {
      if (listening !== item.id) stopSample();
      candidate = item;
      markSelection();
    };
    row.append(hear, choose);
    fragment.append(row);
    rows.push({ item, row, hear, choose });
  }
  results.replaceChildren(fragment);
  status.textContent = rows.length ? '' : items.length ? '没有匹配的素材。' : '素材库中没有可用的' + (picker.kind === 'bgm' ? '背景音乐。' : '音效。');
  markSelection();
}
search.oninput = renderResults;
byId('closePicker').onclick = () => dialog.close();
dialog.onclose = () => {
  stopSample();
  player.removeAttribute('src');
  player.load();
  picker = null;
};
apply.onclick = () => {
  if (!candidate || !picker) return;
  const { onApply } = picker;
  stopSample();
  const selected = candidate;
  dialog.close();
  onApply(selected);
};
async function fetchLibrary(request) {
  loaded = false;
  results.replaceChildren();
  status.textContent = '正在读取素材库…';
  try {
    const response = await fetch('/api/audio-library', { cache: 'no-store' });
    if (!response.ok) throw new Error('无法读取素材库');
    const data = await response.json();
    if (picker !== request || !dialog.open) return;
    library = data;
    loaded = true;
    const kind = request.kind;
    const sources = new Set(data[kind].map(item => item.source));
    byId('audioPickerSource').textContent = sources.has('eagle') ? sources.has('local') ? 'Eagle 与本机素材库' : 'Eagle 素材库' : '本机音频素材库';
    renderResults();
  } catch {
    if (picker !== request || !dialog.open) return;
    const retry = node('button', 'retry-audio', '重新读取');
    retry.onclick = () => fetchLibrary(request);
    status.replaceChildren('无法读取素材库。', retry);
  }
}
export function openAudioPicker(kind, currentId, onApply) {
  picker = { kind, currentId, onApply };
  rows = [];
  candidate = null;
  search.value = '';
  byId('audioPickerSource').textContent = '音频素材库';
  byId('audioPickerTitle').textContent = kind === 'bgm' ? '选择背景音乐' : '更换音效';
  markSelection();
  dialog.showModal();
  // Keep the mobile keyboard closed until the search field is tapped.
  byId('closePicker').focus({ preventScroll: true });
  void fetchLibrary(picker);
}

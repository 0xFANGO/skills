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
  doc = documentFrom(result);
  saved = JSON.stringify(doc);
  draftDirty = false;
  conflict = false;
  $('projectName').textContent = result.projectName || doc.episode.title || '未命名工程';
  if (video.getAttribute('src') !== result.videoUrl) {
    if (result.videoUrl) video.src = result.videoUrl;
    else video.removeAttribute('src');
  }
  $('duration').textContent = clock(project.duration);
  $('seek').max = project.duration;
  $('videoHint').hidden = Boolean(result.videoUrl);
  if (!result.videoUrl) $('videoHint').textContent = '工程未连接原片';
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
  if (historyStart != null) checkpoint(historyStart);
  historyStart = null;
}
function change(edit) {
  if (saving || job) return;
  finishInput();
  const before = JSON.stringify(doc);
  edit();
  checkpoint(before);
  paint();
}
function undo(redo = false) {
  if (saving || job || !doc) return;
  finishInput();
  const stack = redo ? future : past;
  if (!stack.length) return;
  (redo ? past : future).push(JSON.stringify(doc));
  doc = JSON.parse(stack.pop());
  draftDirty = false;
  notice('');
  paint();
}
function setSource() {
  frame = null;
  $('composition').hidden = true;
  $('frameInfo').hidden = true;
  $('picture').hidden = false;
  $('monitorTitle').textContent = '原片监看';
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
  if (video.readyState && Math.abs(video.currentTime - pos) > 0.001) video.currentTime = pos;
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
  $('now').textContent = clock(pos);
  $('seek').value = pos;
  $('playhead').style.left = (100 * pos) / project.duration + '%';
  const subIndex = atIndex('subtitles');
  const caption = $('caption');
  caption.textContent = doc.subtitles[subIndex]?.text || '';
  caption.hidden = !caption.textContent || $('cc').getAttribute('aria-pressed') !== 'true';
  if (sync && inspector !== 'project' && !document.activeElement.closest('#fields') && !draftDirty) {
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
// Match the frame grid used by the MP4 and SRT exports.
function omittedWindow(scene) {
  const snap = (seconds) =>
    Math.max(0, Math.min(project.duration, Math.round(seconds * project.fps) / project.fps));
  return {
    start: snap(scene.from),
    end: scene.to >= project.duration - 0.005 ? project.duration : snap(scene.to),
  };
}
function skipOmitted() {
  let t = video.currentTime;
  for (const scene of scenes()) {
    if (!scene.omitted) continue;
    const cut = omittedWindow(scene);
    if (cut.start <= t && t < cut.end) t = cut.end;
  }
  if (t === video.currentTime) return false;
  if (t >= project.duration - 0.001) video.pause();
  seek(t);
  return true;
}
video.addEventListener('timeupdate', () => {
  if (!doc) return;
  if (!video.paused && skipOmitted()) return;
  pos = video.currentTime;
  updateTime();
});
// timeupdate can be 250 ms apart. Check cuts on every displayed source frame.
if (video.requestVideoFrameCallback) {
  let callback;
  const onFrame = () => {
    if (video.paused || video.ended) return;
    if (doc && !video.seeking) skipOmitted();
    callback = video.requestVideoFrameCallback(onFrame);
  };
  video.addEventListener('playing', () => {
    if (callback !== undefined) video.cancelVideoFrameCallback(callback);
    callback = video.requestVideoFrameCallback(onFrame);
  });
}
video.addEventListener('loadedmetadata', () => {
  $('picture').style.aspectRatio = video.videoWidth + '/' + video.videoHeight;
  $('videoHint').hidden = true;
  if (pos) video.currentTime = pos;
});
video.addEventListener('error', () => {
  $('videoHint').textContent = '浏览器未能播放原片。可生成合成帧或构图样张检查画面。';
  $('videoHint').hidden = false;
});
function mediaState() {
  $('play').textContent = video.paused ? '▶' : 'Ⅱ';
  $('play').setAttribute('aria-label', video.paused ? '播放' : '暂停');
}
video.addEventListener('play', mediaState);
video.addEventListener('pause', mediaState);
async function togglePlay() {
  if (!doc) return;
  setSource();
  if (!video.paused) {
    video.pause();
    return;
  }
  try {
    if (pos >= project.duration - 0.01) seek(0);
    skipOmitted();
    await video.play();
  } catch (error) {
    notice('原片播放失败。' + error.message);
  }
}
$('play').onclick = togglePlay;
$('source').onclick = setSource;
$('seek').oninput = () => seek($('seek').value);
$('cc').onclick = () => {
  $('cc').setAttribute('aria-pressed', String($('cc').getAttribute('aria-pressed') !== 'true'));
  updateTime(false);
};
$('mute').onclick = () => {
  video.muted = !video.muted;
  $('mute').setAttribute('aria-pressed', String(video.muted));
  $('mute').setAttribute('aria-label', video.muted ? '取消静音' : '静音');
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
  ctx.fillStyle = '#91af83';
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
  const cut = scenes()
    .filter((scene) => scene.omitted)
    .reduce((n, scene) => {
      const range = omittedWindow(scene);
      return n + range.end - range.start;
    }, 0);
  $('timelineStats').textContent =
    scenes().length + ' 镜 · 成片 ' + clock(Math.max(0, project.duration - cut));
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
          if (!item.omitted && scenes().every((s) => s === item || s.omitted)) {
            notice('至少保留一个镜头才能导出。');
            return;
          }
          change(() => {
            if (item.omitted) delete item.omitted;
            else item.omitted = true;
          });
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
}
function paint(resetInputs = true) {
  if (!doc) return;
  for (const key of ['scenes', 'subtitles'])
    selected[key] = Math.min(Math.max(0, selected[key]), Math.max(0, list(key).length - 1));
  if (resetInputs) finishInput();
  renderItems();
  renderFields();
  renderTracks();
  updateTime(false);
  controls();
  renderResults();
}
async function save() {
  if (!doc || saving || job || conflict) return false;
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
    const label = taskName[result.action] + (old ? '（修改前）' : '');
    if (result.url) {
      fragment.append(action('查看' + label, () => review(result, label), 'artifact'));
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
    $('logPanel').hidden = !$('log').textContent;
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
    $('jobStatus').textContent = taskName[active.action] + '完成';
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
  if ($('review').open || !doc || event.isComposing) return;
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
    if (event.key.toLowerCase() === 's' && !$('split').disabled) {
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
    past = [];
    future = [];
    latestResults = [];
    historyStart = null;
    latestResults = history.artifacts;
    accept(result);
    notice('');
    paint();
    seek(0);
    renderResults();
    const last = history.latest;
    if (last) {
      job = last;
      $('jobStatus').textContent = taskName[last.action] + (last.state === 'running' ? '进行中…' : '');
      controls();
      renderFields();
      if (last.state === 'running') pollJob();
      else {
        job = null;
        $('jobStatus').textContent = taskName[last.action] + (last.state === 'error' ? '失败' : '完成');
        $('log').textContent = last.log;
        $('logPanel').hidden = !last.log;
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

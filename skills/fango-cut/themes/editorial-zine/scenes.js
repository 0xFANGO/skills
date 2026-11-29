// Editorial Zine Theme #1 — declarative scene renderer (100% original, MIT-ready)

function clamp(v, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v));
}

function prog(t, start, dur = 0.35) {
  if (dur <= 0) return t >= start ? 1 : 0;
  return clamp((t - start) / dur, 0, 1);
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - clamp(x), 3);
}

function easeOutBack(x) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const p = clamp(x);
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Render inline `code` and *accent* markers safely
function rich(s) {
  let out = esc(s);
  out = out.replace(/`([^`]+)`/g, '<span class="ez-code">$1</span>');
  out = out.replace(/\*([^*]+)\*/g, '<span class="accent">$1</span>');
  return out;
}

function typedSlice(text, t, start, end) {
  const chars = Array.from(String(text || ''));
  if (!chars.length) return { shown: '', typing: false };
  const dur = Math.max(0.12, end - start);
  const p = clamp((t - start) / dur, 0, 1);
  const count = Math.floor(p * chars.length + 0.0001);
  return {
    shown: chars.slice(0, count).join(''),
    typing: t >= start && p < 1,
    done: p >= 1,
  };
}

function paperBackdropHtml(ctx = {}) {
  const w = ctx?.canvas?.width || 1080;
  const h = ctx?.canvas?.height || 1920;
  return `
    <div class="ez-paper-bg"></div>
    <svg class="ez-paper-grain" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
      <filter id="ez-noise">
        <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="${w}" height="${h}" filter="url(#ez-noise)" />
    </svg>
    <div class="ez-page-rule"></div>
  `;
}

function headerHtml(scene, t) {
  const p = easeOutCubic(prog(t, scene.from, 0.18));
  const y = (1 - p) * 14;
  const subP = easeOutCubic(prog(t, scene.from + 0.06, 0.18));
  const tag = scene.tag
    ? `<div class="ez-kicker-row"><span class="ez-tag-pill ${scene.tagTone || ''}">${esc(scene.tag)}</span></div>`
    : '';
  const sub = scene.subnote
    ? `<div class="ez-subnote" style="opacity:${subP};transform:translateY(${(1 - subP) * 12}px)">${rich(scene.subnote)}</div>`
    : '';
  return `
    <header class="ez-header" data-qa="text" style="opacity:${p};transform:translateY(${y}px)">
      ${tag}
      ${scene.title ? `<h1 class="ez-title">${rich(scene.title)}</h1>` : ''}
      ${sub}
    </header>
  `;
}

function isPaperScene(scene) {
  return scene && (scene.mode === 'broll-pip' || scene.mode === 'broll-full');
}

function sceneEnvelopeOpacity(scene, t, ctx = {}) {
  const contiguousFromPaper = isPaperScene(scene) && isPaperScene(ctx.prevScene) && Math.abs(scene.from - ctx.prevScene.to) < 0.06;
  const contiguousToPaper = isPaperScene(scene) && isPaperScene(ctx.nextScene) && Math.abs(ctx.nextScene.from - scene.to) < 0.06;
  const defaultFadeIn = (scene.from === 0 && (scene.showFrom ?? scene.from) === 0) || contiguousFromPaper ? 0 : 0.08;
  const defaultFadeOut = contiguousToPaper ? 0 : 0.08;
  const fadeIn = scene.fadeIn ?? defaultFadeIn;
  const fadeOut = scene.fadeOut ?? defaultFadeOut;
  const aIn = fadeIn > 0 ? clamp((t - scene.from) / fadeIn) : 1;
  const aOut = fadeOut > 0 ? clamp((scene.to - t) / fadeOut) : 1;
  return Math.min(aIn, aOut);
}

// --- 11 Declarative Scene Renderers ---

function renderOpeningTag(scene, t) {
  const showFrom = scene.showFrom ?? scene.from;
  const showTo = scene.showTo ?? scene.to;
  if (t < showFrom || t > showTo) return '';
  // Opening title at t=0 renders immediately at full opacity (instant feed cover frame).
  const aIn = showFrom === 0 ? 1 : easeOutCubic(prog(t, showFrom, 0.16));
  const aOut = clamp((showTo - t) / 0.20, 0, 1);
  const alpha = Math.min(aIn, aOut);
  const y = (1 - aIn) * -18;
  const tag = scene.tag ? `<span class="ez-tag-pill">${esc(scene.tag)}</span>` : '';
  const sub = scene.subnote ? `<div class="ez-speaker-sub">${rich(scene.subnote)}</div>` : '';
  return `
    <div class="ez-speaker-band" data-qa="text" style="opacity:${alpha};transform:translateY(${y}px) rotate(0deg)">
      <div class="ez-speaker-plate">
        ${tag}
        <div class="ez-speaker-title">${rich(scene.title || '')}</div>
      </div>
      ${sub}
    </div>
  `;
}

function landscapeChapterHtml(scene, alpha, yOffset = 0) {
  if (!scene.tag && !scene.title) return '';
  const tag = scene.tag
    ? `<span class="ez-ls-chap-tag ${esc(scene.tagTone || '')}">${esc(scene.tag)}</span>`
    : '';
  const title = scene.title
    ? `<span class="ez-ls-chap-title">${rich(scene.title)}</span>`
    : '';
  return `
    <div class="ez-ls-chap" data-qa="card" data-qa-bg="#FBF9F4" style="opacity:${alpha};transform:translateY(${yOffset}px)">
      ${tag}${title}
    </div>
  `;
}

function renderChapterLead(scene, t, ctx = {}) {
  const showFrom = scene.showFrom ?? scene.from;
  const showTo = scene.showTo ?? scene.to;
  if (t < showFrom || t > showTo) return '';
  if (ctx?.orientation === 'landscape') {
    const aIn = showFrom === 0 ? 1 : easeOutCubic(prog(t, showFrom, 0.16));
    const aOut = clamp((showTo - t) / 0.18, 0, 1);
    const alpha = Math.min(aIn, aOut);
    return landscapeChapterHtml(scene, alpha, (1 - aIn) * -10);
  }
  // Snappy chapter typewriter: ~0.28-0.55s total so viewpoint switches stay punchy.
  const charsLen = Array.from(String(scene.title || '')).length;
  const autoDur = clamp(charsLen * 0.055, 0.28, 0.55);
  const typeEnd = scene.typeEnd ?? (showFrom + autoDur);
  const typed = typedSlice(scene.title || '', t, showFrom + 0.02, typeEnd);
  const aIn = easeOutCubic(prog(t, showFrom, 0.12));
  const aOut = clamp((showTo - t) / 0.18, 0, 1);
  const alpha = Math.min(aIn, aOut);
  const blinkOn = typed.typing || Math.floor(t * 3.0) % 2 === 0;
  const subP = easeOutCubic(prog(t, typeEnd - 0.04, 0.16));
  const tag = scene.tag ? `<span class="ez-tag-pill">${esc(scene.tag)}</span>` : '';
  const sub = scene.subnote
    ? `<div class="ez-speaker-sub" style="opacity:${subP}">${rich(scene.subnote)}</div>`
    : '';
  return `
    <div class="ez-speaker-band" data-qa="text" style="opacity:${alpha}">
      <div class="ez-speaker-plate">
        ${tag}
        <div class="ez-speaker-title">${esc(typed.shown)}<span class="ez-cursor" style="opacity:${blinkOn ? 1 : 0.12}"></span></div>
      </div>
      ${sub}
    </div>
  `;
}

function renderClosingTag(scene, t) {
  return renderOpeningTag(scene, t);
}

function renderVersusCard(scene, t, ctx = {}) {
  const strikeAt = scene.cues?.strikeAt ?? (scene.from + 1.4);
  const revealAt = scene.cues?.revealAt ?? (scene.from + 3.2);
  const topP = easeOutCubic(prog(t, scene.from + 0.15, 0.38));
  const struck = t >= strikeAt;
  const botP = easeOutCubic(prog(t, revealAt, 0.42));
  const stampP = easeOutBack(prog(t, revealAt + 0.28, 0.34));

  return `
    ${paperBackdropHtml(ctx)}
    ${headerHtml(scene, t)}
    <main class="ez-main">
      <div class="ez-card ${struck ? 'muted' : ''}" data-qa="card" style="opacity:${topP};transform:translateY(${(1 - topP) * 26}px) rotate(0deg)">
        <div class="ez-tape left"></div>
        <div class="ez-card-row">
          <span class="ez-badge ${struck ? 'muted' : 'ink'}">${esc(scene.wrongBadge || '误区')}</span>
          <div class="ez-card-text ${struck ? 'strike' : ''}" data-qa="text">${rich(scene.wrongText || '')}</div>
        </div>
        ${scene.wrongNote ? `<div class="ez-card-desc" data-qa="text">${rich(scene.wrongNote)}</div>` : ''}
      </div>

      <div class="ez-card emphasis" data-qa="card" style="opacity:${botP};transform:translateY(${(1 - botP) * 34}px) rotate(0deg)">
        <div class="ez-tape right"></div>
        <div class="ez-card-row">
          <span class="ez-badge accent">${esc(scene.rightBadge || '真相')}</span>
          <div class="ez-card-text" data-qa="text">${rich(scene.rightText || '')}</div>
        </div>
        ${scene.rightNote ? `<div class="ez-card-desc" data-qa="text">${rich(scene.rightNote)}</div>` : ''}
        ${scene.stamp ? `<div class="ez-stamp" style="opacity:${clamp(stampP)};transform:rotate(0deg) scale(${0.65 + 0.35 * stampP})">${esc(scene.stamp)}</div>` : ''}
      </div>
    </main>
  `;
}

function renderChatDemo(scene, t, ctx = {}) {
  const winP = easeOutCubic(prog(t, scene.from + 0.15, 0.38));
  const typeStart = scene.cues?.typeStart ?? (scene.from + 1.2);
  const typeEnd = scene.cues?.typeEnd ?? (typeStart + 2.4);
  const stampAt = scene.cues?.stampAt ?? (typeEnd + 0.8);

  const typed = typedSlice(scene.prompt || '', t, typeStart, typeEnd);
  const noteP = easeOutCubic(prog(t, typeEnd + 0.15, 0.35));
  const stampP = easeOutBack(prog(t, stampAt, 0.34));
  const blink = typed.typing || Math.floor(t * 2.5) % 2 === 0;

  return `
    ${paperBackdropHtml(ctx)}
    ${headerHtml(scene, t)}
    <main class="ez-main">
      <div class="ez-window" data-qa="card" style="opacity:${winP};transform:translateY(${(1 - winP) * 26}px) rotate(0deg)">
        <div class="ez-window-bar">
          <div class="ez-dots"><span class="ez-dot r"></span><span class="ez-dot"></span><span class="ez-dot"></span></div>
          <span>${esc(scene.windowTitle || 'NEW CHAT · 临时对话框')}</span>
        </div>
        <div class="ez-window-body">
          <div class="ez-input-box" data-qa="text">
            ${esc(typed.shown)}<span class="ez-cursor" style="opacity:${blink ? 1 : 0.12}"></span>
          </div>
          ${scene.note ? `
            <div class="ez-note-strip" data-qa="text" style="opacity:${noteP};transform:translateY(${(1 - noteP) * 14}px)">
              <span>${rich(scene.note)}</span>
            </div>` : ''}
        </div>
        ${scene.stamp ? `<div class="ez-stamp" style="opacity:${clamp(stampP)};transform:rotate(0deg) scale(${0.6 + 0.4 * stampP})">${esc(scene.stamp)}</div>` : ''}
      </div>
    </main>
  `;
}

function renderRuleSlip(scene, t, ctx = {}) {
  const slipP = easeOutCubic(prog(t, scene.from + 0.12, 0.46));
  const rules = scene.rules || [];
  const itemsHtml = rules.map((r, idx) => {
    const at = r.at ?? (scene.from + 0.6 + idx * 1.1);
    const p = easeOutCubic(prog(t, at, 0.38));
    return `
      <div class="ez-rule-item ${r.alert ? 'alert' : ''}" data-qa="text" style="opacity:${p};transform:translateY(${(1 - p) * 20}px)">
        <span class="ez-badge ${r.alert ? 'accent' : 'ink'}">${esc(r.badge || String(idx + 1).padStart(2, '0'))}</span>
        <div class="ez-rule-text">${rich(r.text)}</div>
      </div>
    `;
  }).join('');

  const stampAt = scene.cues?.stampAt ?? (scene.from + 2.8);
  const stampP = easeOutBack(prog(t, stampAt, 0.34));

  return `
    ${paperBackdropHtml(ctx)}
    ${headerHtml(scene, t)}
    <main class="ez-main">
      <div class="ez-slip" data-qa="card" style="opacity:${slipP};transform:translateY(${(1 - slipP) * 42}px) rotate(0deg)">
        <div class="ez-tape"></div>
        <div class="ez-slip-head">
          <span>${esc(scene.slipHeader || 'PROJECT RULES')}</span>
          <span>${esc(scene.slipCode || 'LOCKED')}</span>
        </div>
        ${itemsHtml}
        ${scene.stamp ? `<div class="ez-stamp" style="opacity:${clamp(stampP)};transform:rotate(0deg) scale(${0.6 + 0.4 * stampP})">${esc(scene.stamp)}</div>` : ''}
      </div>
    </main>
  `;
}

function renderCompareFlow(scene, t, ctx = {}) {
  const left = scene.left || {};
  const right = scene.right || {};
  const leftP = easeOutCubic(prog(t, scene.from + 0.15, 0.4));
  const rightP = easeOutCubic(prog(t, scene.cues?.rightAt ?? (scene.from + 0.55), 0.42));
  const leftMuted = t >= (scene.cues?.leftMuteAt ?? (scene.from + 2.0));
  const rightBoost = t >= (scene.cues?.rightBoostAt ?? (scene.from + 3.0));

  const renderSteps = (steps = [], active) => steps.map((st, idx) => `
    ${idx > 0 ? '<div class="ez-arrow-down">↓</div>' : ''}
    <div class="ez-step-pill ${active && idx === steps.length - 1 ? 'accent' : ''}" data-qa="text">${rich(st)}</div>
  `).join('');

  return `
    ${paperBackdropHtml(ctx)}
    ${headerHtml(scene, t)}
    <main class="ez-main">
      <div class="ez-grid-2">
        <div class="ez-col-card ${leftMuted ? 'muted' : ''}" data-qa="card" style="opacity:${leftP * (leftMuted ? 0.88 : 1)};transform:translateY(${(1 - leftP) * 24}px) rotate(0deg)">
          <span class="ez-badge muted">${esc(left.badge || '旧做法')}</span>
          <div class="ez-col-title" data-qa="text">${rich(left.title || '')}</div>
          ${renderSteps(left.steps, false)}
        </div>
        <div class="ez-col-card ${rightBoost ? 'emphasis' : ''}" data-qa="card" style="opacity:${rightP};transform:translateY(${(1 - rightP) * 28}px) rotate(0deg)">
          <span class="ez-badge accent">${esc(right.badge || '规则文件')}</span>
          <div class="ez-col-title" data-qa="text">${rich(right.title || '')}</div>
          ${renderSteps(right.steps, rightBoost)}
        </div>
      </div>
    </main>
  `;
}

function renderTreeFile(scene, t, ctx = {}) {
  const treeP = easeOutCubic(prog(t, scene.from + 0.15, 0.38));
  const highlightAt = scene.cues?.highlightAt ?? (scene.from + 1.4);
  const quoteAt = scene.cues?.quoteAt ?? (scene.from + 3.0);
  const highlighted = t >= highlightAt;
  const quoteP = easeOutCubic(prog(t, quoteAt, 0.42));

  const lines = (scene.tree || []).map(item => {
    const isHit = item.highlight && highlighted;
    return `
      <div class="ez-tree-line ${isHit ? 'active' : ''}" data-qa="text">
        <span>${esc(item.text)}</span>
        ${item.note && isHit ? `<span class="ez-badge accent" style="margin-left:auto;font-size:26px">${esc(item.note)}</span>` : ''}
      </div>
    `;
  }).join('');

  return `
    ${paperBackdropHtml(ctx)}
    ${headerHtml(scene, t)}
    <main class="ez-main">
      <div class="ez-tree" data-qa="card" style="opacity:${treeP};transform:translateY(${(1 - treeP) * 22}px)">
        ${lines}
      </div>
      <div class="ez-file-body" data-qa="card" style="opacity:${quoteP};transform:translateY(${(1 - quoteP) * 26}px) rotate(0.6deg)">
        <div class="ez-tape right"></div>
        <div class="ez-card-row" style="margin-bottom:20px">
          <span class="ez-badge ink">${esc(scene.fileBadge || '文件内容 · 直接写人话')}</span>
        </div>
        <div class="ez-file-quote" data-qa="text">${rich(scene.quote || '')}</div>
        ${scene.quoteNote ? `<div class="ez-card-desc" data-qa="text">${rich(scene.quoteNote)}</div>` : ''}
      </div>
    </main>
  `;
}

function renderCheckVsCross(scene, t, ctx = {}) {
  const goodP = easeOutCubic(prog(t, scene.from + 0.15, 0.38));
  const badAt = scene.cues?.badAt ?? (scene.from + 1.6);
  const badP = easeOutCubic(prog(t, badAt, 0.4));
  const stampP = easeOutBack(prog(t, badAt + 0.3, 0.34));

  return `
    ${paperBackdropHtml(ctx)}
    ${headerHtml(scene, t)}
    <main class="ez-main">
      <div class="ez-verdict-card good" data-qa="card" style="opacity:${goodP};transform:translateY(${(1 - goodP) * 22}px) rotate(-0.7deg)">
        <div class="ez-tape left"></div>
        <div class="ez-card-row">
          <span class="ez-badge ok">${esc(scene.goodBadge || '✓ 正确')}</span>
          <div class="ez-verdict-file" data-qa="text">${esc(scene.goodTitle || '')}</div>
        </div>
        ${scene.goodDesc ? `<div class="ez-card-desc" data-qa="text">${rich(scene.goodDesc)}</div>` : ''}
      </div>

      <div class="ez-verdict-card bad" data-qa="card" style="opacity:${badP};transform:translateY(${(1 - badP) * 28}px) rotate(0deg)">
        <div class="ez-tape right"></div>
        <div class="ez-card-row">
          <span class="ez-badge accent">${esc(scene.badBadge || '✗ 错误')}</span>
          <div class="ez-verdict-file" data-qa="text">${esc(scene.badTitle || '')}</div>
        </div>
        ${scene.badDesc ? `<div class="ez-card-desc" data-qa="text">${rich(scene.badDesc)}</div>` : ''}
        ${scene.stamp ? `<div class="ez-stamp" style="opacity:${clamp(stampP)};transform:rotate(0deg) scale(${0.65 + 0.35 * stampP})">${esc(scene.stamp)}</div>` : ''}
      </div>
    </main>
  `;
}

function renderVerifyChat(scene, t, ctx = {}) {
  const winP = easeOutCubic(prog(t, scene.from + 0.15, 0.36));
  const typeStart = scene.cues?.typeStart ?? (scene.from + 0.9);
  const typeEnd = scene.cues?.typeEnd ?? (typeStart + 2.0);
  const goodAt = scene.cues?.goodAt ?? (typeEnd + 0.6);
  const badAt = scene.cues?.badAt ?? (goodAt + 1.8);

  const typed = typedSlice(scene.prompt || '', t, typeStart, typeEnd);
  const goodP = easeOutCubic(prog(t, goodAt, 0.36));
  const badP = easeOutCubic(prog(t, badAt, 0.36));
  const blink = typed.typing || Math.floor(t * 2.5) % 2 === 0;

  return `
    ${paperBackdropHtml(ctx)}
    ${headerHtml(scene, t)}
    <main class="ez-main">
      <div class="ez-window" data-qa="card" style="opacity:${winP};transform:translateY(${(1 - winP) * 20}px)">
        <div class="ez-window-bar">
          <div class="ez-dots"><span class="ez-dot r"></span><span class="ez-dot"></span><span class="ez-dot"></span></div>
          <span>${esc(scene.windowTitle || 'TEST · 开一个空白新对话')}</span>
        </div>
        <div class="ez-window-body">
          <div class="ez-input-box" data-qa="text">
            ${esc(typed.shown)}<span class="ez-cursor" style="opacity:${blink ? 1 : 0.12}"></span>
          </div>
          <div class="ez-outcome-row">
            <div class="ez-outcome good" data-qa="text" style="opacity:${goodP};transform:translateY(${(1 - goodP) * 16}px)">
              <span class="ez-badge ok">${esc(scene.goodBadge || '✓ 答得出')}</span>
              <div class="ez-outcome-text">${rich(scene.goodText || '')}</div>
            </div>
            <div class="ez-outcome bad" data-qa="text" style="opacity:${badP};transform:translateY(${(1 - badP) * 16}px)">
              <span class="ez-badge accent">${esc(scene.badBadge || '✗ 答不出')}</span>
              <div class="ez-outcome-text">${rich(scene.badText || '')}</div>
            </div>
          </div>
        </div>
      </div>
    </main>
  `;
}

function renderScreenshotFocus(scene, t, ctx = {}) {
  const p = easeOutCubic(prog(t, scene.from + 0.15, 0.4));
  return `
    ${paperBackdropHtml(ctx)}
    ${headerHtml(scene, t)}
    <main class="ez-main">
      <div class="ez-shot-frame" data-qa="card" style="opacity:${p};transform:translateY(${(1 - p) * 24}px) rotate(0deg)">
        <div class="ez-tape"></div>
        <img src="${esc(scene.image || '')}" alt="" />
        ${scene.caption ? `<div class="ez-card-desc" data-qa="text" style="margin-top:18px;text-align:center">${rich(scene.caption)}</div>` : ''}
      </div>
    </main>
  `;
}


function renderScreenFocus(scene, t, ctx = {}) {
  const showFrom = scene.showFrom ?? scene.from;
  const showTo = scene.showTo ?? scene.to;
  if (t < showFrom || t > showTo) return '';

  const geo = ctx?.focusGeometry || {};
  const aIn = showFrom === 0 ? 1 : easeOutCubic(prog(t, showFrom, 0.16));
  const aOut = clamp((showTo - t) / 0.16, 0, 1);
  const baseAlpha = Math.min(aIn, aOut);

  // 1. Optional spotlight border + soft surrounding dim veil
  let spotHtml = '';
  const spot = geo.spotlight || scene.spotlight;
  if (spot && typeof spot.x === 'number' && typeof spot.w === 'number') {
    const spotAt = scene.cues?.spotlightAt ?? showFrom;
    const sp = easeOutCubic(prog(t, spotAt, 0.24));
    const dimOp = Number((spot.dimOpacity ?? 0.13) * sp * aOut).toFixed(3);
    const radius = spot.radius ?? 10;
    spotHtml = `
      <div class="ez-ls-spot" style="
        left:${Math.round(spot.x)}px;top:${Math.round(spot.y)}px;
        width:${Math.round(spot.w)}px;height:${Math.round(spot.h)}px;
        border-radius:${radius}px;
        opacity:${sp * aOut};
        box-shadow:0 0 0 2400px rgba(27,26,24,${dimOp});
      "></div>
    `;
  }

  // 2. Optional privacy redaction pills (visually paired with FFmpeg boxblur)
  const redacts = Array.isArray(geo.redactions) ? geo.redactions : (Array.isArray(scene.redactions) ? scene.redactions : []);
  const redactHtml = redacts
    .filter(r => r && typeof r.x === 'number' && typeof r.w === 'number')
    .map(r => `
      <div class="ez-ls-redact" data-qa-bg="#EFEAE0" style="
        left:${Math.round(r.x)}px;top:${Math.round(r.y)}px;
        width:${Math.round(r.w)}px;height:${Math.round(r.h)}px;
        opacity:${baseAlpha};
      ">${r.label ? `<span class="ez-ls-redact-label">${esc(r.label)}</span>` : ''}</div>
    `)
    .join('');

  // 3. Optional top-left compact taped chapter card
  const chapHtml = landscapeChapterHtml(scene, baseAlpha, (1 - aIn) * -10);

  // 4. Optional right-column taped side slip right below locked cameraPip
  let slipHtml = '';
  if (scene.slip && typeof scene.slip === 'object') {
    const sl = scene.slip;
    const slipAt = scene.cues?.slipAt ?? (showFrom + 0.08);
    const sp = easeOutCubic(prog(t, slipAt, 0.24));
    const slipAlpha = Math.min(sp, aOut);
    const stampP = easeOutBack(prog(t, slipAt + 0.18, 0.28));
    const topPx = ctx?.layout?.cameraPip
      ? Math.round(ctx.layout.cameraPip.y + ctx.layout.cameraPip.h + 22)
      : 236;
    const rightPx = ctx?.layout?.cameraPip && ctx?.canvas?.width
      ? Math.round(ctx.canvas.width - (ctx.layout.cameraPip.x + ctx.layout.cameraPip.w))
      : 32;
    const widthPx = ctx?.layout?.cameraPip?.w || 336;
    slipHtml = `
      <div class="ez-ls-slip" data-qa="card" data-qa-bg="#FBF9F4" style="
        top:${topPx}px;right:${rightPx}px;width:${widthPx}px;
        opacity:${slipAlpha};
        transform:translateY(${(1 - sp) * 14}px) rotate(0deg);
      ">
        ${sl.kicker ? `<div class="ez-ls-slip-kicker ${esc(sl.kickerTone || '')}">${esc(sl.kicker)}</div>` : ''}
        ${sl.title ? `<div class="ez-ls-slip-title">${rich(sl.title)}</div>` : ''}
        ${sl.desc ? `<div class="ez-ls-slip-desc">${rich(sl.desc)}</div>` : ''}
        ${sl.stamp ? `<div class="ez-ls-stamp ${esc(sl.stampTone || '')}" data-qa-bg="#FBF9F4" data-qa-overhang="true" style="opacity:${clamp(stampP)};transform:rotate(0deg) scale(${0.75 + 0.25 * stampP})">${esc(sl.stamp)}</div>` : ''}
      </div>
    `;
  }

  return `${spotHtml}${redactHtml}${chapHtml}${slipHtml}`;
}

function renderStepCards(scene, t, ctx = {}) {
  const items = Array.isArray(scene.steps) ? scene.steps : (Array.isArray(scene.cards) ? scene.cards : []);
  const cardsAt = Array.isArray(scene.cues?.cardsAt) ? scene.cues.cardsAt : [];

  if (ctx?.orientation === 'landscape') {
    const headP = easeOutCubic(prog(t, scene.from, 0.20));
    const tilts = [-0.6, 0.4, -0.5, 0.5];
    const rowHtml = items.map((item, idx) => {
      const at = typeof cardsAt[idx] === 'number' ? cardsAt[idx] : (scene.from + 0.08 + idx * 0.14);
      const p = easeOutCubic(prog(t, at, 0.28));
      const stampP = easeOutBack(prog(t, at + 0.16, 0.28));
      const tilt = tilts[idx % tilts.length];
      const badgeTone = item.badgeTone || (item.emphasis ? 'accent' : (idx === items.length - 1 && items.length >= 3 ? 'ok' : ''));
      const arrow = idx > 0
        ? `<div class="ez-ls-step-arrow" data-qa-decorative="true" style="opacity:${p}">→</div>`
        : '';
      return `
        ${arrow}
        <div class="ez-ls-step-card ${item.emphasis ? 'emphasis' : ''}" data-qa="card" data-qa-bg="#FBF9F4"
          style="opacity:${p};transform:translateY(${(1 - p) * 20}px) rotate(${tilt}deg)">
          ${item.badge ? `<div class="ez-ls-step-badge ${esc(badgeTone)}">${esc(item.badge)}</div>` : ''}
          <div class="ez-ls-step-title">${rich(item.title || '')}</div>
          ${item.desc ? `<div class="ez-ls-step-desc">${rich(item.desc)}</div>` : ''}
          ${item.stamp ? `<div class="ez-ls-stamp ${esc(item.stampTone || '')}" data-qa-bg="#FBF9F4" data-qa-overhang="true" style="opacity:${clamp(stampP)};transform:rotate(0deg) scale(${0.75 + 0.25 * stampP})">${esc(item.stamp)}</div>` : ''}
        </div>
      `;
    }).join('');

    return `
      ${paperBackdropHtml(ctx)}
      <div class="ez-ls-steps-wrap">
        <div class="ez-ls-steps-head" style="opacity:${headP};transform:translateY(${(1 - headP) * 12}px)">
          ${scene.tag ? `<div class="ez-ls-steps-tag ${esc(scene.tagTone || '')}">${esc(scene.tag)}</div>` : ''}
          <h1 class="ez-ls-steps-title">${rich(scene.title || '')}</h1>
          ${scene.subnote ? `<div class="ez-ls-steps-sub">${rich(scene.subnote)}</div>` : ''}
        </div>
        <div class="ez-ls-step-row">${rowHtml}</div>
      </div>
    `;
  }

  // Portrait fallback: clean vertical stack inside .ez-main
  const cardsHtml = items.map((item, idx) => {
    const at = typeof cardsAt[idx] === 'number' ? cardsAt[idx] : (scene.from + 0.1 + idx * 0.2);
    const p = easeOutCubic(prog(t, at, 0.32));
    const badgeTone = item.badgeTone || (item.emphasis ? 'accent' : 'muted');
    return `
      <div class="ez-pt-step-card ${item.emphasis ? 'emphasis' : ''}" data-qa="card" data-qa-bg="#FBF9F4"
        style="opacity:${p};transform:translateY(${(1 - p) * 20}px)">
        ${item.badge ? `<span class="ez-badge ${esc(badgeTone)}">${esc(item.badge)}</span>` : ''}
        <div class="ez-pt-step-title">${rich(item.title || '')}</div>
        ${item.desc ? `<div class="ez-pt-step-desc">${rich(item.desc)}</div>` : ''}
      </div>
    `;
  }).join('');

  return `
    ${paperBackdropHtml(ctx)}
    ${headerHtml(scene, t)}
    <main class="ez-main">
      <div class="ez-pt-step-list">${cardsHtml}</div>
    </main>
  `;
}

const RENDERERS = {
  openingTag: renderOpeningTag,
  chapterLead: renderChapterLead,
  closingTag: renderClosingTag,
  versusCard: renderVersusCard,
  chatDemo: renderChatDemo,
  ruleSlip: renderRuleSlip,
  compareFlow: renderCompareFlow,
  treeFile: renderTreeFile,
  checkVsCross: renderCheckVsCross,
  verifyChat: renderVerifyChat,
  screenshotFocus: renderScreenshotFocus,
  screenFocus: renderScreenFocus,
  stepCards: renderStepCards,
};

export function listTemplates() {
  return Object.keys(RENDERERS);
}

export function renderSceneHtml(scene, t, ctx = {}) {
  if (!scene || !scene.template) return '';
  const fn = RENDERERS[scene.template];
  if (!fn) throw new Error(`Unknown editorial-zine template: ${scene.template}`);
  const inner = fn(scene, t, ctx);
  if (!inner) return '';
  const op = sceneEnvelopeOpacity(scene, t, ctx);
  return `<div class="ez-scene-wrap" style="position:absolute;inset:0;opacity:${op}">${inner}</div>`;
}

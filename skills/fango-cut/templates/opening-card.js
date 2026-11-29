// Warm Grid Theme #2 — Clean talking-head-first declarative scene renderer (0% PiP, MIT-ready)

function clamp(v, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v));
}

function prog(t, start, dur = 0.28) {
  if (dur <= 0) return t >= start ? 1 : 0;
  return clamp((t - start) / dur, 0, 1);
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - clamp(x), 3);
}

function easeOutBack(x) {
  const c1 = 1.45;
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

// Inline `code`, *accent*, and [redact] markers
function rich(s) {
  let out = esc(s);
  out = out.replace(/`([^`]+)`/g, '<span class="wg-code">$1</span>');
  out = out.replace(/\*([^*]+)\*/g, '<span class="wg-accent">$1</span>');
  out = out.replace(/\[redact(?::(\d+))?\]/g, (_, w) => `<span class="wg-redact" style="min-width:${Number(w) || 96}px"></span>`);
  return out;
}

function isGridScene(scene) {
  return scene && scene.mode === 'broll-full';
}

function envelopeOpacity(scene, t, ctx = {}) {
  const fromGrid = isGridScene(scene) && isGridScene(ctx.prevScene) && Math.abs(scene.from - ctx.prevScene.to) < 0.06;
  const toGrid = isGridScene(scene) && isGridScene(ctx.nextScene) && Math.abs(ctx.nextScene.from - scene.to) < 0.06;
  const defaultFadeIn = (scene.from === 0 && (scene.showFrom ?? scene.from) === 0) || fromGrid ? 0 : 0.12;
  const defaultFadeOut = toGrid ? 0 : 0.12;
  const fadeIn = scene.fadeIn ?? defaultFadeIn;
  const fadeOut = scene.fadeOut ?? defaultFadeOut;
  const aIn = fadeIn > 0 ? clamp((t - scene.from) / fadeIn) : 1;
  const aOut = fadeOut > 0 ? clamp((scene.to - t) / fadeOut) : 1;
  return Math.min(aIn, aOut);
}

// Minimalist warm-apricot/persimmon SVG icons matching the reference aesthetic
function miniIconSvg(kind = 'doc', size = 84) {
  const icons = {
    doc: `<svg width="${size}" height="${size}" viewBox="0 0 84 84" fill="none">
      <rect x="16" y="10" width="52" height="64" rx="10" fill="#FFFBF8" stroke="#DECBB8" stroke-width="2.5"/>
      <rect x="26" y="22" width="22" height="6" rx="3" fill="#E87A30"/>
      <rect x="26" y="36" width="32" height="5" rx="2.5" fill="#C9BEB3"/>
      <rect x="26" y="48" width="28" height="5" rx="2.5" fill="#D8CEC4"/>
      <rect x="26" y="60" width="20" height="5" rx="2.5" fill="#D8CEC4"/>
    </svg>`,
    table: `<svg width="${size}" height="${size}" viewBox="0 0 84 84" fill="none">
      <rect x="10" y="16" width="64" height="52" rx="10" fill="#FFFBF8" stroke="#DECBB8" stroke-width="2.5"/>
      <rect x="12" y="18" width="60" height="14" rx="8" fill="#F6D8BC"/>
      <line x1="12" y1="32" x2="72" y2="32" stroke="#DECBB8" stroke-width="2"/>
      <line x1="12" y1="44" x2="72" y2="44" stroke="#EBE0D4" stroke-width="2"/>
      <line x1="12" y1="56" x2="72" y2="56" stroke="#EBE0D4" stroke-width="2"/>
      <line x1="32" y1="18" x2="32" y2="66" stroke="#EBE0D4" stroke-width="2"/>
      <line x1="52" y1="18" x2="52" y2="66" stroke="#EBE0D4" stroke-width="2"/>
      <rect x="18" y="23" width="8" height="4" rx="2" fill="#E87A30"/>
      <rect x="38" y="23" width="8" height="4" rx="2" fill="#E87A30"/>
      <rect x="58" y="23" width="8" height="4" rx="2" fill="#E87A30"/>
    </svg>`,
    slides: `<svg width="${size}" height="${size}" viewBox="0 0 84 84" fill="none">
      <rect x="10" y="18" width="64" height="48" rx="10" fill="#FFFBF8" stroke="#DECBB8" stroke-width="2.5"/>
      <rect x="18" y="28" width="24" height="28" rx="6" fill="#FBE6D2"/>
      <path d="M22 52 L29 40 L35 47 L38 43 L42 52 Z" fill="#E87A30"/>
      <circle cx="25" cy="35" r="3" fill="#F29E5E"/>
      <rect x="48" y="32" width="18" height="5" rx="2.5" fill="#766C63"/>
      <rect x="48" y="42" width="14" height="4" rx="2" fill="#C9BEB3"/>
      <rect x="48" y="50" width="16" height="4" rx="2" fill="#D8CEC4"/>
    </svg>`,
    window: `<svg width="${size}" height="${size}" viewBox="0 0 84 84" fill="none">
      <rect x="14" y="18" width="56" height="48" rx="10" fill="#FFFBF8" stroke="#E87A30" stroke-width="2.5"/>
      <line x1="14" y1="32" x2="70" y2="32" stroke="#EBCBB0" stroke-width="2.2"/>
      <circle cx="62" cy="18" r="5" fill="#E87A30"/>
      <rect x="24" y="42" width="22" height="5" rx="2.5" fill="#C9A88E"/>
      <rect x="24" y="52" width="32" height="5" rx="2.5" fill="#E2D3C5"/>
    </svg>`,
    layers: `<svg width="${size}" height="${size}" viewBox="0 0 84 84" fill="none">
      <rect x="16" y="18" width="34" height="34" rx="8" fill="#F5B37C"/>
      <rect x="34" y="32" width="34" height="34" rx="8" fill="#FFFBF8" stroke="#E87A30" stroke-width="2.5"/>
      <rect x="43" y="46" width="16" height="5" rx="2.5" fill="#E87A30"/>
    </svg>`,
    code: `<svg width="${size}" height="${size}" viewBox="0 0 84 84" fill="none">
      <rect x="12" y="18" width="60" height="48" rx="10" fill="#FFFBF8" stroke="#DECBB8" stroke-width="2.5"/>
      <path d="M32 34 L22 42 L32 50" stroke="#E87A30" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M52 34 L62 42 L52 50" stroke="#E87A30" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="45" y1="30" x2="39" y2="54" stroke="#766C63" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
    spark: `<svg width="${size}" height="${size}" viewBox="0 0 84 84" fill="none">
      <path d="M42 14 L48 34 L68 40 L48 46 L42 66 L36 46 L16 40 L36 34 Z" fill="#FBE6D2" stroke="#E87A30" stroke-width="2.8" stroke-linejoin="round"/>
    </svg>`,
    chat: `<svg width="${size}" height="${size}" viewBox="0 0 84 84" fill="none">
      <rect x="14" y="18" width="56" height="42" rx="12" fill="#FFFBF8" stroke="#DECBB8" stroke-width="2.5"/>
      <path d="M26 60 L22 70 L36 60" fill="#FFFBF8" stroke="#DECBB8" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="26" y="32" width="28" height="5" rx="2.5" fill="#E87A30"/>
      <rect x="26" y="43" width="20" height="5" rx="2.5" fill="#C9BEB3"/>
    </svg>`,
  };
  return icons[kind] || icons.doc;
}

// --- Tier 1: A-roll Editorial Serif Overlays ---

function renderSerifTitle(scene, t) {
  const showFrom = scene.showFrom ?? scene.from;
  const showTo = scene.showTo ?? scene.to;
  if (t < showFrom || t > showTo) return '';
  const pIn = easeOutCubic(prog(t, showFrom, 0.24));
  const pOut = clamp((showTo - t) / 0.18, 0, 1);
  const alpha = Math.min(pIn, pOut);
  const y = (1 - pIn) * 16;
  const large = scene.large || String(scene.title || '').length <= 6;
  const sub = scene.subnote ? `<div class="wg-serif-sub">${rich(scene.subnote)}</div>` : '';
  return `
    <div class="wg-serif-wrap" data-qa="text" data-qa-bg="#5A4336" style="opacity:${alpha};transform:translateY(${y}px)">
      <div class="wg-serif-title ${large ? 'large' : ''}">${rich(scene.title || '')}</div>
      ${sub}
    </div>
  `;
}

function renderFramedTitle(scene, t) {
  const showFrom = scene.showFrom ?? scene.from;
  const showTo = scene.showTo ?? scene.to;
  if (t < showFrom || t > showTo) return '';
  const frameIn = easeOutCubic(prog(t, showFrom, 0.14));
  const frameOut = clamp((showTo - t) / 0.14, 0, 1);
  const frameAlpha = Math.min(frameIn, frameOut);
  const titleIn = easeOutCubic(prog(t, showFrom + 0.14, 0.32));
  const titleAlpha = Math.min(titleIn, frameOut);
  const y = (1 - titleIn) * 12;
  return `
    <div class="wg-frame-shell" data-qa="frame" style="opacity:${frameAlpha}">
      <div class="wg-frame-strip wg-frame-top"></div>
      <div class="wg-frame-strip wg-frame-bottom"></div>
      <div class="wg-frame-strip wg-frame-left"></div>
      <div class="wg-frame-strip wg-frame-right"></div>
    </div>
    <div class="wg-framed-title-wrap" data-qa="text" data-qa-bg="#5A4336" style="opacity:${titleAlpha};transform:translateY(${y}px)">
      <div class="wg-framed-title">${rich(scene.title || '')}</div>
    </div>
  `;
}

function renderKeywordPair(scene, t) {
  const showFrom = scene.showFrom ?? scene.from;
  const showTo = scene.showTo ?? scene.to;
  if (t < showFrom || t > showTo) return '';
  const secondAt = scene.cues?.secondAt ?? (showFrom + 0.55);
  const pOut = clamp((showTo - t) / 0.16, 0, 1);
  const p1 = Math.min(easeOutCubic(prog(t, showFrom, 0.22)), pOut);
  const p2 = Math.min(easeOutCubic(prog(t, secondAt, 0.22)), pOut);
  return `
    <div class="wg-pair-wrap" data-qa="text" data-qa-bg="#5A4336">
      <div class="wg-pair-word" style="opacity:${p1};transform:translateY(${(1 - p1) * 12}px)">${rich(scene.left || '')}</div>
      <div class="wg-pair-word" style="opacity:${p2};transform:translateY(${(1 - p2) * 12}px)">${rich(scene.right || '')}</div>
    </div>
  `;
}

// --- Tier 2: A-roll Floating Evidence & Screenshot Cards ---

function renderCornerCard(scene, t) {
  const showFrom = scene.showFrom ?? scene.from;
  const showTo = scene.showTo ?? scene.to;
  if (t < showFrom || t > showTo) return '';
  const pIn = easeOutBack(prog(t, showFrom, 0.26));
  const pOut = clamp((showTo - t) / 0.16, 0, 1);
  const alpha = Math.min(clamp(pIn), pOut);
  const side = scene.side === 'right' ? 'right' : 'left';
  const img = scene.image ? `<img class="wg-corner-img" src="${esc(scene.image)}" alt="" />` : '';
  const hasBody = scene.title || scene.meta;
  const body = hasBody
    ? `<div class="wg-corner-body">
        ${scene.title ? `<div class="wg-corner-title">${rich(scene.title)}</div>` : ''}
        ${scene.meta ? `<div class="wg-corner-meta"><span>${rich(scene.meta)}</span></div>` : ''}
      </div>`
    : '';
  return `
    <div class="wg-corner-card ${side}" data-qa="card" style="opacity:${alpha};transform:scale(${0.92 + 0.08 * clamp(pIn)})">
      ${img}
      ${body}
    </div>
  `;
}

function renderBannerCard(scene, t) {
  const showFrom = scene.showFrom ?? scene.from;
  const showTo = scene.showTo ?? scene.to;
  if (t < showFrom || t > showTo) return '';
  const pIn = easeOutCubic(prog(t, showFrom, 0.22));
  const pOut = clamp((showTo - t) / 0.16, 0, 1);
  const alpha = Math.min(pIn, pOut);
  const arrowP = easeOutCubic(prog(t, showFrom + 0.12, 0.24));

  let inner = '';
  let cardCls = 'wg-banner-card';
  if (scene.image) {
    cardCls += ' image-only';
    inner = `<img class="wg-banner-img" src="${esc(scene.image)}" alt="" />`;
  } else {
    if (scene.tone === 'light') cardCls += ' light';
    const metrics = (scene.metrics || []).map(m => `
      <div class="wg-metric ${m.highlight ? 'hi' : ''}">
        <span class="wg-metric-val">${esc(m.value)}</span>
        <span class="wg-metric-label">${esc(m.label)}</span>
      </div>
    `).join('');
    inner = `
      <div class="wg-banner-head">
        <div class="wg-banner-name">${rich(scene.title || '')}</div>
        ${scene.subtitle ? `<div class="wg-banner-sub">${esc(scene.subtitle)}</div>` : ''}
      </div>
      <div class="wg-banner-metrics">${metrics}</div>
    `;
  }

  let arrowSvg = '';
  if (scene.arrow !== false) {
    const pos = scene.arrow || 'left';
    const xOffset = pos === 'right' ? 620 : pos === 'center' ? 370 : 120;
    arrowSvg = `
      <svg class="wg-curved-arrow" viewBox="0 0 944 112" style="opacity:${arrowP}">
        <g transform="translate(${xOffset}, 0)">
          <path d="M 18 98 C 22 52, 54 22, 108 12" fill="none" stroke="#FFFDF9" stroke-width="11" stroke-linecap="round"/>
          <path d="M 78 6 L 114 11 L 96 42" fill="none" stroke="#FFFDF9" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
      </svg>
    `;
  }

  return `
    <div class="wg-banner-wrap" style="opacity:${alpha};transform:translateY(${(1 - pIn) * -16}px)">
      <div class="${cardCls}" data-qa="card">${inner}</div>
      ${arrowSvg}
    </div>
  `;
}

function renderFloatVisual(scene, t) {
  const showFrom = scene.showFrom ?? scene.from;
  const showTo = scene.showTo ?? scene.to;
  if (scene.opening) {
    const keyPoints = Array.isArray(scene.opening.keyPoints) ? scene.opening.keyPoints : [];
    const showCard = Boolean(scene.opening.card && scene.opening.card.precomposed !== true && keyPoints.length && t >= showFrom && t < showTo);
    const rows = showCard ? keyPoints.map(point => `<li>${esc(point.text.trim())}</li>`).join('') : '';
    const points = rows ? `<div class="wg-float-card no-kicker wg-points" data-qa="card">
      <strong>本期要点</strong><ul>${rows}</ul>
    </div>` : '';
    const plate = scene.opening.titlePlate;
    const showPlate = Boolean(plate?.title) && t >= 0 && t < 3;
    if (!plate?.title) return points;
    if (!showPlate && !points) return '';
    return `<div class="wg-titled-opening">
      ${showPlate ? `<div class="wg-opening-title" data-qa="card">
        ${plate.episode ? `<span>${esc(plate.episode)}</span>` : ''}
        <strong>${esc(plate.title)}</strong>
      </div>` : ''}
      ${points}
    </div>`;
  }

  if (t < showFrom || t > showTo) return '';
  const pIn = easeOutCubic(prog(t, showFrom, 0.22));
  const pOut = clamp((showTo - t) / 0.16, 0, 1);
  const alpha = Math.min(pIn, pOut);

  // Support optional top kicker like "AIGC -> 耗费额度"
  let kickerHtml = '';
  if (scene.kickerLeft && scene.kickerRight) {
    kickerHtml = `
      <div class="wg-float-kicker" data-qa="text" data-qa-bg="#5A4336" style="opacity:${alpha};transform:translateY(${(1 - pIn) * -10}px)">
        <span>${rich(scene.kickerLeft)}</span>
        <span class="wg-arrow-badge">→</span>
        <span>${rich(scene.kickerRight)}</span>
      </div>
    `;
  } else if (scene.kicker) {
    kickerHtml = `
      <div class="wg-float-kicker" data-qa="text" data-qa-bg="#5A4336" style="opacity:${alpha};transform:translateY(${(1 - pIn) * -10}px)">
        <span>${rich(scene.kicker)}</span>
      </div>
    `;
  }

  // Pick active item when multi-image rapid switch is configured
  let activeImg = scene.image || null;
  if (Array.isArray(scene.images) && scene.images.length) {
    const switches = Array.isArray(scene.cues?.switchAt) ? scene.cues.switchAt : [];
    let idx = 0;
    for (let i = 0; i < switches.length; i++) {
      if (t >= switches[i]) idx = Math.min(i + 1, scene.images.length - 1);
    }
    if (!switches.length && scene.images.length > 1) {
      const span = Math.max(0.4, showTo - showFrom);
      idx = Math.min(scene.images.length - 1, Math.floor(((t - showFrom) / span) * scene.images.length));
    }
    activeImg = scene.images[idx];
  }

  let bodyHtml = '';
  if (activeImg) {
    bodyHtml = `<img class="wg-float-img" src="${esc(activeImg)}" alt="" />`;
  } else if (Array.isArray(scene.chatBubbles) && scene.chatBubbles.length) {
    bodyHtml = `
      <div class="wg-chat-stack">
        ${scene.chatBubbles.map(b => `
          <div class="wg-chat-row ${b.from === 'me' ? 'me' : 'other'}">
            <div class="wg-chat-bubble">${rich(b.text || '')}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  const captionHtml = (scene.caption || scene.badge)
    ? `<div class="wg-float-caption">
        <span>${rich(scene.caption || '')}</span>
        ${scene.badge ? `<span class="wg-float-badge">${esc(scene.badge)}</span>` : ''}
      </div>`
    : '';

  return `
    ${kickerHtml}
    <div class="wg-float-card ${kickerHtml ? '' : 'no-kicker'}" data-qa="card" style="opacity:${alpha};transform:translateY(${(1 - pIn) * 20}px)">
      ${bodyHtml}
      ${captionHtml}
    </div>
  `;
}

// --- Tier 3: AI Concept Illustration Cards ---

function conceptArtBlock(scene) {
  if (scene.image) {
    return `<div class="wg-concept-art-box"><img src="${esc(scene.image)}" alt="" /></div>`;
  }
  return `
    <div class="wg-concept-placeholder">
      <span class="wg-concept-placeholder-tag">AI 概念配图位 · 16:9 / 4:3 暖白极简风</span>
      <div class="wg-concept-placeholder-text">${rich(scene.placeholderText || scene.caption || '待填入 AI 概念配图')}</div>
    </div>
  `;
}

function renderConceptFloat(scene, t) {
  const showFrom = scene.showFrom ?? scene.from;
  const showTo = scene.showTo ?? scene.to;
  if (t < showFrom || t > showTo) return '';
  const pIn = easeOutCubic(prog(t, showFrom, 0.24));
  const pOut = clamp((showTo - t) / 0.16, 0, 1);
  const alpha = Math.min(pIn, pOut);

  const kickerHtml = scene.title
    ? `<div class="wg-float-kicker" data-qa="text" data-qa-bg="#5A4336" style="opacity:${alpha};transform:translateY(${(1 - pIn) * -10}px)"><span>${rich(scene.title)}</span></div>`
    : '';
  const footHtml = scene.caption
    ? `<div class="wg-concept-foot"><span class="wg-dot"></span><span>${rich(scene.caption)}</span></div>`
    : '';

  return `
    ${kickerHtml}
    <div class="wg-concept-float-card ${kickerHtml ? '' : 'no-kicker'}" data-qa="card" style="opacity:${alpha};transform:translateY(${(1 - pIn) * 22}px)">
      ${conceptArtBlock(scene)}
      ${footHtml}
    </div>
  `;
}

function renderGridConcept(scene, t, ctx) {
  const alpha = envelopeOpacity(scene, t, ctx);
  const titleP = easeOutCubic(prog(t, scene.from, 0.22));
  const cardP = easeOutCubic(prog(t, scene.from + 0.10, 0.26));
  const tags = (scene.tags || []).map((tg, i) => {
    const tp = easeOutCubic(prog(t, scene.from + 0.24 + i * 0.14, 0.22));
    return `<span class="wg-grid-concept-tag" style="opacity:${tp};transform:translateY(${(1 - tp) * 10}px)">${rich(tg)}</span>`;
  }).join('');

  return `
    <div class="wg-scene" style="opacity:${alpha}">
      <div class="wg-grid-bg"></div>
      <div class="wg-grid-stage">
        <div class="wg-grid-title" style="opacity:${titleP};transform:translateY(${(1 - titleP) * 12}px)">${rich(scene.title || '')}</div>
        ${scene.subnote ? `<div class="wg-grid-sub" style="opacity:${titleP}">${rich(scene.subnote)}</div>` : ''}
        <div class="wg-grid-concept-frame" data-qa="card" style="opacity:${cardP};transform:translateY(${(1 - cardP) * 18}px)">
          ${conceptArtBlock(scene)}
          ${tags ? `<div class="wg-grid-concept-tags">${tags}</div>` : ''}
        </div>
      </div>
    </div>
  `;
}

// --- Tier 4: Full-Frame Minimalist Grid Diagrams (0% PiP) ---

function renderGridFlow(scene, t, ctx) {
  const alpha = envelopeOpacity(scene, t, ctx);
  const titleP = easeOutCubic(prog(t, scene.from, 0.22));
  const topItems = (scene.topItems || []).slice(0, 3);
  const bottomAt = scene.cues?.bottomAt ?? (scene.from + 1.4);
  const bottomP = easeOutCubic(prog(t, bottomAt, 0.28));
  const steps = scene.steps || [];

  const cardsHtml = topItems.map((item, i) => {
    const cp = easeOutBack(prog(t, scene.from + 0.16 + i * 0.22, 0.28));
    return `
      <div class="wg-mini-card" data-qa="card" style="opacity:${clamp(cp)};transform:translateY(${(1 - clamp(cp)) * 18}px)">
        <div class="wg-mini-dots"><span></span><span></span><span></span></div>
        <div class="wg-mini-icon-well">${miniIconSvg(item.icon || 'doc', 88)}</div>
        <div class="wg-mini-label">${rich(item.label || '')}</div>
      </div>
    `;
  }).join('');

  const highlightAt = Array.isArray(scene.cues?.highlightAt) ? scene.cues.highlightAt : [];
  let activeStepIdx = -1;
  for (let i = 0; i < highlightAt.length; i++) {
    if (t >= highlightAt[i]) activeStepIdx = i;
  }

  const pillsHtml = steps.map((st, i) => {
    const sp = easeOutCubic(prog(t, bottomAt + 0.18 + i * 0.22, 0.24));
    const isActive = activeStepIdx === i;
    const conn = i < steps.length - 1 ? `<div class="wg-pill-connector" style="opacity:${sp}"></div>` : '';
    return `
      <div class="wg-step-pill ${isActive ? 'active' : ''}" style="opacity:${sp};transform:scale(${0.95 + 0.05 * sp})">${rich(st)}</div>
      ${conn}
    `;
  }).join('');

  return `
    <div class="wg-scene" style="opacity:${alpha}">
      <div class="wg-grid-bg"></div>
      <div class="wg-grid-stage">
        <div class="wg-grid-title" style="opacity:${titleP};transform:translateY(${(1 - titleP) * 12}px)">${rich(scene.title || '')}</div>
        <div class="wg-flow-top">${cardsHtml}</div>
        <svg class="wg-bracket-svg" viewBox="0 0 680 44" style="opacity:${bottomP}">
          <path d="M 12 0 L 12 20 Q 12 30 22 30 L 658 30 Q 668 30 668 20 L 668 0" fill="none" stroke="#B99F88" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="340" y1="30" x2="340" y2="44" stroke="#B99F88" stroke-width="2.5"/>
        </svg>
        <div class="wg-unified-card" data-qa="card" style="opacity:${bottomP};transform:translateY(${(1 - bottomP) * 20}px)">
          <div class="wg-unified-title">${rich(scene.bottomTitle || '同一套逻辑')}</div>
          <div class="wg-pill-row">${pillsHtml}</div>
        </div>
      </div>
    </div>
  `;
}

function renderGridStack(scene, t, ctx) {
  const alpha = envelopeOpacity(scene, t, ctx);
  const titleP = easeOutCubic(prog(t, scene.from, 0.24));
  const items = scene.items || [];
  const itemTimes = Array.isArray(scene.cues?.itemsAt) ? scene.cues.itemsAt : [];

  const cardsHtml = items.map((item, i) => {
    const start = itemTimes[i] ?? (scene.from + 0.24 + i * 0.45);
    const p = easeOutCubic(prog(t, start, 0.28));
    const offset = 0;
    return `
      <div class="wg-stack-card" data-qa="card" style="opacity:${p};transform:translateX(${offset}px) translateY(${(1 - p) * 22}px)">
        <div class="wg-stack-icon">${miniIconSvg(item.icon || (i % 2 === 0 ? 'window' : 'layers'), 58)}</div>
        <div class="wg-stack-text">
          <div class="wg-stack-label">${rich(item.label || '')}</div>
          ${item.desc ? `<div class="wg-stack-desc">${rich(item.desc)}</div>` : ''}
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="wg-scene" style="opacity:${alpha}">
      <div class="wg-grid-bg"></div>
      <div class="wg-grid-stage">
        <div class="wg-grid-title" style="opacity:${titleP};transform:translateY(${(1 - titleP) * 12}px)">${rich(scene.title || '')}</div>
        <div class="wg-stack-list">${cardsHtml}</div>
      </div>
    </div>
  `;
}

function renderGridNote(scene, t, ctx) {
  const alpha = envelopeOpacity(scene, t, ctx);
  const cardP = easeOutCubic(prog(t, scene.from, 0.26));
  const topTitleAt = scene.cues?.topTitleAt ?? (scene.from + Math.max(1.2, (scene.to - scene.from) * 0.58));
  const topTitleP = scene.topTitle ? easeOutCubic(prog(t, topTitleAt, 0.28)) : 0;
  const rows = scene.rows || [];
  const rowTimes = Array.isArray(scene.cues?.rowsAt) ? scene.cues.rowsAt : [];

  const rowsHtml = rows.map((row, i) => {
    const item = typeof row === 'string' ? { text: row } : row;
    const start = rowTimes[i] ?? (scene.from + 0.25 + i * 0.42);
    const p = easeOutCubic(prog(t, start, 0.26));
    return `
      <div class="wg-note-row ${item.highlight ? 'highlight' : ''}" style="opacity:${p};transform:translateY(${(1 - p) * 14}px)">
        <div class="wg-note-row-left">
          <span class="wg-note-bullet"></span>
          <span>${rich(item.text || '')}</span>
        </div>
        <span class="wg-note-line"></span>
      </div>
    `;
  }).join('');

  return `
    <div class="wg-scene" style="opacity:${alpha}">
      <div class="wg-grid-bg"></div>
      <div class="wg-grid-stage">
        ${scene.topTitle ? `<div class="wg-note-top-title" style="opacity:${topTitleP};transform:translateY(${(1 - topTitleP) * 10}px)">${rich(scene.topTitle)}</div>` : ''}
        <div class="wg-note-card" data-qa="card" style="opacity:${cardP};transform:translateY(${(1 - cardP) * 18}px)">
          <div class="wg-note-head">
            <span class="wg-note-bar"></span>
            <span class="wg-note-title">${rich(scene.title || '笔记')}</span>
          </div>
          <div class="wg-note-rows">${rowsHtml}</div>
        </div>
      </div>
    </div>
  `;
}

function renderGridQuote(scene, t, ctx) {
  const alpha = envelopeOpacity(scene, t, ctx);
  const titleP = easeOutCubic(prog(t, scene.from, 0.22));
  const cardP = easeOutCubic(prog(t, scene.from + 0.08, 0.26));
  const lines = scene.lines || [];
  const lineTimes = Array.isArray(scene.cues?.linesAt) ? scene.cues.linesAt : [];

  const itemsHtml = lines.map((line, i) => {
    const start = lineTimes[i] ?? (scene.from + 0.16 + i * 0.35);
    const p = easeOutCubic(prog(t, start, 0.24));
    return `
      <div class="wg-quote-item" style="opacity:${p};transform:translateY(${(1 - p) * 12}px)">
        <span class="wg-dot"></span>
        <span>${rich(line)}</span>
      </div>
    `;
  }).join('');

  return `
    <div class="wg-scene" style="opacity:${alpha}">
      <div class="wg-grid-bg"></div>
      <div class="wg-grid-stage">
        <div class="wg-grid-title" style="opacity:${titleP};transform:translateY(${(1 - titleP) * 12}px)">${rich(scene.title || '')}</div>
        <div class="wg-quote-wrap" style="opacity:${cardP};transform:translateY(${(1 - cardP) * 18}px)">
          <div class="wg-quote-bubble" data-qa="card">
            ${itemsHtml}
          </div>
          <div class="wg-quote-tail"></div>
        </div>
      </div>
    </div>
  `;
}

const REGISTRY = {
  serifTitle: renderSerifTitle,
  framedTitle: renderFramedTitle,
  keywordPair: renderKeywordPair,
  cornerCard: renderCornerCard,
  bannerCard: renderBannerCard,
  floatVisual: renderFloatVisual,
  conceptFloat: renderConceptFloat,
  gridConcept: renderGridConcept,
  gridFlow: renderGridFlow,
  gridStack: renderGridStack,
  gridNote: renderGridNote,
  gridQuote: renderGridQuote,
};

export function listTemplates() {
  return Object.keys(REGISTRY);
}

export function renderSceneHtml(scene, t, ctx = {}) {
  const fn = REGISTRY[scene.template];
  if (!fn) return '';
  return fn(scene, t, ctx);
}

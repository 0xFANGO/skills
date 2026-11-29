// Framed IP Theme — Default 9:16 Talking-Head Frame + Hannotate Typography + 8 Palettes + 8 Editing Tricks

const PALETTES = {
  'mustard-cobalt': { code: 'Y1', bg: '#F3C856', border: '#E1B542', titleColor: '#1E1B17', fillHex: '#2E62CE', restHex: '#FFF8E4', seed: 41 },
  'ice-blue':       { code: 'Y2', bg: '#C2DCF0', border: '#ABC9E2', titleColor: '#172636', fillHex: '#E25B30', restHex: '#F4F9FD', seed: 42 },
  'pistachio':      { code: 'Y3', bg: '#CDE5C5', border: '#B7D4AE', titleColor: '#192B20', fillHex: '#245E43', restHex: '#F5FBF3', seed: 43 },
  'apricot':        { code: 'Y4', bg: '#F5D1C1', border: '#E4BDA9', titleColor: '#261B17', fillHex: '#2B5AC6', restHex: '#FFF6F2', seed: 44 },
  'periwinkle':     { code: 'Y5', bg: '#D7DBF2', border: '#C1C7E5', titleColor: '#1C2038', fillHex: '#3552B8', restHex: '#F6F7FD', seed: 45 },
  'butter-lemon':   { code: 'Y6', bg: '#F6E8AA', border: '#E4D490', titleColor: '#222118', fillHex: '#2C6B4E', restHex: '#FFFDF0', seed: 46 },
  'oat-milk':       { code: 'Y7', bg: '#F4F1EA', border: '#DFDBD1', titleColor: '#1B1D21', fillHex: '#2B63D9', restHex: '#DFDBD0', seed: 47 },
  'washed-denim':   { code: 'Y8', bg: '#5576A1', border: '#698AB5', titleColor: '#FFFDF8', fillHex: '#F6D15E', restHex: '#3E5B82', seed: 48 },
};

const CODE_TO_KEY = Object.fromEntries(Object.entries(PALETTES).map(([k, v]) => [v.code.toLowerCase(), k]));

const FULL_DARK_TEMPLATES = new Set([
  'circleAvatar',
  'cornerChars',
  'framePullback',
  'tiltAside',
  'frostedBeat',
  'irisSignoff',
]);

function clamp(v, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v));
}

function prog(t, start, dur = 0.26) {
  if (dur <= 0) return t >= start ? 1 : 0;
  return clamp((t - start) / dur, 0, 1);
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - clamp(x), 3);
}

function easeInOutCubic(x) {
  const p = clamp(x);
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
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

function rich(s) {
  let out = esc(s);
  out = out.replace(/`([^`]+)`/g, '<span class="fip-code">$1</span>');
  out = out.replace(/\*([^*]+)\*/g, '<span class="fip-accent">$1</span>');
  return out;
}

export function resolvePalette(rawKey, theme = null) {
  const norm = String(rawKey || theme?.defaultPalette || 'mustard-cobalt').trim().toLowerCase();
  const mapped = CODE_TO_KEY[norm] || norm;
  return theme?.palettes?.[mapped] || PALETTES[mapped] || PALETTES['mustard-cobalt'];
}

function roundedRectSubpath(x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  return `M ${x + rr} ${y} H ${x + w - rr} A ${rr} ${rr} 0 0 1 ${x + w} ${y + rr} V ${y + h - rr} A ${rr} ${rr} 0 0 1 ${x + w - rr} ${y + h} H ${x + rr} A ${rr} ${rr} 0 0 1 ${x} ${y + h - rr} V ${y + rr} A ${rr} ${rr} 0 0 1 ${x + rr} ${y} Z`;
}

function rotatedRoundedRectSubpath(x, y, w, h, r, deg) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rot = (px, py) => {
    const dx = px - cx;
    const dy = py - cy;
    return [
      (cx + dx * cos - dy * sin).toFixed(2),
      (cy + dx * sin + dy * cos).toFixed(2),
    ];
  };
  const [p1x, p1y] = rot(x + rr, y);
  const [p2x, p2y] = rot(x + w - rr, y);
  const [p3x, p3y] = rot(x + w, y + rr);
  const [p4x, p4y] = rot(x + w, y + h - rr);
  const [p5x, p5y] = rot(x + w - rr, y + h);
  const [p6x, p6y] = rot(x + rr, y + h);
  const [p7x, p7y] = rot(x, y + h - rr);
  const [p8x, p8y] = rot(x, y + rr);
  return `M ${p1x} ${p1y} L ${p2x} ${p2y} A ${rr} ${rr} ${deg} 0 1 ${p3x} ${p3y} L ${p4x} ${p4y} A ${rr} ${rr} ${deg} 0 1 ${p5x} ${p5y} L ${p6x} ${p6y} A ${rr} ${rr} ${deg} 0 1 ${p7x} ${p7y} L ${p8x} ${p8y} A ${rr} ${rr} ${deg} 0 1 ${p1x} ${p1y} Z`;
}

function circleSubpath(cx, cy, r) {
  if (r <= 0.5) return '';
  return `M ${(cx - r).toFixed(2)} ${cy.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(cx + r).toFixed(2)} ${cy.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(cx - r).toFixed(2)} ${cy.toFixed(2)} Z`;
}

const CRAYON_CACHE = new Map();
let PAPER_GRAIN_URL = null;

function getPaperGrainUrl() {
  if (PAPER_GRAIN_URL !== null) return PAPER_GRAIN_URL;
  if (typeof document === 'undefined') return '';
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(256, 256);
  let s = 133791;
  for (let i = 0; i < img.data.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const v = 108 + ((s >>> 24) & 31);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  PAPER_GRAIN_URL = c.toDataURL('image/png');
  return PAPER_GRAIN_URL;
}

function studioBackdropDef(id = 'fipStudioGrad') {
  return `<defs><radialGradient id="${id}" cx="50%" cy="42%" r="68%"><stop offset="0%" stop-color="#1E1B17"/><stop offset="56%" stop-color="#0E0D0B"/><stop offset="100%" stop-color="#060605"/></radialGradient></defs>`;
}

function getCrayonStripUrls(pal, trackW = 980, trackH = 54) {
  const key = `${pal.fillHex}|${pal.restHex}|${pal.seed}|${trackW}x${trackH}`;
  if (CRAYON_CACHE.has(key)) return CRAYON_CACHE.get(key);
  if (typeof document === 'undefined') return { restUrl: '', fillUrl: '' };

  const renderStrip = (color, seed, alphaGrain) => {
    const c = document.createElement('canvas');
    c.width = trackW;
    c.height = trackH;
    const ctx = c.getContext('2d');
    let s = seed >>> 0;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const x0 = 20;
    const x1 = trackW - 20;
    const midY = trackH / 2;

    ctx.save();
    for (let pass = 0; pass < 26; pass++) {
      const yOff = (rand() - 0.5) * 15;
      const lw = 6 + rand() * 7;
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.36 + rand() * 0.44;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.moveTo(x0 + (rand() - 0.5) * 4, midY + yOff);
      for (let x = x0 + 22; x < x1; x += 24) {
        ctx.lineTo(x, midY + yOff + (rand() - 0.5) * 2.8);
      }
      ctx.lineTo(x1 + (rand() - 0.5) * 4, midY + yOff);
      ctx.stroke();
    }

    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = color;
    ctx.lineWidth = 17;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, midY);
    ctx.lineTo(x1, midY);
    ctx.stroke();

    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < Math.floor((x1 - x0) * 1.9); i++) {
      const gx = x0 - 8 + rand() * (x1 - x0 + 16);
      const gy = midY + (rand() - 0.5) * 26;
      const distEdge = Math.abs(gy - midY) / 13;
      if (rand() < (distEdge > 0.68 ? 0.52 : alphaGrain)) {
        ctx.globalAlpha = 0.24 + rand() * 0.52;
        ctx.beginPath();
        ctx.arc(gx, gy, 0.9 + rand() * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return c.toDataURL('image/png');
  };

  const urls = {
    restUrl: renderStrip(pal.restHex, pal.seed || 41, 0.20),
    fillUrl: renderStrip(pal.fillHex, (pal.seed || 41) + 17, 0.25),
  };
  CRAYON_CACHE.set(key, urls);
  return urls;
}

export function renderFrameChromeHtml(scene, t, ctx = {}) {
  if (ctx.orientation === 'landscape') return '';
  if (ctx.episode?.frameChrome === false) return '';
  if (scene?.mode === 'broll-full') return '';
  if (scene?.template && FULL_DARK_TEMPLATES.has(scene.template)) return '';

  const W = ctx.canvas?.width || 1080;
  const H = ctx.canvas?.height || 1920;
  const pal = resolvePalette(scene?.palette || ctx.episode?.palette, ctx.theme);
  const isSplitStage = scene?.template === 'splitStage';
  const win = isSplitStage
    ? (ctx.layout?.splitStage?.lower || { x: 84, y: 710, w: 912, h: 614, radius: 34 })
    : (ctx.layout?.framedWindow || { x: 84, y: 136, w: 912, h: 1188, radius: 36 });

  const holePath = roundedRectSubpath(win.x, win.y, win.w, win.h, win.radius || 36);
  const dur = Math.max(0.2, Number(ctx.duration || 1));
  const progress = clamp(t / dur, 0.025, 1.0);
  const trackW = Math.max(240, Math.round(win.w - 32));
  const { restUrl, fillUrl } = getCrayonStripUrls(pal, trackW, 54);
  const ipLeftPx = Math.round(28 + progress * (trackW - 56));
  const gentleBob = (Math.sin(t * Math.PI * 1.35) * 1.4).toFixed(2);

  const rawCoverTitle = String(ctx.episode?.coverTitle || ctx.episode?.title || '').trim();
  const charCount = Array.from(rawCoverTitle).length;
  const titleFontPx = charCount > 17 ? 36 : charCount > 13 ? 42 : 46;
  const stickerUrl = ctx.episode?.themeAssets?.stickerUrl || '';

  const grainUrl = getPaperGrainUrl();
  const bezelMaskId = isSplitStage ? 'fipMaskSplit' : 'fipMaskFull';
  return `
    <div class="fip-chrome">
      <svg class="fip-frame-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="fipMatteGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.09" />
            <stop offset="48%" stop-color="#FFFFFF" stop-opacity="0.0" />
            <stop offset="100%" stop-color="#000000" stop-opacity="0.07" />
          </linearGradient>
          <mask id="${bezelMaskId}">
            <rect width="${W}" height="${H}" fill="#FFF" />
            <rect x="${win.x}" y="${win.y}" width="${win.w}" height="${win.h}" rx="${win.radius || 36}" fill="#000" />
          </mask>
        </defs>
        <path fill="${pal.bg}" fill-rule="evenodd" d="M 0 0 H ${W} V ${H} H 0 Z ${holePath}" />
        <path fill="url(#fipMatteGrad)" fill-rule="evenodd" d="M 0 0 H ${W} V ${H} H 0 Z ${holePath}" />
        <rect x="${win.x - 1}" y="${win.y - 1}" width="${win.w + 2}" height="${win.h + 2}" rx="${(win.radius || 36) + 1}"
          fill="none" stroke="rgba(22,18,13,0.16)" stroke-width="6" />
        <rect x="${win.x}" y="${win.y}" width="${win.w}" height="${win.h}" rx="${win.radius || 36}"
          fill="none" stroke="${pal.border}" stroke-width="2.5" />
      </svg>
      ${grainUrl ? `<svg class="fip-frame-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><image href="${grainUrl}" width="${W}" height="${H}" preserveAspectRatio="none" mask="url(#${bezelMaskId})" opacity="0.055" /></svg>` : ''}
      <div class="fip-footer" data-qa-bg="${pal.bg}">
        <div class="fip-progress-wrap">
          ${stickerUrl ? `<img class="fip-ip-mini" src="${esc(stickerUrl)}" alt="" style="left:${ipLeftPx}px;transform:translateX(-50%) translateY(${gentleBob}px)" />` : ''}
          <div class="fip-crayon-track">
            ${restUrl ? `<img class="fip-crayon-rest" src="${restUrl}" alt="" />` : ''}
            <div class="fip-crayon-fill-clip" style="width:${(progress * 100).toFixed(3)}%">
              ${fillUrl ? `<img class="fip-crayon-fill" src="${fillUrl}" style="width:${trackW}px" alt="" />` : ''}
            </div>
          </div>
        </div>
        ${rawCoverTitle ? `<div class="fip-cover-title" style="color:${pal.titleColor};font-size:${titleFontPx}px">${esc(rawCoverTitle)}</div>` : ''}
      </div>
    </div>
  `;
}

// --- 8 Portrait Editing Techniques ---

function buildArcCharsHtml(text, { radiusPx = 388, strokeColor = '#4580E6', fontSizePx = 92 } = {}) {
  const chars = Array.from(String(text || '').trim());
  if (!chars.length) return '';
  const n = chars.length;
  const spreadDeg = Math.min(92, Math.max(34, (n - 1) * 19));
  return chars.map((ch, idx) => {
    const u = n === 1 ? 0 : idx / (n - 1) - 0.5;
    const deg = u * spreadDeg;
    return `<span class="fip-arc-ch" style="font-size:${fontSizePx}px;-webkit-text-stroke:15px ${strokeColor};transform:translate(-50%,-50%) rotate(${deg.toFixed(2)}deg) translateY(-${radiusPx}px)">${esc(ch)}</span>`;
  }).join('');
}

function renderCircleAvatar(scene, t, ctx = {}) {
  const W = ctx.canvas?.width || 1080;
  const H = ctx.canvas?.height || 1920;
  const spec = ctx.layout?.circleAvatar || { cx: 540, cy: 760, r: 280 };
  const cx = spec.cx ?? 540;
  const cy = spec.cy ?? 760;
  const baseR = spec.r ?? 280;
  const pIn = easeOutBack(prog(t, scene.from, 0.24));
  const r = baseR * clamp(pIn, 0.05, 1.04);
  const arcText = scene.arcText || scene.topText || scene.title || '';
  const bottomText = scene.bottomText || scene.pill || scene.subnote || '';
  const pillP = easeOutCubic(prog(t, scene.from + 0.10, 0.22));
  const strokeColor = scene.strokeColor || '#4580E6';

  return `
    <div class="fip-dark-stage" data-qa-bg="#050505">
      <svg class="fip-frame-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        ${studioBackdropDef('fipGradCircle')}
        <path fill="url(#fipGradCircle)" fill-rule="evenodd" d="M 0 0 H ${W} V ${H} H 0 Z ${circleSubpath(cx, cy, r)}" />
        <circle cx="${cx}" cy="${cy}" r="${r.toFixed(2)}" fill="none" stroke="rgba(255,246,226,0.22)" stroke-width="3.5" />
      </svg>
      ${arcText ? `<div class="fip-arc-origin" style="opacity:${clamp(pIn)}">${buildArcCharsHtml(arcText, { radiusPx: Math.round(baseR + 92), strokeColor })}</div>` : ''}
      ${bottomText ? `
        <div class="fip-circle-pill-wrap" style="opacity:${pillP};transform:translateY(${(1 - pillP) * 18}px)">
          <div class="fip-dark-gold-pill" data-qa-bg="#1A1812" style="font-size:96px">${rich(bottomText)}</div>
        </div>
      ` : ''}
    </div>
  `;
}


function renderCornerNote(scene, t, ctx = {}) {
  const showFrom = scene.showFrom ?? scene.from;
  const showTo = scene.showTo ?? scene.to;
  if (t < showFrom || t > showTo) return '';
  const pIn = easeOutBack(prog(t, showFrom, 0.24));
  const pOut = clamp((showTo - t) / 0.16, 0, 1);
  const alpha = Math.min(clamp(pIn), pOut);
  const badge = scene.badge || scene.tag || '';
  const rawNotes = scene.notes ?? scene.keywords ?? scene.subnote ?? scene.title ?? '';
  const notesHtml = Array.isArray(rawNotes)
    ? rawNotes.filter(Boolean).map(n => `<span class="fip-cn-item">${esc(n)}</span>`).join('<span class="fip-cn-slash">/</span>')
    : (rawNotes ? `<span class="fip-cn-item">${rich(rawNotes)}</span>` : '');
  const pal = resolvePalette(scene.palette || ctx.episode?.palette, ctx.theme);
  const pillBg = pal?.bg || '#F3E3D8';
  const pillText = pal?.titleColor || '#2B221E';

  return `
    <div class="fip-corner-note" style="opacity:${alpha};transform:translateY(${(1 - clamp(pIn)) * 12}px) scale(${0.92 + 0.08 * clamp(pIn)})">
      ${badge ? `<div class="fip-cn-pill" data-qa-bg="${pillBg}" style="background:${pillBg};color:${pillText}">${esc(badge)}</div>` : ''}
      ${notesHtml ? `<div class="fip-cn-notes" data-qa-bg="#14161A">${notesHtml}</div>` : ''}
    </div>
  `;
}

function renderCornerChars(scene, t, ctx = {}) {
  const W = ctx.canvas?.width || 1080;
  const H = ctx.canvas?.height || 1920;
  const win = ctx.layout?.cornerCharsWindow || { x: 186, y: 340, w: 708, h: 980, radius: 32 };
  const rawChars = Array.isArray(scene.chars)
    ? scene.chars
    : (String(scene.chars || scene.title || '必须收藏').match(/[A-Za-z0-9]+|[^\s]/g) || []).slice(0, 4);
  const slots = ['tl', 'tr', 'bl', 'br'];
  const charsHtml = slots.map((cls, i) => {
    const ch = rawChars[i] || '';
    if (!ch) return '';
    const cp = easeOutBack(prog(t, scene.from + 0.06 + i * 0.08, 0.22));
    return `<div class="fip-corner-char ${cls}" style="opacity:${clamp(cp)};transform:scale(${0.72 + 0.28 * cp})">${esc(ch)}</div>`;
  }).join('');

  return `
    <div class="fip-dark-stage" data-qa-bg="#080808">
      <svg class="fip-frame-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        ${studioBackdropDef('fipGradCorner')}
        <path fill="url(#fipGradCorner)" fill-rule="evenodd" d="M 0 0 H ${W} V ${H} H 0 Z ${roundedRectSubpath(win.x, win.y, win.w, win.h, win.radius)}" />
        <rect x="${win.x}" y="${win.y}" width="${win.w}" height="${win.h}" rx="${win.radius}" fill="none" stroke="rgba(255,246,226,0.22)" stroke-width="3.5" />
      </svg>
      ${charsHtml}
    </div>
  `;
}

function renderFramePullback(scene, t, ctx = {}) {
  const W = ctx.canvas?.width || 1080;
  const H = ctx.canvas?.height || 1920;
  const target = ctx.layout?.framePullbackWindow || { x: 144, y: 336, w: 792, h: 1004, radius: 32 };
  const start = ctx.layout?.framedWindow || { x: 84, y: 136, w: 912, h: 1188, radius: 36 };
  const p = easeOutCubic(prog(t, scene.from, 0.22));
  const wx = start.x + (target.x - start.x) * p;
  const wy = start.y + (target.y - start.y) * p;
  const ww = start.w + (target.w - start.w) * p;
  const wh = start.h + (target.h - start.h) * p;
  const wr = start.radius + (target.radius - start.radius) * p;

  const headText = scene.topText || scene.title || '';
  const bottomText = scene.bottomText || scene.pill || '';
  const headP = easeOutCubic(prog(t, scene.from + 0.08, 0.22));

  return `
    <div class="fip-dark-stage" data-qa-bg="#0B0B0A">
      <svg class="fip-frame-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        ${studioBackdropDef('fipGradPull')}
        <path fill="url(#fipGradPull)" fill-rule="evenodd" d="M 0 0 H ${W} V ${H} H 0 Z ${roundedRectSubpath(wx, wy, ww, wh, wr)}" />
        <rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="${ww.toFixed(1)}" height="${wh.toFixed(1)}" rx="${wr.toFixed(1)}"
          fill="none" stroke="rgba(255,246,226,0.22)" stroke-width="3.5" />
      </svg>
      ${headText ? `<div class="fip-top-headline fip-blue-stroke" style="opacity:${headP};transform:translateY(${(1 - headP) * 16}px)">${rich(headText)}</div>` : ''}
      ${bottomText ? `
        <div class="fip-bottom-pill-wrap" style="opacity:${headP}">
          <div class="fip-dark-gold-pill" data-qa-bg="#1A1812" style="font-size:68px;padding:16px 46px">${rich(bottomText)}</div>
        </div>
      ` : ''}
    </div>
  `;
}

function renderTiltAside(scene, t, ctx = {}) {
  const W = ctx.canvas?.width || 1080;
  const H = ctx.canvas?.height || 1920;
  const spec = ctx.layout?.tiltAsideWindow || { x: 170, y: 300, w: 740, h: 1020, radius: 32, angleDeg: -3.2 };
  const p = easeOutBack(prog(t, scene.from, 0.24));
  const deg = (spec.angleDeg ?? -3.2) * clamp(p, 0, 1.08);
  const hole = rotatedRoundedRectSubpath(spec.x, spec.y, spec.w, spec.h, spec.radius, deg);
  const topText = scene.topText || '';
  const bottomText = scene.bottomText || scene.title || scene.pill || '';
  const pillP = easeOutBack(prog(t, scene.from + 0.08, 0.24));

  return `
    <div class="fip-dark-stage" data-qa-bg="#0B0B0A">
      <svg class="fip-frame-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        ${studioBackdropDef('fipGradTilt')}
        <path fill="url(#fipGradTilt)" fill-rule="evenodd" d="M 0 0 H ${W} V ${H} H 0 Z ${hole}" />
        <path fill="none" stroke="rgba(255,246,226,0.24)" stroke-width="3.5" d="${hole}" />
      </svg>
      ${topText ? `<div class="fip-top-headline fip-blue-stroke" style="opacity:${clamp(p)}">${rich(topText)}</div>` : ''}
      ${bottomText ? `
        <div class="fip-tilt-pill-wrap" style="opacity:${clamp(pillP)};transform:rotate(1.2deg) scale(${0.86 + 0.14 * pillP})">
          <div class="fip-dark-gold-pill" data-qa-bg="#1A1812" style="font-size:80px;padding:18px 52px">${rich(bottomText)}</div>
        </div>
      ` : ''}
    </div>
  `;
}

function renderFrostedBeat(scene, t) {
  const pIn = easeOutCubic(prog(t, scene.from, 0.18));
  const pOut = clamp((scene.to - t) / 0.16, 0, 1);
  const alpha = Math.min(pIn, pOut);
  const numText = scene.num || scene.badge || '01.';
  const label = scene.title || scene.pill || '';

  return `
    <div class="fip-frosted-stage" data-qa-bg="#1A1816" style="opacity:${alpha}">
      <div class="fip-frosted-num fip-blue-stroke" style="transform:translateY(${(1 - pIn) * 14}px)">${esc(numText)}</div>
      ${label ? `<div class="fip-frosted-pill" data-qa-bg="#171614" style="transform:translateY(${(1 - pIn) * 18}px)">${rich(label)}</div>` : ''}
    </div>
  `;
}

function renderIrisSignoff(scene, t, ctx = {}) {
  const W = ctx.canvas?.width || 1080;
  const H = ctx.canvas?.height || 1920;
  const irisDur = Math.min(0.52, Math.max(0.28, (scene.to - scene.from) * 0.35));
  const closeP = easeInOutCubic(prog(t, scene.from, irisDur));
  const radius = Math.max(0, 1140 * (1 - closeP));
  const cardP = easeOutBack(prog(t, scene.from + irisDur * 0.62, 0.28));
  const cardAlpha = clamp(prog(t, scene.from + irisDur * 0.55, 0.20));
  const avatarUrl = scene.avatar || ctx.episode?.themeAssets?.avatarUrl || '';
  const handle = scene.handle !== undefined ? scene.handle : (ctx.episode?.handle || '');
  const cta = scene.cta !== undefined ? scene.cta : (ctx.episode?.cta || '');

  return `
    <div class="fip-dark-stage" data-qa-bg="#060606">
      <svg class="fip-frame-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        ${studioBackdropDef('fipGradIris')}
        <path fill="url(#fipGradIris)" fill-rule="evenodd" d="M 0 0 H ${W} V ${H} H 0 Z ${circleSubpath(540, 860, radius)}" />
      </svg>
      <div class="fip-signoff-card" style="opacity:${cardAlpha};transform:scale(${0.84 + 0.16 * cardP})">
        <div class="fip-signoff-avatar">
          ${avatarUrl ? `<img src="${esc(avatarUrl)}" alt="" />` : ''}
        </div>
        ${handle ? `<div class="fip-signoff-handle">${esc(handle)}</div>` : ''}
        ${cta ? `<div class="fip-signoff-cta" data-qa-bg="#F3C856">${esc(cta)}</div>` : ''}
      </div>
    </div>
  `;
}

export function computeSplitWipeRatio(rel) {
  const r = clamp(rel, 0, 1);
  if (r < 0.35) {
    return 0.22 + 0.56 * (0.5 - 0.5 * Math.cos(Math.PI * (r / 0.35)));
  }
  if (r < 0.65) {
    return 0.78 - 0.28 * (0.5 - 0.5 * Math.cos(Math.PI * ((r - 0.35) / 0.30)));
  }
  return 0.50;
}

function renderSplitWipe(scene, t, ctx = {}) {
  const dur = Math.max(0.4, scene.to - scene.from);
  const rel = clamp((t - scene.from) / dur, 0, 1);
  const wipeRatio = computeSplitWipeRatio(rel);
  const winW = ctx.layout?.framedWindow?.w || 912;
  const splitX = Math.round(winW * wipeRatio);
  const hasCards = Boolean(scene.beforeImage || scene.afterImage || scene.beforeText || scene.afterText);

  const beforeInner = scene.beforeImage
    ? `<img src="${esc(scene.beforeImage)}" alt="" />`
    : (scene.beforeText ? `<div style="font-size:48px;font-weight:700;text-align:center;line-height:1.35">${rich(scene.beforeText)}</div>` : '');
  const afterInner = scene.afterImage
    ? `<img src="${esc(scene.afterImage)}" alt="" />`
    : (scene.afterText ? `<div style="font-size:48px;font-weight:700;text-align:center;line-height:1.35;color:#1D439B">${rich(scene.afterText)}</div>` : '');

  return `
    <div class="fip-wipe-window">
      ${hasCards ? `
        <div class="fip-wipe-pane after" data-qa-bg="#FFFDF9">${afterInner}</div>
        <div class="fip-wipe-pane before" data-qa-bg="#EDEAE2" style="clip-path:inset(0 ${winW - splitX}px 0 0)">${beforeInner}</div>
      ` : ''}
      <div class="fip-wipe-line" style="left:${splitX}px"></div>
      <div class="fip-wipe-badge left" data-qa-bg="#1E1C19">${esc(scene.leftBadge || '前')}</div>
      <div class="fip-wipe-badge right" data-qa-bg="#2E62CE">${esc(scene.rightBadge || '后')}</div>
      ${scene.title ? `<div class="fip-wipe-title" data-qa-bg="#1A1812">${rich(scene.title)}</div>` : ''}
    </div>
  `;
}

function renderSplitStage(scene, t) {
  const pIn = easeOutCubic(prog(t, scene.from, 0.22));
  const pOut = clamp((scene.to - t) / 0.16, 0, 1);
  const alpha = Math.min(pIn, pOut);

  let bodyHtml = '';
  if (scene.image) {
    bodyHtml = `<div class="fip-split-media"><img src="${esc(scene.image)}" alt="" /></div>`;
  } else if (Array.isArray(scene.code) || typeof scene.code === 'string') {
    const lines = Array.isArray(scene.code) ? scene.code : String(scene.code).split('\n');
    bodyHtml = `<div class="fip-split-code" data-qa-bg="#1B1D23">${lines.map(l => `<div>${esc(l)}</div>`).join('')}</div>`;
  } else if (Array.isArray(scene.rows) && scene.rows.length) {
    const rowsHtml = scene.rows.map(r => {
      const item = typeof r === 'string' ? { text: r } : r;
      return `<div class="fip-split-row ${item.highlight ? 'hi' : ''}"><span>${rich(item.text || '')}</span></div>`;
    }).join('');
    bodyHtml = `<div class="fip-split-rows">${rowsHtml}</div>`;
  }

  return `
    <div class="fip-split-upper" data-qa="card" data-qa-bg="#FFFDF9" style="opacity:${alpha};transform:translateY(${(1 - pIn) * -18}px)">
      ${(scene.title || scene.badge) ? `
        <div class="fip-split-head">
          ${scene.title ? `<div class="fip-split-title">${rich(scene.title)}</div>` : '<span></span>'}
          ${scene.badge ? `<span class="fip-split-badge">${esc(scene.badge)}</span>` : ''}
        </div>
      ` : ''}
      ${bodyHtml}
      ${scene.caption ? `<div class="fip-split-caption">${rich(scene.caption)}</div>` : ''}
    </div>
  `;
}

// --- Clean Diagram Cards (Full-screen & Floating) ---

function miniIconSvg(kind, size = 76) {
  const stroke = '#2E62CE';
  const soft = '#EBF1FC';
  const icons = {
    doc: `<svg width="${size}" height="${size}" viewBox="0 0 84 84" fill="none"><rect x="18" y="12" width="48" height="60" rx="10" fill="#FFF" stroke="#D5CFC3" stroke-width="2.5"/><rect x="28" y="28" width="20" height="6" rx="3" fill="${stroke}"/><rect x="28" y="42" width="28" height="5" rx="2.5" fill="#BEB7AA"/><rect x="28" y="53" width="22" height="5" rx="2.5" fill="#D5CFC3"/></svg>`,
    table: `<svg width="${size}" height="${size}" viewBox="0 0 84 84" fill="none"><rect x="14" y="16" width="56" height="52" rx="10" fill="#FFF" stroke="#D5CFC3" stroke-width="2.5"/><rect x="14" y="16" width="56" height="16" rx="8" fill="${soft}"/><line x1="14" y1="48" x2="70" y2="48" stroke="#E4DEC9" stroke-width="2"/><line x1="38" y1="32" x2="38" y2="68" stroke="#E4DEC9" stroke-width="2"/></svg>`,
    slides: `<svg width="${size}" height="${size}" viewBox="0 0 84 84" fill="none"><rect x="12" y="18" width="60" height="44" rx="10" fill="#FFF" stroke="#D5CFC3" stroke-width="2.5"/><circle cx="34" cy="40" r="10" fill="${soft}" stroke="${stroke}" stroke-width="2.5"/><rect x="48" y="33" width="14" height="5" rx="2.5" fill="${stroke}"/><rect x="48" y="43" width="10" height="5" rx="2.5" fill="#C7C0B3"/></svg>`,
    window: `<svg width="${size}" height="${size}" viewBox="0 0 84 84" fill="none"><rect x="12" y="16" width="60" height="52" rx="10" fill="#FFF" stroke="#D5CFC3" stroke-width="2.5"/><circle cx="23" cy="26" r="3" fill="${stroke}"/><circle cx="32" cy="26" r="3" fill="#C7C0B3"/><rect x="22" y="40" width="28" height="6" rx="3" fill="${stroke}"/></svg>`,
    layers: `<svg width="${size}" height="${size}" viewBox="0 0 84 84" fill="none"><rect x="16" y="18" width="34" height="34" rx="8" fill="${soft}"/><rect x="34" y="32" width="34" height="34" rx="8" fill="#FFF" stroke="${stroke}" stroke-width="2.5"/></svg>`,
  };
  return icons[kind] || icons.doc;
}

function renderGridFlow(scene, t) {
  const titleP = easeOutCubic(prog(t, scene.from, 0.22));
  const bottomAt = scene.cues?.bottomAt ?? (scene.from + Math.min(1.2, (scene.to - scene.from) * 0.35));
  const bottomP = easeOutCubic(prog(t, bottomAt, 0.26));
  const topItems = scene.topItems || [];
  const steps = scene.steps || [];
  const highlightAt = Array.isArray(scene.cues?.highlightAt) ? scene.cues.highlightAt : [];
  let activeIdx = -1;
  for (let i = 0; i < highlightAt.length; i++) if (t >= highlightAt[i]) activeIdx = i;

  const cardsHtml = topItems.map((it, i) => {
    const p = easeOutBack(prog(t, scene.from + 0.1 + i * 0.1, 0.24));
    return `<div class="wg-mini-card" data-qa="card" data-qa-bg="#FFFDF9" style="opacity:${clamp(p)}">${miniIconSvg(it.icon, 74)}<div class="wg-mini-label">${rich(it.label || '')}</div></div>`;
  }).join('');

  const pillsHtml = steps.map((st, i) => `
    <div class="wg-step-pill ${activeIdx === i ? 'active' : ''}">${rich(st)}</div>
    ${i < steps.length - 1 ? '<div class="wg-pill-connector"></div>' : ''}
  `).join('');

  return `
    <div class="wg-scene" data-qa-bg="#F4F1EA">
      <div class="wg-grid-bg"></div>
      <div class="wg-grid-stage">
        ${scene.title ? `<div class="wg-grid-title" style="opacity:${titleP}">${rich(scene.title)}</div>` : ''}
        <div class="wg-flow-top">${cardsHtml}</div>
        <div class="wg-unified-card" data-qa="card" data-qa-bg="#FFFDF9" style="opacity:${bottomP}">
          ${scene.bottomTitle ? `<div class="wg-unified-title">${rich(scene.bottomTitle)}</div>` : ''}
          <div class="wg-pill-row">${pillsHtml}</div>
        </div>
      </div>
    </div>
  `;
}

function renderGridStack(scene, t) {
  const items = scene.items || [];
  const cardsHtml = items.map((it, i) => {
    const p = easeOutCubic(prog(t, scene.from + 0.18 + i * 0.28, 0.26));
    return `
      <div class="wg-stack-card" data-qa="card" data-qa-bg="#FFFDF9" style="opacity:${p}">
        <div>${miniIconSvg(it.icon || 'window', 58)}</div>
        <div>
          <div class="wg-stack-label">${rich(it.label || '')}</div>
          ${it.desc ? `<div class="wg-stack-desc">${rich(it.desc)}</div>` : ''}
        </div>
      </div>
    `;
  }).join('');
  return `
    <div class="wg-scene" data-qa-bg="#F4F1EA">
      <div class="wg-grid-bg"></div>
      <div class="wg-grid-stage">
        ${scene.title ? `<div class="wg-grid-title">${rich(scene.title)}</div>` : ''}
        <div class="wg-stack-list">${cardsHtml}</div>
      </div>
    </div>
  `;
}

function renderGridNote(scene, t) {
  const rows = scene.rows || [];
  const rowsHtml = rows.map((row, i) => {
    const item = typeof row === 'string' ? { text: row } : row;
    const p = easeOutCubic(prog(t, scene.from + 0.18 + i * 0.28, 0.24));
    return `
      <div class="wg-note-row ${item.highlight ? 'highlight' : ''}" style="opacity:${p}">
        <div class="wg-note-row-left"><span class="wg-note-bullet"></span><span>${rich(item.text || '')}</span></div>
      </div>
    `;
  }).join('');
  return `
    <div class="wg-scene" data-qa-bg="#F4F1EA">
      <div class="wg-grid-bg"></div>
      <div class="wg-grid-stage">
        <div class="wg-note-card" data-qa="card" data-qa-bg="#FFFDF9">
          ${scene.title ? `<div class="wg-note-head"><span class="wg-note-title">${rich(scene.title)}</span></div>` : ''}
          <div class="wg-note-rows">${rowsHtml}</div>
        </div>
      </div>
    </div>
  `;
}

function renderGridQuote(scene, t) {
  const lines = scene.lines || [];
  const itemsHtml = lines.map((line, i) => {
    const p = easeOutCubic(prog(t, scene.from + 0.14 + i * 0.25, 0.24));
    return `<div class="wg-quote-item" style="opacity:${p}"><span class="wg-dot"></span><span>${rich(line)}</span></div>`;
  }).join('');
  return `
    <div class="wg-scene" data-qa-bg="#F4F1EA">
      <div class="wg-grid-bg"></div>
      <div class="wg-grid-stage">
        ${scene.title ? `<div class="wg-grid-title">${rich(scene.title)}</div>` : ''}
        <div class="wg-quote-wrap"><div class="wg-quote-bubble" data-qa="card" data-qa-bg="#FFFDF9">${itemsHtml}</div></div>
      </div>
    </div>
  `;
}

function renderGridConcept(scene) {
  const tags = (scene.tags || []).map(tg => `<span class="wg-concept-tag">${rich(tg)}</span>`).join('');
  return `
    <div class="wg-scene" data-qa-bg="#F4F1EA">
      <div class="wg-grid-bg"></div>
      <div class="wg-grid-stage">
        ${scene.title ? `<div class="wg-grid-title">${rich(scene.title)}</div>` : ''}
        <div class="wg-concept-card" data-qa="card" data-qa-bg="#FFFDF9">
          ${scene.image ? `<img class="wg-concept-img" src="${esc(scene.image)}" alt="" />` : ''}
          ${tags ? `<div class="wg-concept-tags">${tags}</div>` : ''}
        </div>
      </div>
    </div>
  `;
}

function renderFloatVisual(scene, t) {
  const showFrom = scene.showFrom ?? scene.from;
  const showTo = scene.showTo ?? scene.to;
  if (t < showFrom || t > showTo) return '';
  const p = easeOutCubic(prog(t, showFrom, 0.22));
  const alpha = Math.min(p, clamp((showTo - t) / 0.16, 0, 1));
  return `
    <div class="wg-float-card no-kicker" data-qa="card" data-qa-bg="#FFFBF8" style="left:82px;right:82px;top:110px;opacity:${alpha};transform:translateY(${(1 - p) * 16}px)">
      ${scene.image ? `<div class="wg-float-shot-wrap"><img class="wg-float-shot" src="${esc(scene.image)}" alt="" /></div>` : ''}
      ${scene.caption ? `<div class="wg-float-caption">${rich(scene.caption)}</div>` : ''}
    </div>
  `;
}

const REGISTRY = {
  circleAvatar: renderCircleAvatar,
  cornerChars: renderCornerChars,
  cornerNote: renderCornerNote,
  framePullback: renderFramePullback,
  tiltAside: renderTiltAside,
  frostedBeat: renderFrostedBeat,
  irisSignoff: renderIrisSignoff,
  splitWipe: renderSplitWipe,
  splitStage: renderSplitStage,
  gridFlow: renderGridFlow,
  gridStack: renderGridStack,
  gridNote: renderGridNote,
  gridQuote: renderGridQuote,
  gridConcept: renderGridConcept,
  floatVisual: renderFloatVisual,
  conceptFloat: renderSplitStage,
};

export function listTemplates() {
  return Object.keys(REGISTRY);
}

export function renderSceneHtml(scene, t, ctx = {}) {
  const fn = REGISTRY[scene.template];
  if (!fn) return '';
  return fn(scene, t, ctx);
}

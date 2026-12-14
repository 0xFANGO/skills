// Framed IP Theme — Default 9:16 Talking-Head Frame + Hannotate Typography + 8 Palettes + 8 Editing Tricks

const PALETTE_DEFAULTS = {
  cardBg: '#FFFDF8',
  ink: '#18202C',
  inkMuted: '#4B5668',
  accent: '#EA541E',
  accentDark: '#C94112',
  highlight: '#F4B333',
  paperWarm: '#FCF8EE',
  shadow: '#132949',
  gridLine: 'rgba(247, 234, 208, 0.16)',
  gridMajor: 'rgba(247, 234, 208, 0.34)',
};

const PALETTES = {
  'mustard-cobalt':   { code: 'Y1', bg: '#F3C856', border: '#E1B542', titleColor: '#1E1B17', fillHex: '#2E62CE', restHex: '#FFF8E4', cardBg: '#FFFDF8', accent: '#2E62CE', accentDark: '#1F49A3', highlight: '#F3C856', seed: 41 },
  'ice-blue':         { code: 'Y2', bg: '#C2DCF0', border: '#ABC9E2', titleColor: '#172636', fillHex: '#E25B30', restHex: '#F4F9FD', cardBg: '#FAFDFE', accent: '#E25B30', accentDark: '#B9421D', highlight: '#F4B333', seed: 42 },
  'pistachio':        { code: 'Y3', bg: '#CDE5C5', border: '#B7D4AE', titleColor: '#192B20', fillHex: '#245E43', restHex: '#F5FBF3', cardBg: '#FBFDF9', accent: '#245E43', accentDark: '#1A4732', highlight: '#F4B333', seed: 43 },
  'apricot':          { code: 'Y4', bg: '#F5D1C1', border: '#E4BDA9', titleColor: '#261B17', fillHex: '#2B5AC6', restHex: '#FFF6F2', cardBg: '#FFFDFB', accent: '#2B5AC6', accentDark: '#1E439B', highlight: '#F4B333', seed: 44 },
  'periwinkle':       { code: 'Y5', bg: '#D7DBF2', border: '#C1C7E5', titleColor: '#1C2038', fillHex: '#3552B8', restHex: '#F6F7FD', cardBg: '#FCFCFF', accent: '#3552B8', accentDark: '#263E91', highlight: '#F4B333', seed: 45 },
  'butter-lemon':     { code: 'Y6', bg: '#F6E8AA', border: '#E4D490', titleColor: '#222118', fillHex: '#2C6B4E', restHex: '#FFFDF0', cardBg: '#FFFEF9', accent: '#2C6B4E', accentDark: '#1F513A', highlight: '#F6D15E', seed: 46 },
  'oat-milk':         { code: 'Y7', bg: '#F4F1EA', border: '#DFDBD1', titleColor: '#1B1D21', fillHex: '#2B63D9', restHex: '#DFDBD0', cardBg: '#FFFFFF', accent: '#2B63D9', accentDark: '#1E4BAE', highlight: '#F4B333', seed: 47 },
  'washed-denim':     { code: 'Y8', bg: '#5576A1', border: '#698AB5', titleColor: '#FFFDF8', fillHex: '#F6D15E', restHex: '#3E5B82', cardBg: '#F9FBFE', accent: '#E25B30', accentDark: '#BA421C', highlight: '#F6D15E', seed: 48 },
  'risograph-cobalt': {
    code: 'B1',
    bg: '#254C82',
    border: '#18202C',
    titleColor: '#FBF5E8',
    fillHex: '#F4B333',
    restHex: '#163560',
    cardBg: '#FBF5E8',
    ink: '#18202C',
    inkMuted: '#4B5668',
    accent: '#EA541E',
    accentDark: '#C94112',
    highlight: '#F4B333',
    paperWarm: '#FCF8EE',
    shadow: '#132949',
    gridLine: 'rgba(247, 234, 208, 0.16)',
    gridMajor: 'rgba(247, 234, 208, 0.34)',
    seed: 51,
  },
  'warm-butter': {
    code: 'F4',
    bg: '#F3DFAC',
    bgDeep: '#EED69C',
    border: '#1A2433',
    titleColor: '#1A2433',
    fillHex: '#2B5EA8',
    restHex: '#FFFDF8',
    cardBg: '#FFFDF8',
    ink: '#1A2433',
    inkMuted: '#4B5668',
    accent: '#E45222',
    accentDark: '#B6370D',
    highlight: '#F4B22E',
    paperWarm: '#FFFDF8',
    shadow: '#1A2433',
    gridLine: 'rgba(42, 60, 92, 0.11)',
    gridMajor: 'rgba(42, 60, 92, 0.20)',
    arrowColor: '#2B5EA8',
    seed: 54,
  },
};

const PALETTE_ALIASES = {
  'scheme-b': 'risograph-cobalt',
  'cobalt-riso': 'risograph-cobalt',
  'riso-cobalt': 'risograph-cobalt',
  'butter-grid': 'warm-butter',
  'warm-apricot': 'warm-butter',
};

const CODE_TO_KEY = {
  ...Object.fromEntries(Object.entries(PALETTES).map(([k, v]) => [v.code.toLowerCase(), k])),
  ...PALETTE_ALIASES,
};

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
  const base = PALETTES[mapped] || PALETTES['mustard-cobalt'];
  const fromTheme = theme?.palettes?.[mapped] || {};
  return { ...PALETTE_DEFAULTS, ...base, ...fromTheme };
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


function resolveSplitStageGeo(scene, ctx = {}) {
  const isHeavy = scene?.ratio === 'screen-heavy';
  const spec = isHeavy
    ? (ctx.layout?.splitStageScreenHeavy || {
        upper: { x: 36, y: 128, w: 1008, h: 664, radius: 28 },
        lower: { x: 84, y: 814, w: 912, h: 510, radius: 32 },
        headerH: 62,
      })
    : {
        upper: ctx.layout?.splitStage?.upper || { x: 84, y: 136, w: 912, h: 550, radius: 34 },
        lower: ctx.layout?.splitStage?.lower || { x: 84, y: 710, w: 912, h: 614, radius: 34 },
        headerH: 62,
      };
  const hasClip = Boolean(scene?.clip && typeof scene.clip === 'object' && scene.clip.src);
  const hasHeader = hasClip ? (scene.windowChrome !== false) : Boolean(scene?.title || scene?.badge);
  const headerH = hasHeader ? (spec.headerH || 62) : 0;
  const mediaRect = {
    x: spec.upper.x,
    y: spec.upper.y + headerH,
    w: spec.upper.w,
    h: spec.upper.h - headerH,
    radius: spec.upper.radius || 28,
  };
  return { ratio: isHeavy ? 'screen-heavy' : 'balanced', upper: spec.upper, lower: spec.lower, mediaRect, hasClip, hasHeader, headerH };
}

export function showsFrameChrome(scene, ctx = {}) {
  return ctx.orientation !== 'landscape' && ctx.orientation !== 'standard' && ctx.episode?.frameChrome !== false &&
    scene?.mode !== 'broll-full' && scene?.template !== 'chatMockup' && !FULL_DARK_TEMPLATES.has(scene?.template);
}

function renderTopWave(ctx, pal, t, dur, mascot) {
  const chapters = ctx.layout.topWave;
  const active = chapters.findLastIndex(c => c.at <= t);
  const p = clamp(t / dur);
  const point = u => [158 + 701 * u, 321 + Math.sin(34 * Math.PI * u) * 4];
  const line = Array.from({ length: 257 }, (_, i) => point(i / 256).join(',')).join(' ');
  const [x, y] = point(p);
  const labels = chapters.map((ch, i) =>
    `<span style="padding:2px 8px;border-radius:10px;${i === active ? 'font-weight:700;background:' + pal.fillHex + '24' : ''}">${esc(ch.label)}</span>`
  ).join('');
  return `<div class="fip-top-wave" style="color:${pal.titleColor}">${labels}</div>
    <svg class="fip-frame-svg" width="1080" height="1920" viewBox="0 0 1080 1920">
      <polyline points="${line}" fill="none" stroke="${pal.restHex}" stroke-width="5"/>
      <polyline points="${line}" fill="none" stroke="${pal.fillHex}" stroke-width="6"
        pathLength="1" stroke-dasharray="${p} 1"/>
    </svg>
    ${mascot ? `<img class="fip-wave-avatar" src="${esc(mascot)}" data-image-slot="sticker" alt=""
      style="left:${x - 34}px;top:${y - 34}px">` : ''}`;
}

export function renderFrameChromeHtml(scene, t, ctx = {}) {
  if (!showsFrameChrome(scene, ctx)) return '';

  const W = ctx.canvas?.width || 1080;
  const H = ctx.canvas?.height || 1920;
  const pal = resolvePalette(scene?.palette || ctx.episode?.palette, ctx.theme);
  const isSplitStage = scene?.template === 'splitStage';
  const splitGeo = isSplitStage ? resolveSplitStageGeo(scene, ctx) : null;
  const win = isSplitStage
    ? splitGeo.lower
    : (ctx.layout?.framedWindow || { x: 84, y: 136, w: 912, h: 1188, radius: 36 });
  const upperHole = (isSplitStage && splitGeo.hasClip) ? splitGeo.upper : null;

  const holePath = roundedRectSubpath(win.x, win.y, win.w, win.h, win.radius || 36)
    + (upperHole ? (' ' + roundedRectSubpath(upperHole.x, upperHole.y, upperHole.w, upperHole.h, upperHole.radius || 28)) : '');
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
            ${upperHole ? `<rect x="${upperHole.x}" y="${upperHole.y}" width="${upperHole.w}" height="${upperHole.h}" rx="${upperHole.radius || 28}" fill="#000" />` : ''}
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
      ${ctx.layout?.topWave ? renderTopWave(ctx, pal, t, dur, stickerUrl) : `
      <div class="fip-footer" data-qa-bg="${pal.bg}">
        <div class="fip-progress-wrap">
          ${stickerUrl ? `<img class="fip-ip-mini" src="${esc(stickerUrl)}" data-image-slot="sticker" alt="" style="left:${ipLeftPx}px;transform:translateX(-50%) translateY(${gentleBob}px)" />` : ''}
          <div class="fip-crayon-track">
            ${restUrl ? `<img class="fip-crayon-rest" src="${restUrl}" alt="" />` : ''}
            <div class="fip-crayon-fill-clip" style="width:${(progress * 100).toFixed(3)}%">
              ${fillUrl ? `<img class="fip-crayon-fill" src="${fillUrl}" style="width:${trackW}px" alt="" />` : ''}
            </div>
          </div>
        </div>
        ${rawCoverTitle ? `<div class="fip-cover-title" style="color:${pal.titleColor};font-size:${titleFontPx}px">${esc(rawCoverTitle)}</div>` : ''}
      </div>`}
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

function topHeadlineFontSize(text) {
  const plain = String(text || '').replace(/<[^>]+>/g, '');
  let w = 0;
  for (const ch of plain) w += ch.charCodeAt(0) < 128 ? 0.56 : 1.0;
  if (w <= 8.4) return 96;
  return Math.max(64, Math.round((96 * 8.4) / w));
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
      ${headText ? `<div class="fip-top-headline fip-blue-stroke" style="font-size:${topHeadlineFontSize(headText)}px;opacity:${headP};transform:translateY(${(1 - headP) * 16}px)">${rich(headText)}</div>` : ''}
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
      ${topText ? `<div class="fip-top-headline fip-blue-stroke" style="font-size:${topHeadlineFontSize(topText)}px;opacity:${clamp(p)}">${rich(topText)}</div>` : ''}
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
  const avatarUrl = scene.avatar ?? ctx.episode?.themeAssets?.avatarUrl;
  const handle = scene.handle !== undefined ? scene.handle : (ctx.episode?.handle || '');
  const cta = scene.cta !== undefined ? scene.cta : (ctx.episode?.cta || '');

  return `
    <div class="fip-dark-stage" data-qa-bg="#060606">
      <svg class="fip-frame-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        ${studioBackdropDef('fipGradIris')}
        <path fill="url(#fipGradIris)" fill-rule="evenodd" d="M 0 0 H ${W} V ${H} H 0 Z ${circleSubpath(540, 860, radius)}" />
      </svg>
      <div class="fip-signoff-card" style="opacity:${cardAlpha};transform:scale(${0.84 + 0.16 * cardP})">
        ${avatarUrl ? `<div class="fip-signoff-avatar"><img src="${esc(avatarUrl)}" data-image-slot="avatar" alt="" /></div>` : ''}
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
    ? `<img src="${esc(scene.beforeImage)}" data-image-slot="beforeImage" alt="" />`
    : (scene.beforeText ? `<div style="font-size:48px;font-weight:700;text-align:center;line-height:1.35">${rich(scene.beforeText)}</div>` : '');
  const afterInner = scene.afterImage
    ? `<img src="${esc(scene.afterImage)}" data-image-slot="afterImage" alt="" />`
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

function renderClipAnnotations(annotations, t, scene) {
  if (!Array.isArray(annotations) || !annotations.length) return '';
  return annotations.map(ann => {
    if (!ann || typeof ann !== 'object') return '';
    const aFrom = typeof ann.from === 'number' ? ann.from : scene.from;
    const aTo = typeof ann.to === 'number' ? ann.to : scene.to;
    if (t < aFrom - 0.01 || t > aTo + 0.01) return '';
    const pIn = easeOutCubic(prog(t, aFrom, 0.22));
    const pOut = clamp((aTo - t) / 0.18, 0, 1);
    const op = Math.min(pIn, pOut);
    if (op <= 0.005) return '';
    const tone = ann.tone ? `tone-${esc(ann.tone)}` : 'tone-cobalt';
    const pct = (v) => (Number(v) <= 1 ? `${(Number(v) * 100).toFixed(2)}%` : `${Math.round(Number(v))}px`);

    if (ann.type === 'scanRow') {
      const top = pct(ann.y ?? 0.3);
      const height = pct(ann.h ?? 0.1);
      const dx = ((1 - pIn) * -20).toFixed(1);
      return `
        <div class="fip-clip-scan ${tone}" style="top:${top};height:${height};opacity:${op.toFixed(3)};transform:translateX(${dx}px)">
          ${ann.label ? `<span class="fip-clip-scan-tag" data-qa="card" data-qa-bg="#2B5EA8">${esc(ann.label)}</span>` : ''}
        </div>
      `;
    }
    if (ann.type === 'spotlight') {
      const left = pct(ann.x ?? 0.1);
      const top = pct(ann.y ?? 0.2);
      const width = pct(ann.w ?? 0.5);
      const height = pct(ann.h ?? 0.2);
      const posBelow = (Number(ann.y ?? 0.2) < 0.16) || ann.labelPos === 'below';
      const sc = (0.94 + 0.06 * pIn).toFixed(3);
      return `
        <div class="fip-clip-spot ${tone}" style="left:${left};top:${top};width:${width};height:${height};opacity:${op.toFixed(3)};transform:scale(${sc})">
          ${ann.label ? `<span class="fip-clip-spot-tag${posBelow ? ' pos-below' : ''}" data-qa="card" data-qa-bg="#B6370D">${esc(ann.label)}</span>` : ''}
        </div>
      `;
    }
    if (ann.type === 'callout') {
      const left = pct(ann.x ?? 0.5);
      const top = pct(ann.y ?? 0.5);
      const sp = easeOutBack(prog(t, aFrom, 0.28));
      const sc = (0.76 + 0.24 * sp).toFixed(3);
      const align = ann.align === 'left' ? '0%' : (ann.align === 'right' ? '-100%' : '-50%');
      return `
        <div class="fip-clip-callout ${tone}" data-qa="card" data-qa-bg="#FFFDF8" style="left:${left};top:${top};opacity:${op.toFixed(3)};transform:translate(${align}, -50%) scale(${sc})">
          ${esc(ann.label || ann.text || '')}
        </div>
      `;
    }
    return '';
  }).join('');
}

function renderSplitStage(scene, t, ctx = {}) {
  const geo = resolveSplitStageGeo(scene, ctx);
  const { upper, hasClip, hasHeader } = geo;
  const posStyle = `left:${upper.x}px;top:${upper.y}px;width:${upper.w}px;height:${upper.h}px;border-radius:${upper.radius || 34}px`;

  const isAnnotatedStill = !hasClip && (scene.image || (scene.hiddenImages?.includes('image') && scene.clipAnnotations?.length))
    && (scene.ratio === 'screen-heavy' || scene.windowChrome === true || (Array.isArray(scene.clipAnnotations) && scene.clipAnnotations.length > 0));

  if (hasClip || isAnnotatedStill) {
    const annHtml = renderClipAnnotations(scene.clipAnnotations, t, scene);
    const pIn = isAnnotatedStill ? easeOutCubic(prog(t, scene.from, 0.22)) : 1;
    const pOut = isAnnotatedStill ? clamp((scene.to - t) / 0.16, 0, 1) : 1;
    const alpha = Math.min(pIn, pOut);
    const animStyle = isAnnotatedStill
      ? `;opacity:${alpha.toFixed(3)};transform:translateY(${((1 - pIn) * -12).toFixed(1)}px)`
      : '';
    const showBar = isAnnotatedStill ? (scene.windowChrome !== false) : hasHeader;
    const stageMedia = isAnnotatedStill && scene.image
      ? `<img class="fip-split-still-img" src="${esc(scene.image)}" data-image-slot="image" alt="" />`
      : '';
    return `
      <div class="fip-split-upper ${hasClip ? 'is-clip' : 'is-still-stage'}" style="${posStyle}${animStyle}">
        ${showBar ? `
          <div class="fip-split-clip-bar" data-qa="card" data-qa-bg="#FFFDF8">
            <div class="fip-split-clip-left">
              <span class="fip-split-dots"><i></i><i></i><i></i></span>
              ${scene.title ? `<div class="fip-split-title">${rich(scene.title)}</div>` : ''}
            </div>
            ${scene.badge ? `<span class="fip-split-badge">${esc(scene.badge)}</span>` : ''}
          </div>
        ` : ''}
        <div class="fip-split-clip-stage">${stageMedia}${annHtml}</div>
      </div>
    `;
  }

  const pIn = easeOutCubic(prog(t, scene.from, 0.22));
  const pOut = clamp((scene.to - t) / 0.16, 0, 1);
  const alpha = Math.min(pIn, pOut);

  let bodyHtml = '';
  if (scene.image) {
    bodyHtml = `<div class="fip-split-media"><img src="${esc(scene.image)}" data-image-slot="image" alt="" /></div>`;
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
    <div class="fip-split-upper" data-qa="card" data-qa-bg="#FFFDF9" style="${posStyle};opacity:${alpha};transform:translateY(${(1 - pIn) * -18}px)">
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
    const itemAt = typeof it.at === 'number' ? it.at : (scene.from + 0.18 + i * 0.28);
    const p = easeOutCubic(prog(t, itemAt, 0.28));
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
          ${scene.image ? `<img class="wg-concept-img" src="${esc(scene.image)}" data-image-slot="image" alt="" />` : ''}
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
  let image = scene.image;
  let slot = 'image';
  if (Array.isArray(scene.images) && scene.images.length) {
    const switches = scene.cues?.switchAt;
    const index = switches?.length
      ? switches.filter(at => t >= at).length
      : Math.floor((t - showFrom) * scene.images.length / Math.max(0.001, showTo - showFrom));
    const active = Math.min(index, scene.images.length - 1);
    image = scene.images[active];
    slot = 'images.' + active;
  }
  if (!image && !scene.caption && scene.hiddenImages?.length) return '';
  const p = easeOutCubic(prog(t, showFrom, 0.22));
  const alpha = Math.min(p, clamp((showTo - t) / 0.16, 0, 1));
  return `
    <div class="wg-float-card no-kicker" data-qa="card" data-qa-bg="#FFFBF8" style="left:82px;right:82px;top:110px;opacity:${alpha};transform:translateY(${(1 - p) * 16}px)">
      ${image ? `<div class="wg-float-shot-wrap"><img class="wg-float-shot" src="${esc(image)}" data-image-slot="${slot}" alt="" /></div>` : ''}
      ${scene.caption ? `<div class="wg-float-caption">${rich(scene.caption)}</div>` : ''}
    </div>
  `;
}


// --- P0 Director Components: chatMockup & depthKeywords ---

function renderHighlightedText(text, highlights, t, baseFrom, defaultColor = '#EA541E') {
  const src = String(text || '');
  if (!Array.isArray(highlights) || !highlights.length) return rich(src);
  // Strip *accent* markers around phrases that will already be highlighted so no orphan '*' leaks
  let raw = src;
  for (const item of highlights) {
    const needle = String((typeof item === 'string' ? item : item?.text) || '');
    if (needle) {
      raw = raw.split(`*${needle}*`).join(needle);
    }
  }

  const ranges = [];
  highlights.forEach((item, idx) => {
    const spec = typeof item === 'string' ? { text: item } : item;
    const needle = String(spec?.text || '');
    if (!needle) return;
    let searchFrom = 0;
    let found = -1;
    while (searchFrom < raw.length) {
      const pos = raw.indexOf(needle, searchFrom);
      if (pos === -1) break;
      const end = pos + needle.length;
      const overlaps = ranges.some(r => pos < r.end && end > r.start);
      if (!overlaps) {
        found = pos;
        break;
      }
      searchFrom = pos + 1;
    }
    if (found !== -1) {
      ranges.push({
        start: found,
        end: found + needle.length,
        at: typeof spec.at === 'number' ? spec.at : (baseFrom + 0.35 + idx * 0.45),
        color: spec.color || defaultColor,
      });
    }
  });

  if (!ranges.length) return rich(raw);
  ranges.sort((a, b) => a.start - b.start);

  let out = '';
  let cursor = 0;
  for (const r of ranges) {
    if (r.start > cursor) out += rich(raw.slice(cursor, r.start));
    const p = easeOutCubic(prog(t, r.at, 0.32));
    const seg = raw.slice(r.start, r.end);
    out += `<span class="fip-cm-hl" style="--hl-p:${p.toFixed(3)};--hl-color:${esc(r.color)}">${rich(seg)}</span>`;
    cursor = r.end;
  }
  if (cursor < raw.length) out += rich(raw.slice(cursor));
  return out;
}

function renderChatMockup(scene, t, ctx = {}) {
  const pal = resolvePalette(scene?.palette || ctx.episode?.palette, ctx.theme);
  const orient = ctx.orientation || 'portrait';
  const isHoriz = orient === 'landscape' || orient === 'standard';
  const isStandard = orient === 'standard';
  const variant = String(scene.variant || 'prompt').toLowerCase();
  const backdrop = scene.backdrop || (variant === 'workbench' ? 'blueprint' : 'paper');
  const isBlueprint = backdrop === 'blueprint';
  const hexLuminance = (hex) => {
    const clean = String(hex || '').replace('#', '');
    if (clean.length !== 6) return 1;
    const ch = [0, 2, 4].map(i => {
      const c = parseInt(clean.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const palBgIsDark = hexLuminance(pal.bg) < 0.14;
  const blueprintBg = palBgIsDark ? pal.bg : '#254C82';
  const blueprintGridLine = palBgIsDark ? pal.gridLine : 'rgba(251, 245, 232, 0.10)';
  const blueprintGridMajor = palBgIsDark ? pal.gridMajor : 'rgba(251, 245, 232, 0.18)';

  const stageBg = isBlueprint ? blueprintBg : (pal.paperWarm || '#FCF8EE');
  const cardBg = pal.cardBg || '#FBF5E8';
  const ink = pal.ink || '#18202C';
  const inkMuted = pal.inkMuted || '#4B5668';
  const accent = pal.accent || '#EA541E';
  const highlight = pal.highlight || '#F4B333';
  const shadow = pal.shadow || '#132949';
  const stageClass = `fip-cm-scene fip-cm-${variant} ${isBlueprint ? 'is-blueprint' : 'is-paper'} ${isHoriz ? 'is-horiz' : 'is-portrait'} ${isStandard ? 'is-standard' : ''}`;
  const cssVars = [
    `--cm-bg:${stageBg}`,
    `--cm-card:${cardBg}`,
    `--cm-ink:${ink}`,
    `--cm-ink-muted:${inkMuted}`,
    `--cm-accent:${accent}`,
    `--cm-highlight:${highlight}`,
    `--cm-shadow:${shadow}`,
    `--cm-grid-line:${isBlueprint ? blueprintGridLine : 'rgba(24, 32, 44, 0.06)'}`,
    `--cm-grid-major:${isBlueprint ? blueprintGridMajor : 'rgba(24, 32, 44, 0.11)'}`,
  ].join(';');

  const topP = easeOutCubic(prog(t, scene.from, 0.24));
  const dur = Math.max(0.5, (scene.to ?? (scene.from + 4)) - scene.from);

  if (variant === 'artifact') {
    const promptP = easeOutCubic(prog(t, scene.from + 0.06, 0.28));
    const cardP = easeOutCubic(prog(t, scene.from + 0.24, 0.32));
    const art = scene.artifact || {};
    const sections = Array.isArray(art.sections) ? art.sections : [];
    const codeLines = Array.isArray(art.code) ? art.code : [];
    let activeSecIdx = -1;
    for (let i = 0; i < sections.length; i++) {
      if (typeof sections[i]?.focusAt === 'number' && t >= sections[i].focusAt) activeSecIdx = i;
    }

    const sectionsHtml = sections.map((sec, i) => {
      const sp = easeOutCubic(prog(t, scene.from + 0.34 + i * 0.16, 0.24));
      const isActive = activeSecIdx === i;
      const bodyText = sec.body || sec.text || '';
      return `
        <div class="fip-cm-art-sec ${isActive ? 'active' : ''}" data-qa-bg="${isActive ? '#FFF3CF' : cardBg}" style="opacity:${(0.25 + 0.75 * sp).toFixed(3)}">
          ${sec.heading ? `<div class="fip-cm-art-sec-h">${rich(sec.heading)}</div>` : ''}
          ${bodyText ? `<div class="fip-cm-art-sec-b">${rich(bodyText)}</div>` : ''}
        </div>
      `;
    }).join('');

    const codeHtml = codeLines.length ? `
      <div class="fip-cm-art-code" data-qa-bg="${ink}">
        ${codeLines.map((ln, idx) => `<div class="fip-cm-code-ln"><span class="fip-cm-code-num">${String(idx + 1).padStart(2, '0')}</span><span>${esc(ln)}</span></div>`).join('')}
      </div>
    ` : '';

    return `
      <div class="${stageClass}" data-qa-bg="${stageBg}" style="${cssVars}">
        <div class="fip-cm-grid"></div>
        <div class="fip-cm-stage fip-cm-stage-artifact">
          <div class="fip-cm-topbar" style="opacity:${topP.toFixed(3)}">
            <span class="fip-cm-chip-dark" data-qa-bg="${ink}">${esc(scene.appLabel || 'AI ARTIFACT')}</span>
            <span class="fip-cm-date" data-qa-bg="${stageBg}">${esc(scene.dateLabel || 'Today')}</span>
            ${scene.stepBadge ? `<span class="fip-cm-step-pill" data-qa-bg="${ink}">${esc(scene.stepBadge)}</span>` : ''}
          </div>
          ${scene.prompt ? `
            <div class="fip-cm-prompt-mini" data-qa="card" data-qa-bg="${ink}" style="opacity:${promptP.toFixed(3)};transform:translateY(${((1 - promptP) * 14).toFixed(1)}px)">
              <span class="fip-cm-role-tag" data-qa-bg="${highlight}">${esc(scene.sender || 'PROMPT')}</span>
              <div class="fip-cm-prompt-mini-text">${renderHighlightedText(scene.prompt, scene.highlights, t, scene.from, accent)}</div>
            </div>
          ` : ''}
          <div class="fip-cm-art-card" data-qa="card" data-qa-bg="${cardBg}" style="opacity:${cardP.toFixed(3)};transform:translateY(${((1 - cardP) * 18).toFixed(1)}px)">
            <div class="fip-cm-art-head" data-qa-bg="${ink}">
              <div class="fip-cm-art-head-left">
                <span class="fip-cm-doc-dot"></span>
                <span class="fip-cm-art-title">${rich(art.title || scene.title || 'Generated Spec')}</span>
              </div>
              ${art.badge ? `<span class="fip-cm-art-badge" data-qa-bg="${highlight}">${esc(art.badge)}</span>` : ''}
            </div>
            <div class="fip-cm-art-body">
              ${sectionsHtml}
              ${codeHtml}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  if (variant === 'workbench') {
    const messages = Array.isArray(scene.messages) && scene.messages.length
      ? scene.messages
      : [
          ...(scene.prompt ? [{ role: 'user', text: scene.prompt, at: scene.from + 0.1, highlights: scene.highlights }] : []),
          ...(scene.reply ? [{ role: 'assistant', text: scene.reply, at: scene.replyAt ?? (scene.from + Math.min(1.0, dur * 0.35)) }] : []),
        ];
    const timedMessages = messages.map((msg, i) => ({
      ...msg,
      _at: typeof msg.at === 'number' ? msg.at : (scene.from + 0.12 + i * 0.4),
    }));
    const appearedMessages = timedMessages.filter(msg => t >= msg._at);
    const activeMessages = appearedMessages.length
      ? appearedMessages
      : (timedMessages.length ? [timedMessages[0]] : []);
    const visibleMessages = isHoriz ? activeMessages : activeMessages.slice(-2);

    const msgsHtml = visibleMessages.map((msg) => {
      const mAt = msg._at;
      const mp = easeOutCubic(prog(t, mAt, 0.26));
      const isUser = msg.role !== 'assistant';
      const bubbleBg = isUser ? ink : '#FFFDF8';
      return `
        <div class="fip-cm-wb-msg ${isUser ? 'is-user' : 'is-ai'}" data-qa-bg="${bubbleBg}" style="opacity:${clamp(mp).toFixed(3)};transform:translateY(${((1 - mp) * 10).toFixed(1)}px)">
          <div class="fip-cm-wb-msg-text">${renderHighlightedText(msg.text || '', msg.highlights, t, mAt, isUser ? highlight : accent)}</div>
        </div>
      `;
    }).join('');

    const pv = scene.preview || {};
    const switchAt = typeof pv.switchAt === 'number' ? pv.switchAt : (scene.from + dur * 0.52);
    const hasAfter = Boolean(pv.afterImage);
    const switchP = hasAfter ? easeInOutCubic(prog(t, switchAt, 0.36)) : 0;
    const activeBadge = hasAfter && t >= switchAt ? (pv.afterBadge || 'UPDATED') : (pv.badge || 'LIVE PREVIEW');
    const blocks = Array.isArray(pv.blocks) ? pv.blocks : [];
    const callouts = Array.isArray(pv.callouts) ? pv.callouts : [];

    const calloutsHtml = callouts.map((co, i) => {
      const cp = easeOutBack(prog(t, typeof co.at === 'number' ? co.at : (scene.from + 0.55 + i * 0.35), 0.28));
      const cx = clamp(Number(co.x ?? 0.5), 0.14, 0.86) * 100;
      const cy = clamp(Number(co.y ?? 0.5), 0.14, 0.86) * 100;
      return `
        <div class="fip-cm-callout" data-qa-bg="${ink}" style="left:${cx.toFixed(1)}%;top:${cy.toFixed(1)}%;opacity:${clamp(cp).toFixed(3)};transform:translate(-50%,-50%) scale(${(0.84 + 0.16 * clamp(cp)).toFixed(3)})">
          <span class="fip-cm-callout-dot"></span>
          <span>${esc(co.label || '')}</span>
        </div>
      `;
    }).join('');

    const previewBodyHtml = pv.image || hasAfter || (callouts.length && scene.hiddenImages?.includes('preview.image')) ? `
      <div class="fip-cm-wb-media">
        ${pv.image ? `<img class="fip-cm-wb-img" src="${esc(pv.image)}" data-image-slot="preview.image" alt="" />` : ''}
        ${hasAfter ? `<img class="fip-cm-wb-img is-after" src="${esc(pv.afterImage)}" data-image-slot="preview.afterImage" alt="" style="opacity:${switchP.toFixed(3)}" />` : ''}
        ${calloutsHtml}
      </div>
    ` : `
      <div class="fip-cm-wb-blocks" data-qa-bg="${pal.paperWarm || '#FCF8EE'}">
        ${blocks.map((blk, i) => {
          const bp = easeOutCubic(prog(t, scene.from + 0.32 + i * 0.16, 0.26));
          return `
            <div class="fip-cm-wb-block ${blk.accent ? 'is-accent' : ''}" data-qa-bg="${blk.accent ? '#FFF3CF' : cardBg}" style="opacity:${(0.2 + 0.8 * bp).toFixed(3)}">
              <div class="fip-cm-wb-block-top">
                <span class="fip-cm-wb-block-title">${rich(blk.title || '')}</span>
                ${blk.tag ? `<span class="fip-cm-wb-block-tag" data-qa-bg="${ink}">${esc(blk.tag)}</span>` : ''}
              </div>
              ${blk.body ? `<div class="fip-cm-wb-block-body">${rich(blk.body)}</div>` : ''}
            </div>
          `;
        }).join('')}
        ${calloutsHtml}
      </div>
    `;

    const paneP = easeOutCubic(prog(t, scene.from + 0.1, 0.3));
    return `
      <div class="${stageClass}" data-qa-bg="${stageBg}" style="${cssVars}">
        <div class="fip-cm-grid"></div>
        <div class="fip-cm-stage fip-cm-stage-workbench" style="opacity:${paneP.toFixed(3)}">
          <div class="fip-cm-wb-chat" data-qa="card" data-qa-bg="${cardBg}">
            <div class="fip-cm-wb-head" data-qa-bg="${ink}">
              <span class="fip-cm-wb-head-title">${esc(scene.chatTitle || 'AI 对话')}</span>
              <span class="fip-cm-wb-head-pill" data-qa-bg="${highlight}">${esc(scene.modelLabel || 'AGENT')}</span>
            </div>
            <div class="fip-cm-wb-stream">${msgsHtml}</div>
          </div>
          <div class="fip-cm-wb-preview" data-qa="card" data-qa-bg="${cardBg}">
            <div class="fip-cm-wb-chrome" data-qa-bg="${ink}">
              <div class="fip-cm-wb-dots" aria-hidden="true"><span></span><span></span><span></span></div>
              <span class="fip-cm-wb-url">${esc(pv.url || pv.title || 'localhost:3000')}</span>
              <span class="fip-cm-wb-badge" data-qa-bg="${highlight}">${esc(activeBadge)}</span>
            </div>
            ${previewBodyHtml}
          </div>
        </div>
      </div>
    `;
  }

  // Default variant: 'prompt'
  const promptStr = String(scene.prompt || scene.title || '');
  const promptLen = Array.from(promptStr).length;
  const promptFs = isHoriz
    ? (promptLen > 54 ? 36 : promptLen > 34 ? 42 : 48)
    : (promptLen > 48 ? 36 : promptLen > 28 ? 42 : 46);
  const bubbleP = easeOutCubic(prog(t, scene.from + 0.08, 0.28));
  const usePaperBubble = scene.bubbleStyle === 'paper';
  const bubbleBg = usePaperBubble ? cardBg : ink;
  const replyAt = typeof scene.replyAt === 'number' ? scene.replyAt : (scene.from + Math.min(1.3, dur * 0.45));
  const replyP = (scene.reply || scene.replyStatus) ? easeOutCubic(prog(t, replyAt, 0.28)) : 0;

  return `
    <div class="${stageClass}" data-qa-bg="${stageBg}" style="${cssVars}">
      <div class="fip-cm-grid"></div>
      <div class="fip-cm-stage fip-cm-stage-prompt">
        <div class="fip-cm-topbar" style="opacity:${topP.toFixed(3)}">
          <span class="fip-cm-chip-dark" data-qa-bg="${ink}">${esc(scene.appLabel || 'AI PROMPT')}</span>
          <span class="fip-cm-date" data-qa-bg="${stageBg}">${esc(scene.dateLabel || 'Today')}</span>
          ${scene.stepBadge ? `<span class="fip-cm-step-pill" data-qa-bg="${ink}">${esc(scene.stepBadge)}</span>` : ''}
        </div>
        <div class="fip-cm-bubble ${usePaperBubble ? 'is-paper-bubble' : 'is-ink-bubble'}" data-qa="card" data-qa-bg="${bubbleBg}" style="opacity:${bubbleP.toFixed(3)};transform:translateY(${((1 - bubbleP) * 18).toFixed(1)}px)">
          <div class="fip-cm-bubble-meta">
            <span class="fip-cm-sender" data-qa-bg="${highlight}">${esc(scene.sender || 'PROMPT')}</span>
            ${scene.kicker ? `<span class="fip-cm-bubble-kicker">${esc(scene.kicker)}</span>` : ''}
          </div>
          <div class="fip-cm-prompt-text" style="font-size:${promptFs}px">${renderHighlightedText(promptStr, scene.highlights, t, scene.from, usePaperBubble ? accent : highlight)}</div>
        </div>
        ${(scene.reply || scene.replyStatus) ? `
          <div class="fip-cm-reply" data-qa="card" data-qa-bg="${cardBg}" style="opacity:${replyP.toFixed(3)};transform:translateY(${((1 - replyP) * 14).toFixed(1)}px)">
            <div class="fip-cm-reply-head">
              <span class="fip-cm-reply-dot"></span>
              <span class="fip-cm-reply-status">${esc(scene.replyStatus || 'AI 回复')}</span>
            </div>
            ${scene.reply ? `<div class="fip-cm-reply-body">${rich(scene.reply)}</div>` : ''}
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

function renderDepthKeywords(scene, t, ctx = {}) {
  const pal = resolvePalette(scene?.palette || ctx.episode?.palette, ctx.theme);
  const orient = ctx.orientation || 'portrait';
  const isHoriz = orient === 'landscape' || orient === 'standard';
  const isStandard = orient === 'standard';
  const useFramedWindow = !isHoriz && ctx.episode?.frameChrome !== false;
  const win = useFramedWindow
    ? (ctx.layout?.framedWindow || { x: 84, y: 136, w: 912, h: 1188, radius: 36 })
    : { x: 0, y: 0, w: ctx.canvas?.width || (isStandard ? 1440 : isHoriz ? 1920 : 1080), h: ctx.canvas?.height || (isHoriz ? 1080 : 1920), radius: 0 };

  const keywords = Array.isArray(scene.keywords) ? scene.keywords : [];
  const mode = scene.layout || 'flank';
  const dim = clamp(Number(scene.backdropDim ?? 0.22), 0, 0.7);
  const litColor = scene.litColor || pal.highlight || '#F4B333';
  const idleColor = scene.idleColor || pal.cardBg || '#FBF5E8';
  const ink = pal.ink || '#18202C';
  const accent = pal.accent || '#EA541E';

  const kwHtml = keywords.map((raw, i) => {
    const kw = typeof raw === 'string' ? { text: raw } : (raw || {});
    const text = String(kw.text || '').trim();
    if (!text) return '';
    const enterAt = typeof kw.at === 'number' ? kw.at : (scene.from + 0.14 + i * 0.28);
    const enterP = easeOutBack(prog(t, enterAt, 0.30));
    const hasLitSchedule = typeof kw.litAt === 'number';
    const isLit = hasLitSchedule
      ? (t >= kw.litAt && (kw.litUntil === undefined || t < kw.litUntil))
      : (kw.lit === true);
    const litP = hasLitSchedule ? easeOutCubic(prog(t, kw.litAt, 0.20)) : (isLit ? 1 : 0);

    const charLen = Array.from(text).length;
    const defaultFs = isHoriz
      ? (isStandard
        ? (charLen <= 2 ? 156 : charLen <= 4 ? 124 : 96)
        : (charLen <= 2 ? 176 : charLen <= 4 ? 138 : 104))
      : (charLen <= 2 ? 128 : charLen <= 4 ? 104 : 82);
    const fs = Number(kw.size || defaultFs);

    let posStyle = '';
    if (mode === 'free' || (typeof kw.x === 'number' && typeof kw.y === 'number')) {
      const px = clamp(Number(kw.x ?? 0.5), 0.08, 0.92) * 100;
      const py = clamp(Number(kw.y ?? 0.35), 0.10, 0.85) * 100;
      const align = kw.align || 'center';
      const tx = align === 'left' ? '0%' : align === 'right' ? '-100%' : '-50%';
      posStyle = `left:${px.toFixed(1)}%;top:${py.toFixed(1)}%;transform:translate(${tx},-50%) scale(${(0.92 + 0.08 * clamp(enterP) + (isLit ? 0.04 * litP : 0)).toFixed(3)})`;
    } else if (mode === 'stack') {
      const baseTop = isHoriz ? 16 : 12;
      const stepY = isHoriz ? 22 : 16;
      const py = clamp(typeof kw.y === 'number' ? kw.y * 100 : (baseTop + i * stepY), 10, 74);
      posStyle = `left:50%;top:${py.toFixed(1)}%;transform:translate(-50%,-50%) scale(${(0.92 + 0.08 * clamp(enterP) + (isLit ? 0.04 * litP : 0)).toFixed(3)})`;
    } else {
      // 'flank': alternating left/right around speaker head & shoulders
      const side = kw.side || (i === 2 && keywords.length === 3 ? 'center' : (i % 2 === 0 ? 'left' : 'right'));
      const row = Math.floor(i / 2);
      const defaultY = side === 'center'
        ? (isHoriz ? 18 : 16)
        : (isHoriz ? (30 + row * 28) : (26 + row * 24));
      const py = clamp(typeof kw.y === 'number' ? kw.y * 100 : defaultY, 12, 76);
      const scaleVal = (0.92 + 0.08 * clamp(enterP) + (isLit ? 0.04 * litP : 0)).toFixed(3);
      if (side === 'left') {
        const inset = isHoriz ? (isStandard ? '4.5%' : '5.5%') : '4.5%';
        posStyle = `left:${inset};top:${py.toFixed(1)}%;transform:translateY(-50%) scale(${scaleVal});transform-origin:left center`;
      } else if (side === 'right') {
        const inset = isHoriz ? (isStandard ? '4.5%' : '5.5%') : '4.5%';
        posStyle = `right:${inset};top:${py.toFixed(1)}%;transform:translateY(-50%) scale(${scaleVal});transform-origin:right center;text-align:right`;
      } else {
        posStyle = `left:50%;top:${py.toFixed(1)}%;transform:translate(-50%,-50%) scale(${scaleVal});text-align:center`;
      }
    }

    const alpha = clamp(enterP) * (isLit ? 1 : 0.88);
    return `
      <div class="fip-dk-word ${isLit ? 'is-lit' : ''}" style="${posStyle};opacity:${alpha.toFixed(3)};--dk-fs:${fs}px;--dk-lit:${esc(litColor)};--dk-idle:${esc(idleColor)}">
        <div class="fip-dk-text">${esc(text)}</div>
        ${kw.sub ? `<div class="fip-dk-sub">${esc(kw.sub)}</div>` : ''}
      </div>
    `;
  }).join('');

  const kickerP = scene.kicker ? easeOutCubic(prog(t, scene.from + 0.06, 0.24)) : 0;
  const stageBoxStyle = `left:${win.x}px;top:${win.y}px;width:${win.w}px;height:${win.h}px;border-radius:${win.radius}px`;

  return `
    <div class="fip-dk-stage ${isHoriz ? 'is-horiz' : 'is-portrait'}" data-qa-bg="#16253D" style="${stageBoxStyle};--dk-dim:${dim.toFixed(3)};--dk-ink:${ink};--dk-accent:${accent};--dk-lit:${litColor}">
      ${dim > 0.005 ? '<div class="fip-dk-vignette"></div>' : ''}
      ${scene.kicker ? `
        <div class="fip-dk-kicker" data-qa-bg="${ink}" style="opacity:${kickerP.toFixed(3)}">
          <span class="fip-dk-kicker-dot"></span>
          <span>${esc(scene.kicker)}</span>
        </div>
      ` : ''}
      <div class="fip-dk-field">${kwHtml}</div>
    </div>
  `;
}


// --- Landscape Screencast Focus: chapter bar + spotlight + redactions + right-column side slip ---

function renderScreenFocus(scene, t, ctx = {}) {
  const showFrom = scene.showFrom ?? scene.from;
  const showTo = scene.showTo ?? scene.to;
  if (t < showFrom || t > showTo) return '';

  const geo = ctx?.focusGeometry || {};
  const pal = resolvePalette(scene.palette || ctx.episode?.palette, ctx.theme);
  const ink = pal?.ink || '#18202C';
  const accent = pal?.accent || '#EA541E';
  const accentInk = '#B6370D';
  const cobalt = pal?.code === 'B1' ? (pal?.bg || '#254C82') : (pal?.fillHex || '#2E62CE');
  const cardBg = pal?.paperWarm || pal?.cardBg || '#FCF8EE';
  const shadowCol = pal?.shadow || '#132949';
  const highlight = pal?.highlight || '#F4B333';

  const aIn = showFrom === 0 ? 1 : easeOutCubic(prog(t, showFrom, 0.16));
  const aOut = clamp((showTo - t) / 0.16, 0, 1);
  const baseAlpha = Math.min(aIn, aOut);

  const cssVars = [
    `--ls-ink:${ink}`,
    `--ls-accent:${accent}`,
    `--ls-accent-ink:${accentInk}`,
    `--ls-cobalt:${cobalt}`,
    `--ls-card:${cardBg}`,
    `--ls-shadow:${shadowCol}`,
    `--ls-highlight:${highlight}`,
  ].join(';');

  // 1. Optional subtle floating window hairline frame (zero dimming when no spotlight is active)
  const dest = geo.dest || null;
  let winFrameHtml = '';
  if (geo.hasCrop && dest && typeof dest.x === 'number' && typeof dest.w === 'number') {
    winFrameHtml = `
      <div class="fip-ls-win-frame" style="
        left:${Math.round(dest.x)}px;top:${Math.round(dest.y)}px;
        width:${Math.round(dest.w)}px;height:${Math.round(dest.h)}px;
        opacity:${baseAlpha.toFixed(3)};
      "></div>
    `;
  }

  // 2. Optional calm editorial spotlight: whisper-soft outside vignette + hairline + adaptive L-brackets + single glint + docked callout
  let spotHtml = '';
  const spot = geo.spotlight || scene.spotlight;
  if (spot && typeof spot.x === 'number' && typeof spot.w === 'number') {
    const spotAt = spot.at ?? scene.cues?.spotlightAt ?? showFrom;
    const dt = t - spotAt;
    if (dt >= 0) {
      const pSettle = easeOutCubic(clamp(dt / 0.32, 0, 1));
      const pTrace = easeOutCubic(clamp((dt - 0.10) / 0.34, 0, 1));
      const pGlint = clamp((dt - 0.20) / 0.52, 0, 1);
      const pTag = easeOutCubic(clamp((dt - 0.16) / 0.28, 0, 1));
      const expand = (1 - pSettle) * 6;
      const sx = spot.x - expand;
      const sy = spot.y - expand;
      const sw = spot.w + expand * 2;
      const sh = spot.h + expand * 2;
      const radius = Math.min(spot.radius ?? 14, sw / 2, sh / 2);
      const arm = Math.max(16, Math.min(28, Math.min(sw, sh) * 0.24));
      const isDark = spot.theme === 'dark';
      const bracketCol = isDark ? '#F5B82E' : '#22529A';
      const hairlineCol = isDark ? 'rgba(245, 184, 46, 0.36)' : 'rgba(34, 82, 154, 0.28)';
      const dimOp = Number((spot.dimOpacity ?? 0.13) * pSettle * aOut).toFixed(4);
      const clipX = dest ? dest.x : 0;
      const clipY = dest ? dest.y : 0;
      const clipW = dest ? dest.w : (ctx?.canvas?.width || 1920);
      const clipH = dest ? dest.h : (ctx?.canvas?.height || 1080);
      const relX = sx - clipX;
      const relY = sy - clipY;

      const glintX = -sw * 0.4 + sw * 1.8 * pGlint;
      const glintHtml = (pGlint > 0.01 && pGlint < 0.99)
        ? `<div class="fip-ls-spot-glint ${isDark ? 'is-dark' : ''}" style="transform:translateX(${glintX.toFixed(1)}px)"></div>`
        : '';

      let tagHtml = '';
      if (spot.label && pTag > 0.01) {
        const flipTop = (sy + sh + 22) > (clipY + clipH - 6);
        const tagTop = flipTop ? (sy - 38 + (1 - pTag) * 5) : (sy + sh - 15 + (1 - pTag) * 5);
        const tagRight = Math.max(12, (ctx?.canvas?.width || 1920) - (sx + sw) + 12);
        tagHtml = `
          <div class="fip-ls-spot-tag ${isDark ? 'is-dark' : ''}" style="
            top:${Math.round(tagTop)}px;right:${Math.round(tagRight)}px;
            border-color:${bracketCol};
            opacity:${(pTag * aOut).toFixed(3)};
          "><span class="fip-ls-spot-dot" style="background:${bracketCol}"></span>${esc(spot.label)}</div>
        `;
      }

      spotHtml = `
        <div class="fip-ls-spot-clip" style="
          left:${Math.round(clipX)}px;top:${Math.round(clipY)}px;
          width:${Math.round(clipW)}px;height:${Math.round(clipH)}px;
          border-radius:${dest ? 16 : 0}px;
        ">
          <div class="fip-ls-spot ${isDark ? 'is-dark' : 'is-light'}" style="
            left:${Math.round(relX)}px;top:${Math.round(relY)}px;
            width:${Math.round(sw)}px;height:${Math.round(sh)}px;
            border-radius:${radius}px;
            opacity:${(pSettle * aOut).toFixed(3)};
            box-shadow:0 0 0 2400px rgba(18,24,34,${dimOp});
          ">
            <div class="fip-ls-spot-hairline" style="
              border-radius:${radius}px;
              border-color:${hairlineCol};
              opacity:${pTrace.toFixed(3)};
            "></div>
            <svg class="fip-ls-spot-brackets" viewBox="0 0 ${Math.round(sw)} ${Math.round(sh)}" width="${Math.round(sw)}" height="${Math.round(sh)}" fill="none" aria-hidden="true">
              <path d="M 1.5 ${arm.toFixed(1)} L 1.5 ${radius.toFixed(1)} Q 1.5 1.5 ${radius.toFixed(1)} 1.5 L ${arm.toFixed(1)} 1.5" stroke="${bracketCol}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M ${(sw - arm).toFixed(1)} 1.5 L ${(sw - radius).toFixed(1)} 1.5 Q ${(sw - 1.5).toFixed(1)} 1.5 ${(sw - 1.5).toFixed(1)} ${radius.toFixed(1)} L ${(sw - 1.5).toFixed(1)} ${arm.toFixed(1)}" stroke="${bracketCol}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M 1.5 ${(sh - arm).toFixed(1)} L 1.5 ${(sh - radius).toFixed(1)} Q 1.5 ${(sh - 1.5).toFixed(1)} ${radius.toFixed(1)} ${(sh - 1.5).toFixed(1)} L ${arm.toFixed(1)} ${(sh - 1.5).toFixed(1)}" stroke="${bracketCol}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M ${(sw - arm).toFixed(1)} ${(sh - 1.5).toFixed(1)} L ${(sw - radius).toFixed(1)} ${(sh - 1.5).toFixed(1)} Q ${(sw - 1.5).toFixed(1)} ${(sh - 1.5).toFixed(1)} ${(sw - 1.5).toFixed(1)} ${(sh - radius).toFixed(1)} L ${(sw - 1.5).toFixed(1)} ${(sh - arm).toFixed(1)}" stroke="${bracketCol}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            ${glintHtml}
          </div>
        </div>
        ${tagHtml}
      `;
    }
  }

  // 2. Optional privacy redaction overlays (default 'soft-blur' uses pure feathered FFmpeg blur with no visual box)
  const redacts = Array.isArray(geo.redactions) ? geo.redactions : (Array.isArray(scene.redactions) ? scene.redactions : []);
  const redactHtml = redacts
    .filter(r => {
      if (!r || typeof r.x !== 'number' || typeof r.w !== 'number') return false;
      const st = r.style || (r.label ? 'pill' : 'soft-blur');
      return st !== 'soft-blur';
    })
    .map(r => {
      const st = r.style || (r.label ? 'pill' : 'soft-blur');
      const cls = st === 'frost' ? 'fip-ls-redact is-frost' : 'fip-ls-redact';
      return `
      <div class="${cls}" data-qa-bg="${cardBg}" style="
        left:${Math.round(r.x)}px;top:${Math.round(r.y)}px;
        width:${Math.round(r.w)}px;height:${Math.round(r.h)}px;
        opacity:${baseAlpha.toFixed(3)};
      ">${r.label ? `<span class="fip-ls-redact-label">${esc(r.label)}</span>` : ''}</div>
    `;
    })
    .join('');

  // 3. Optional top-left compact chapter card
  let chapHtml = '';
  if (scene.tag || scene.title) {
    const tagBg = scene.tagTone === 'accent' ? accentInk : (scene.tagTone === 'ink' ? ink : cobalt);
    const tag = scene.tag
      ? `<span class="fip-ls-chap-tag ${esc(scene.tagTone || '')}" data-qa-bg="${tagBg}">${esc(scene.tag)}</span>`
      : '';
    const title = scene.title
      ? `<span class="fip-ls-chap-title">${rich(scene.title)}</span>`
      : '';
    chapHtml = `
      <div class="fip-ls-chap" data-qa="card" data-qa-bg="${cardBg}" style="opacity:${baseAlpha.toFixed(3)};transform:translateY(${((1 - aIn) * -10).toFixed(1)}px)">
        ${tag}${title}
      </div>
    `;
  }

  // 4. Optional right-column contextual side slip below cameraPip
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
    const isCompactIcon = Boolean(sl.sticker && !sl.desc);
    const stickerHtml = sl.sticker
      ? `<div class="fip-ls-slip-sticker-wrap${isCompactIcon ? ' is-centered' : ''}"><img class="fip-ls-slip-sticker${isCompactIcon ? ' is-featured' : ''}" src="${esc(sl.sticker)}" data-image-slot="slip.sticker" alt="" /></div>`
      : '';
    slipHtml = `
      <div class="fip-ls-slip${isCompactIcon ? ' is-compact' : ''}" data-qa="card" data-qa-bg="${cardBg}" style="
        top:${topPx}px;right:${rightPx}px;width:${widthPx}px;
        opacity:${slipAlpha.toFixed(3)};
        transform:translateY(${((1 - sp) * 14).toFixed(1)}px);
      ">
        ${sl.kicker ? `<div class="fip-ls-slip-kicker ${esc(sl.kickerTone || '')}">${esc(sl.kicker)}</div>` : ''}
        ${isCompactIcon ? stickerHtml : ''}
        ${sl.title ? `<div class="fip-ls-slip-title">${rich(sl.title)}</div>` : ''}
        ${sl.desc ? `<div class="fip-ls-slip-desc">${rich(sl.desc)}</div>` : ''}
        ${isCompactIcon ? '' : stickerHtml}
        ${sl.stamp ? `<div class="fip-ls-stamp ${esc(sl.stampTone || '')}" data-qa-bg="${cardBg}" data-qa-overhang="true" style="opacity:${clamp(stampP).toFixed(3)};transform:rotate(-2deg) scale(${(0.75 + 0.25 * stampP).toFixed(3)})">${esc(sl.stamp)}</div>` : ''}
      </div>
    `;
  }

  return `<div class="fip-ls-layer" style="${cssVars}">${spotHtml}${winFrameHtml}${redactHtml}${chapHtml}${slipHtml}</div>`;
}


// --- Visual-First B-Roll (visualFlow): large stickers/icons + 2-4 word pill labels, zero paragraphs ---

function renderVisualFlow(scene, t, ctx = {}) {
  const showFrom = scene.showFrom ?? scene.from;
  const showTo = scene.showTo ?? scene.to;
  if (t < showFrom || t > showTo) return '';

  const pal = resolvePalette(scene.palette || ctx.episode?.palette, ctx.theme);
  const bg = scene.bg || pal?.bg || '#F3DFAC';
  const bgDeep = scene.bgDeep || pal?.bgDeep || bg;
  const gridLine = scene.gridLine || pal?.gridLine || 'rgba(42, 60, 92, 0.11)';
  const ink = pal?.ink || '#1A2433';
  const cobalt = pal?.code === 'B1' ? (pal?.bg || '#254C82') : (pal?.fillHex || '#2B5EA8');
  const accent = pal?.accent || '#E45222';
  const accentInk = pal?.accentDark || '#B6370D';
  const gold = pal?.highlight || '#F4B22E';
  const cardBg = pal?.paperWarm || pal?.cardBg || '#FFFDF8';
  const arrowColor = scene.arrowColor || pal?.arrowColor || (pal?.code === 'B1' ? '#FFFDF8' : cobalt);

  const aIn = showFrom === 0 ? 1 : easeOutCubic(prog(t, showFrom, 0.18));
  const aOut = clamp((showTo - t) / 0.18, 0, 1);
  const stageAlpha = Math.min(aIn, aOut);

  const items = Array.isArray(scene.items) ? scene.items : [];
  const connectors = Array.isArray(scene.connectors) ? scene.connectors : null;
  const defaultConn = scene.connector === undefined ? 'arrow' : scene.connector;

  const isHoriz = ctx?.orientation !== 'portrait';
  const count = items.length || 1;
  const baseHeight = scene.stickerHeight || (isHoriz ? (count <= 2 ? 360 : (count === 3 ? 310 : 250)) : 240);

  let chapHtml = '';
  if (scene.tag || scene.title) {
    const tagBg = scene.tagTone === 'accent' ? accentInk : (scene.tagTone === 'ink' ? ink : cobalt);
    chapHtml = `
      <div class="fip-ls-chap fip-vf-chap" data-qa="card" data-qa-bg="${cardBg}" style="opacity:${stageAlpha.toFixed(3)}">
        ${scene.tag ? `<span class="fip-ls-chap-tag" data-qa-bg="${tagBg}" style="background:${tagBg}">${esc(scene.tag)}</span>` : ''}
        ${scene.title ? `<span class="fip-ls-chap-title" style="color:${ink}">${rich(scene.title)}</span>` : ''}
      </div>
    `;
  }

  const arrowSvg = (color) => `
    <svg width="86" height="40" viewBox="0 0 86 40" fill="none">
      <path d="M6 20 H70" stroke="${esc(color)}" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M58 8 L74 20 L58 32" stroke="${esc(color)}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;

  const nodesHtml = items.map((it, idx) => {
    const itemAt = it.at ?? (showFrom + 0.12 + idx * 0.22);
    const p = easeOutBack(prog(t, itemAt, 0.32));
    const op = clamp(prog(t, itemAt, 0.18)) * aOut;
    const scVal = 0.74 + 0.26 * p;
    const rot = Number(it.rotate || 0);
    const hPx = Math.round(baseHeight * (Number(it.scale || 1)));
    const isAccentPill = it.tone === 'accent';
    const pillBg = isAccentPill ? accentInk : cardBg;
    const pillColor = isAccentPill ? '#FFFDF8' : ink;
    const numBg = it.numTone === 'accent' ? accentInk : (it.numTone === 'cobalt' ? cobalt : gold);
    const numColor = (it.numTone === 'accent' || it.numTone === 'cobalt') ? '#FFFDF8' : ink;

    const lblHtml = it.label
      ? `<div class="fip-vf-lbl" data-qa="card" data-qa-bg="${pillBg}" style="background:${pillBg};color:${pillColor};border-color:${ink}">
           ${it.num ? `<span class="fip-vf-num" data-qa-bg="${numBg}" style="background:${numBg};color:${numColor}">${esc(it.num)}</span>` : ''}
           <span>${esc(it.label)}</span>
         </div>`
      : '';

    const node = `
      <div class="fip-vf-node" style="opacity:${op.toFixed(3)};transform:scale(${scVal.toFixed(3)}) rotate(${rot}deg)">
        ${it.image ? `<img class="fip-vf-stk" src="${esc(it.image)}" data-image-slot="items.${idx}.image" alt="" style="height:${hPx}px" />` : ''}
        ${lblHtml}
      </div>
    `;

    let connHtml = '';
    if (idx > 0) {
      const connType = connectors ? (connectors[idx - 1] ?? defaultConn) : defaultConn;
      const cOp = clamp(prog(t, itemAt - 0.06, 0.22)) * aOut;
      if (connType === 'arrow' || connType === '→') {
        connHtml = `<div class="fip-vf-conn" style="opacity:${cOp.toFixed(3)}">${arrowSvg(arrowColor)}</div>`;
      } else if (connType === 'plus' || connType === '+') {
        connHtml = `<div class="fip-vf-conn fip-vf-plus" style="opacity:${cOp.toFixed(3)};color:${arrowColor}">+</div>`;
      }
    }
    return connHtml + node;
  }).join('');

  return `
    <div class="fip-vf-stage${isHoriz ? ' is-horiz' : ' is-portrait'}" style="
      opacity:${stageAlpha.toFixed(3)};
      background:
        repeating-linear-gradient(0deg, ${gridLine} 0 1.5px, transparent 1.5px 48px),
        repeating-linear-gradient(90deg, ${gridLine} 0 1.5px, transparent 1.5px 48px),
        linear-gradient(155deg, ${bg} 0%, ${bgDeep} 100%);
    ">
      ${chapHtml}
      <div class="fip-vf-flow">${nodesHtml}</div>
    </div>
  `;
}


// These two full-frame graphics take their cue times from the episode timeline.
export function explainerInputErrors(scene, lastFrame = Infinity) {
  if (scene.template !== 'metricCompare' && scene.template !== 'partsDiagram') return [];
  const isMetric = scene.template === 'metricCompare';
  const errors = [];
  const hasText = value => typeof value === 'string' && value.trim().length > 0;
  if (isMetric && !hasText(scene.unit)) errors.push('metricCompare requires a shared unit');
  if (!isMetric && !hasText(scene.title)) errors.push('partsDiagram requires the whole in title');
  if (!Array.isArray(scene.items) || scene.items.length < 2 || scene.items.length > 4) {
    return [...errors, `${scene.template} requires 2–4 items`];
  }
  let previousAt = -Infinity;
  for (const [index, item] of scene.items.entries()) {
    const key = `${scene.template}.items[${index}]`;
    if (!hasText(item?.label)) errors.push(`${key}.label must name the item`);
    if (!Number.isFinite(item?.at) || item.at < scene.from || item.at >= scene.to || item.at <= previousAt) {
      errors.push(`${key}.at must be an increasing episode time in [from, to)`);
    } else if (item.at >= lastFrame) {
      errors.push(`${key}.at needs a visible frame after the cue`);
    }
    if (Number.isFinite(item?.at)) previousAt = item.at;
    if (isMetric && (!Number.isFinite(item?.value) || item.value < 0)) {
      errors.push(`${key}.value must be a finite non-negative number`);
    }
  }
  return errors;
}

function metricChart(scene, t) {
  const maximum = Math.max(...scene.items.map(item => item.value));
  const rows = scene.items.map(item => {
    if (t < item.at) return '<div></div>';
    const progress = easeOutCubic(prog(t, item.at, 0.25));
    const width = maximum === 0 ? 0 : item.value / maximum * 100;
    return `<div class="fip-metric-row" style="opacity:${progress}">
      <div class="fip-metric-heading"><span>${esc(item.label)}</span><strong>${esc(item.value)} ${esc(scene.unit)}</strong></div>
      <div class="fip-metric-track"><div class="fip-metric-fill" style="width:${width}%;transform:scaleX(${progress})"></div></div>
    </div>`;
  }).join('');
  return `<div class="fip-metric-chart" data-qa="card">
    ${scene.title ? `<h2>${esc(scene.title)}</h2>` : ''}
    <div class="fip-metric-rows">${rows}</div><span class="fip-metric-origin">0</span>
  </div>`;
}

function partsTree(scene, t) {
  const count = scene.items.length;
  const branches = [];
  const nodes = scene.items.map((item, index) => {
    if (t < item.at) return '<div></div>';
    const y = (index + 0.5) / count * 100;
    const progress = easeOutCubic(prog(t, item.at, 0.25));
    branches.push(`<path d="M0 50 H50 V${y} H100" opacity="${progress}" vector-effect="non-scaling-stroke"/>`);
    return `<div class="fip-part-node" style="opacity:${progress};transform:translateX(${(1 - progress) * -12}px)">${esc(item.label)}</div>`;
  }).join('');
  return `<div class="fip-parts-tree" data-qa="card">
    <h2 class="fip-parts-whole">${esc(scene.title)}</h2>
    <svg class="fip-parts-branches" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 100 100">${branches.join('')}</svg>
    <div class="fip-parts-nodes">${nodes}</div>
  </div>`;
}

function renderExplainer(scene, t, ctx = {}) {
  if (t < scene.from || t >= scene.to || explainerInputErrors(scene).length) return '';
  const palette = resolvePalette(scene.palette || ctx.episode?.palette, ctx.theme);
  const isMetric = scene.template === 'metricCompare';
  return `<div class="fip-explainer ${isMetric ? 'fip-metrics' : 'fip-parts'} ${ctx.orientation === 'portrait' ? 'is-portrait' : ''}"
    style="--diagram-ink:${esc(palette.ink)};--diagram-paper:${esc(palette.paperWarm)};--diagram-accent:${esc(palette.accentDark)};--diagram-count:${scene.items.length}">
    ${isMetric ? metricChart(scene, t) : partsTree(scene, t)}
  </div>`;
}

const REGISTRY = {
  metricCompare: renderExplainer,
  partsDiagram: renderExplainer,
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
  chatMockup: renderChatMockup,
  depthKeywords: renderDepthKeywords,
  screenFocus: renderScreenFocus,
  visualFlow: renderVisualFlow,
};

export function listTemplates() {
  return Object.keys(REGISTRY);
}

export function renderSceneHtml(scene, t, ctx = {}) {
  const fn = REGISTRY[scene.template];
  if (!fn) return '';
  return fn(scene, t, ctx);
}

// Artifact generator for fango-taste (used by absorb-taste.mjs)
import fs from 'node:fs';
import path from 'node:path';

const BASE_GOOGLE_FONTS = [
  'family=Anton',
  'family=Archivo:wght@500;700;800',
  'family=Big+Shoulders+Display:wght@700;800',
  'family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,700;12..96,800',
  'family=Cabin+Sketch:wght@400;700',
  'family=Courier+Prime:wght@400;700',
  'family=Cutive+Mono',
  'family=DM+Sans:wght@400;500;700',
  'family=Instrument+Serif:ital@0;1',
  'family=Inter:wght@400;500;600;700',
  'family=JetBrains+Mono:wght@400;500',
  'family=Manrope:wght@400;600;700',
  'family=Plus+Jakarta+Sans:wght@400;500;600;700',
  'family=Space+Grotesk:wght@500;700',
  'family=Space+Mono:wght@400;700',
  'family=VT323'
];


export const RESERVED_ORIGINAL_SLUGS = new Set(['fango-default', 'studio-light', 'editorial-paper', 'obsidian-metrics']);

const ORIGINAL_PRODUCT_PRESETS = [
  {
    slug: 'studio-light',
    name: 'Studio Light',
    mode: 'Operate',
    archetype: 'Swiss Daylight Workbench',
    archetypeZh: '瑞士极简亮色工具风',
    url: '',
    displayUrl: 'fango original · operate',
    fonts: 'Inter + Noto Sans SC + JetBrains Mono',
    swatch: ['#fafaf9', '#1d4ed8'],
    rules: [
      'Anchor >=75% in warm alabaster #fafaf9 and crisp #ffffff cards separated by 1px rgba(20,20,22,0.1) hairlines',
      'Reserve cobalt #1d4ed8 strictly for primary actions, active tabs, and focus rings (<=8% viewport)',
      'Hold utility motion crisp at 140ms ease-out with zero bounce; allow one spring segmented control per view',
      'Enforce tabular-nums on all metrics and 1.75 line-height for Chinese UI prose'
    ]
  },
  {
    slug: 'editorial-paper',
    name: 'Editorial Paper',
    mode: 'Read',
    archetype: 'Sunlit Cotton Rag Monograph',
    archetypeZh: '日光宣纸中文出版阅读风',
    url: '',
    displayUrl: 'fango original · read',
    fonts: 'Instrument Serif + Noto Serif SC + Plus Jakarta Sans + Noto Sans SC',
    swatch: ['#f6f2ea', '#c2410c'],
    rules: [
      'Anchor >=78% in warm rag paper #f6f2ea with elevated #fdfbf7 note panels and soft ink #1c1917',
      'Set Chinese body at 16px/1.85 inside a 34-40 CJK char column (39em max-width) with zero negative tracking',
      'Separate chapters with 1px horizontal rules and tabular-nums indices (01 / 06) instead of boxed cards',
      'Reserve terracotta #c2410c strictly for active TOC markers, pull quotes, and primary reader actions'
    ]
  },
  {
    slug: 'obsidian-metrics',
    name: 'Obsidian Metrics',
    mode: 'Operate',
    archetype: 'Precision Graphite Telemetry Deck',
    archetypeZh: '黑曜石精密数据仪表盘',
    url: '',
    displayUrl: 'fango original · telemetry',
    fonts: 'Inter + Noto Sans SC + JetBrains Mono',
    swatch: ['#0b0d10', '#10b981'],
    rules: [
      'Build depth with 3 matte steps (#0b0d10 -> #12151a -> #181c23) and 1px rgba(255,255,255,0.085) borders',
      'Enforce tabular-nums on every KPI, latency, timestamp, and table column with odometer numeric roll',
      'Use 1px pointer border spotlight on metric tiles without hover lift or blurred neon glows',
      'Ship Cmd/Ctrl+K command palette + arrow-key row navigation and instant 0ms snaps under reduced motion'
    ]
  }
];

export function sanitizeHex(val, fallback = '#141416') {
  const s = String(val || '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
}

export function sanitizeCssValue(val, fallback = 'inherit') {
  const s = String(val == null ? '' : val).trim();
  if (!s || /[<>}{;\r\n]|\*\/|\/\*|url\(|expression\(|@import/i.test(s)) return fallback;
  return s;
}

export function sanitizeCommentLine(val) {
  return String(val == null ? '' : val).replace(/\*\//g, '* /').replace(/[\r\n]+/g, ' ').trim();
}

export function sanitizeStyleText(css) {
  return String(css || '').replace(/<\/style/gi, '<\\/style');
}

export function serializeInlineJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function substituteTemplate(template, replacements) {
  return template.replace(
    /__(GOOGLE_FONTS_URL|EMBEDDED_JSON|SITE_COUNT|PIECE_COUNT|TOKENS_CSS|SURFACES_CSS|COMPONENTS_CSS|MOTION_JS|PRESETS_JSON|ATLAS_BACK_SLOT)__/g,
    (match) => (Object.prototype.hasOwnProperty.call(replacements, match) ? replacements[match] : match)
  );
}

export function buildCombinedGoogleFontsUrl(sites) {
  const familySet = new Set(BASE_GOOGLE_FONTS);
  for (const s of sites) {
    const href = s.fonts && s.fonts.googleFontsHref;
    if (!href) continue;
    try {
      const u = new URL(href);
      if (u.origin !== 'https://fonts.googleapis.com') continue;
      for (const fam of u.searchParams.getAll('family')) {
        familySet.add(
          'family=' +
            encodeURIComponent(fam)
              .replace(/%3A/gi, ':')
              .replace(/%3B/gi, ';')
              .replace(/%2C/gi, ',')
              .replace(/%40/gi, '@')
              .replace(/%20/g, '+')
        );
      }
    } catch {}
  }
  return 'https://fonts.googleapis.com/css2?' + [...familySet].join('&') + '&display=swap';
}

export function normalizePresetTokens(site) {
  const tk = site.tokens || {};
  const p = site.palette || [];
  const ground = sanitizeCssValue(tk['--taste-ground'] || (p[0] && p[0].hex), '#141416');
  const surface = sanitizeCssValue(tk['--taste-surface'] || (p[1] && p[1].hex), '#1f1f24');
  const surfaceAlt = sanitizeCssValue(tk['--taste-surface-alt'] || (p[2] && p[2].hex) || surface, surface);
  const ink = sanitizeCssValue(tk['--taste-ink'], '#f4f4f0');
  const inkSoft = sanitizeCssValue(tk['--taste-ink-soft'], 'rgba(127, 127, 127, 0.78)');
  const accent = sanitizeCssValue(tk['--taste-accent'] || (p[p.length - 1] && p[p.length - 1].hex), '#0b41c2');
  const accentInk = sanitizeCssValue(tk['--taste-accent-ink'], '#111112');
  const accent2 = sanitizeCssValue(tk['--taste-accent-2'] || tk['--taste-accent-soft'] || accent, accent);
  const line = sanitizeCssValue(tk['--taste-line'], 'rgba(127, 127, 127, 0.2)');
  const display = sanitizeCssValue(
    tk['--taste-display'] ||
      tk['--taste-sans'] ||
      (site.fonts?.display ? `'${site.fonts.display}', system-ui, sans-serif` : 'system-ui, sans-serif'),
    'system-ui, sans-serif'
  );
  const sans = sanitizeCssValue(
    tk['--taste-sans'] ||
      (site.fonts?.sans ? `'${site.fonts.sans}', system-ui, sans-serif` : display),
    'system-ui, sans-serif'
  );
  const mono = sanitizeCssValue(
    tk['--taste-mono'] ||
      (site.fonts?.mono
        ? `'${site.fonts.mono}', ui-monospace, monospace`
        : "'JetBrains Mono', ui-monospace, monospace"),
    "'JetBrains Mono', ui-monospace, monospace"
  );
  const radius = sanitizeCssValue(tk['--taste-radius'], '10px');
  const btnRadius = sanitizeCssValue(tk['--taste-btn-radius'] || radius, radius);
  const ease = sanitizeCssValue(tk['--taste-ease'], 'cubic-bezier(0.16, 1, 0.3, 1)');
  const dur = sanitizeCssValue(tk['--taste-dur'], '220ms');
  const shadow = sanitizeCssValue(tk['--taste-shadow'], '0 14px 32px rgba(0, 0, 0, 0.24)');

  const entries = [
    ['--taste-ground', ground],
    ['--taste-surface', surface],
    ['--taste-surface-alt', surfaceAlt],
    ['--taste-ink', ink]
  ];
  if (tk['--taste-ink-on-surface']) {
    entries.push(['--taste-ink-on-surface', sanitizeCssValue(tk['--taste-ink-on-surface'], ink)]);
  }
  if (tk['--taste-ink-soft-on-surface']) {
    entries.push(['--taste-ink-soft-on-surface', sanitizeCssValue(tk['--taste-ink-soft-on-surface'], inkSoft)]);
  }
  if (tk['--taste-line-on-surface']) {
    entries.push(['--taste-line-on-surface', sanitizeCssValue(tk['--taste-line-on-surface'], line)]);
  }
  entries.push(
    ['--taste-ink-soft', inkSoft],
    ['--taste-accent', accent],
    ['--taste-accent-ink', accentInk],
    ['--taste-accent-2', accent2]
  );
  if (tk['--taste-accent-on-ground']) {
    entries.push(['--taste-accent-on-ground', sanitizeCssValue(tk['--taste-accent-on-ground'], accent)]);
  }
  entries.push(['--taste-line', line], ['--taste-display', display]);
  if (tk['--taste-serif']) {
    entries.push(['--taste-serif', sanitizeCssValue(tk['--taste-serif'], display)]);
  }
  entries.push(
    ['--taste-sans', sans],
    ['--taste-mono', mono],
    ['--taste-radius', radius],
    ['--taste-btn-radius', btnRadius],
    ['--taste-ease', ease],
    ['--taste-dur', dur],
    ['--taste-shadow', shadow]
  );
  return entries;
}

export function renderStandalonePresetCss(site, existingTokensBlock = null) {
  const header = [
    '/*',
    ` * fango-taste Standalone Preset · ${sanitizeCommentLine(site.name)} (${sanitizeCommentLine(site.slug)})`,
    ` * Source: ${sanitizeCommentLine(site.url)}`,
    ` * Archetype: ${sanitizeCommentLine(site.archetype)}`,
    ` * Feels: ${sanitizeCommentLine(site.feels)}`,
    ` * Fonts: ${sanitizeCommentLine(site.fonts?.googleFontsHref || 'Open-license Google Fonts')}`,
    ...(site.craft?.motionEngine ? [` * Motion: ${sanitizeCommentLine(site.craft.motionEngine)}`] : []),
    ' * Rules:',
    ...(site.rules || []).map((r) => ` *   - ${sanitizeCommentLine(r)}`),
    ` * Avoid: ${sanitizeCommentLine(site.avoid || '')}`,
    ' */',
    ''
  ].join('\n');

  if (existingTokensBlock) {
    const standaloneBlock = existingTokensBlock.replace(
      `[data-taste="${site.slug}"]`,
      `:root,\n[data-taste="${site.slug}"]`
    );
    return header + standaloneBlock.trim() + '\n';
  }

  const lines = normalizePresetTokens(site).map(([k, v]) => `  ${k}: ${v};`).join('\n');
  return header + `:root,\n[data-taste="${site.slug}"] {\n${lines}\n}\n`;
}

export function extractExistingTokenBlock(tokensCss, slug) {
  const re = new RegExp(`\\[data-taste="${slug}"\\]\\s*\\{[\\s\\S]*?\\}`);
  const m = tokensCss.match(re);
  return m ? m[0] : null;
}

export function upsertSiteInTokensCss(tokensCss, site, { overwrite = false } = {}) {
  const lines = normalizePresetTokens(site).map(([k, v]) => `  ${k}: ${v};`).join('\n');
  const block = `[data-taste="${site.slug}"] {\n${lines}\n}`;
  const re = new RegExp(`\\[data-taste="${site.slug}"\\]\\s*\\{[\\s\\S]*?\\}`);
  if (re.test(tokensCss)) {
    return overwrite ? tokensCss.replace(re, block) : tokensCss;
  }
  return tokensCss.trimEnd() + `\n\n${block}\n`;
}

function readStandalonePresetsMeta(presetsDir) {
  if (!fs.existsSync(presetsDir)) return [];
  const files = fs.readdirSync(presetsDir).filter((f) => f.endsWith('.css')).sort();
  return files.map((f) => {
    const slug = f.replace(/\.css$/, '');
    const css = fs.readFileSync(path.join(presetsDir, f), 'utf8');
    const titleMatch = css.match(/Standalone Preset · ([^(]+)\(([^)]+)\)/);
    const sourceMatch = css.match(/\* Source:\s*(.+)/);
    const archMatch = css.match(/\* Archetype:\s*(.+)/);
    const fontsMatch = css.match(/\* Fonts:\s*(.+)/);
    const rawFonts = fontsMatch ? fontsMatch[1].trim() : '';
    let googleFontsHref = '';
    let fontNames = rawFonts || 'Open-license Google Fonts';
    try {
      const fu = new URL(rawFonts);
      if (fu.origin === 'https://fonts.googleapis.com') {
        googleFontsHref = fu.toString();
        const fams = fu.searchParams.getAll('family').map((x) => x.split(':')[0].replace(/\+/g, ' '));
        if (fams.length) fontNames = fams.join(' + ');
      }
    } catch {}
    const rules = [...css.matchAll(/\*   - (.+)/g)].map((m) => m[1].trim());
    const url = sourceMatch ? sourceMatch[1].trim() : '';
    let displayUrl = slug;
    try {
      if (url) displayUrl = new URL(url).hostname.replace(/^www\./, '');
    } catch {}
    const groundM = css.match(/--taste-ground:\s*([^;]+);/);
    const accentM = css.match(/--taste-accent:\s*([^;]+);/);
    return {
      slug,
      name: titleMatch ? titleMatch[1].trim() : slug,
      archetype: archMatch ? archMatch[1].trim() : 'Standalone Preset',
      url,
      displayUrl,
      fonts: fontNames,
      swatch: [groundM ? groundM[1].trim() : '#141416', accentM ? accentM[1].trim() : '#3b82f6'],
      googleFontsHref,
      rules
    };
  });
}

export function renderGenericCanvasHtml(site, capturedAt) {
  const esc = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const entries = normalizePresetTokens(site);
  const rootVars = entries.map(([k, v]) => `    ${k}: ${v};`).join('\n');
  const rawFontUrl = site.fonts?.googleFontsHref || '';
  let fontUrl = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=JetBrains+Mono:wght@400;500&display=swap';
  try {
    const u = new URL(rawFontUrl);
    if (u.origin === 'https://fonts.googleapis.com') fontUrl = u.toString();
  } catch {}
  const fontsList = [site.fonts?.display, site.fonts?.serif, site.fonts?.sans, site.fonts?.mono].filter(Boolean);
  const paletteStrip = (site.palette || [])
    .map((p) => {
      const hex = sanitizeHex(p.hex, '#141416');
      return `<div style="flex:${Number(p.share || 1)};background:${hex}" title="${esc(hex)} · ${Number(p.share || 0)}%"></div>`;
    })
    .join('');
  const paletteKeys = (site.palette || [])
    .map((p) => {
      const hex = sanitizeHex(p.hex, '#141416');
      return `<div><i style="background:${hex}"></i><div class="hex">${esc(hex)} · ${Number(p.share || 0)}%</div><div class="role">${esc(p.where || p.role)}</div></div>`;
    })
    .join('');
  const fontRows = fontsList
    .map((f, idx) => {
      const safeFont = sanitizeCssValue(String(f).replace(/['"]/g, ''), 'system-ui');
      return `<div class="row"><div class="sample" style="font-family:'${esc(safeFont)}',system-ui,sans-serif;font-weight:${idx === 0 ? 700 : 400}">${esc(f)} — Pack my box with five dozen jugs</div><div class="meta">${idx === 0 ? 'Display / Heading' : 'Body / Mono'}</div></div>`;
    })
    .join('');
  const craftEngine = site.craft?.motionEngine || '';
  const craftRecipe = site.craft?.recreationRecipe || site.interaction?.reuseRecipe || '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Taste · ${esc(site.name)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${esc(fontUrl)}">
<style>
  :root { --canvas: #141416; --canvas-ink: #94949c; --canvas-ink-strong: #f0f0f2; --canvas-panel: rgba(28,28,32,.92); --canvas-line: rgba(255,255,255,.12); }
  :root {
${rootVars}
  }
</style>
<script src="../canvas.js"></script>
</head>
<body>
<!--
TASTE · ${esc(site.name)}
Source:   ${esc(site.url)} · captured ${esc(capturedAt)}
Feels:    ${esc(site.feels)}
${craftEngine ? `Motion:   ${esc(craftEngine)}\n` : ''}Rules:
${(site.rules || []).map((r) => '          - ' + esc(r)).join('\n')}
Swaps:    ${esc(site.fonts?.swaps || 'Open-license Google Fonts')}
Avoid:    ${esc(site.avoid || '')}
-->

<template id="palette" data-name="Palette · measured colour shares and roles" data-w="640">
  <style>
    :host { display: block; background: var(--taste-ground); color: var(--taste-ink); font: 13px/18px var(--taste-sans); }
    .wrap { padding: 28px 30px; }
    .strip { display: flex; height: 108px; border-radius: var(--taste-radius); overflow: hidden; outline: 1px solid var(--taste-line); }
    .keys { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin-top: 22px; }
    .keys i { display: block; width: 16px; height: 16px; border-radius: 4px; margin-bottom: 8px; outline: 1px solid var(--taste-line); }
    .hex { font-weight: 600; font-variant-numeric: tabular-nums; }
    .role { color: var(--taste-ink-soft); font-size: 12px; line-height: 1.4; margin-top: 3px; }
  </style>
  <div class="wrap">
    <div class="strip">${paletteStrip}</div>
    <div class="keys">${paletteKeys}</div>
  </div>
</template>

<template id="fonts" data-name="Fonts · open-license specimen" data-w="620">
  <style>
    :host { display: block; background: var(--taste-ground); color: var(--taste-ink); font: 13px/18px var(--taste-sans); }
    .wrap { padding: 28px 30px; display: flex; flex-direction: column; gap: 18px; }
    .row { padding-bottom: 14px; border-bottom: 1px solid var(--taste-line); }
    .sample { font-size: 24px; line-height: 1.25; }
    .meta { margin-top: 6px; font-family: var(--taste-mono); font-size: 11px; color: var(--taste-ink-soft); }
    .swap { font-family: var(--taste-mono); font-size: 11px; color: var(--taste-ink-soft); }
  </style>
  <div class="wrap">
    ${fontRows}
    <div class="swap">Swaps: ${esc(site.fonts?.swaps || 'Open-license Google Fonts')}</div>
  </div>
</template>

<template id="type-scale" data-name="Type scale · headline to caption hierarchy" data-w="620">
  <style>
    :host { display: block; background: var(--taste-ground); color: var(--taste-ink); font: 14px/1.55 var(--taste-sans); }
    .wrap { padding: 28px 30px; display: flex; flex-direction: column; gap: 16px; }
    .h1 { font-family: var(--taste-display); font-size: 52px; line-height: 0.98; letter-spacing: -0.03em; font-weight: 700; }
    .h2 { font-family: var(--taste-display); font-size: 26px; line-height: 1.15; font-weight: 600; }
    .body { color: var(--taste-ink-soft); max-width: 52ch; }
    .cap { font-family: var(--taste-mono); font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--taste-ink-soft); }
  </style>
  <div class="wrap">
    <div class="h1">${esc(site.name)}</div>
    <div class="h2">${esc(site.archetype)}</div>
    <div class="body">${esc(site.feels)}</div>
    <div class="cap">Measured scale · Display 52px / Subhead 26px / Body 14px / Mono 11px</div>
  </div>
</template>

<template id="signature" data-name="Signature · core composition & atmosphere" data-w="860">
  <style>
    :host { display: block; background: var(--taste-ground); color: var(--taste-ink); font: 14px/1.5 var(--taste-sans); }
    .stage { padding: 38px 42px; min-height: 440px; display: flex; flex-direction: column; justify-content: space-between; }
    .top { display: flex; justify-content: space-between; align-items: center; font-family: var(--taste-mono); font-size: 11px; color: var(--taste-ink-soft); border-bottom: 1px solid var(--taste-line); padding-bottom: 14px; }
    .hero { font-family: var(--taste-display); font-size: 62px; line-height: 0.96; letter-spacing: -0.035em; font-weight: 700; max-width: 14ch; margin: 28px 0; }
    .panel { background: var(--taste-surface); color: var(--taste-ink-on-surface, var(--taste-ink)); border: 1px solid var(--taste-line-on-surface, var(--taste-line)); border-radius: var(--taste-radius); padding: 20px 24px; display: flex; justify-content: space-between; align-items: center; gap: 20px; }
    .cta { background: var(--taste-accent); color: var(--taste-accent-ink); padding: 11px 20px; border-radius: var(--taste-btn-radius); font-weight: 700; font-size: 13px; white-space: nowrap; }
  </style>
  <div class="stage">
    <div class="top"><span>${esc(site.displayUrl)}</span><span>${esc(site.archetype)}</span></div>
    <div class="hero">${esc(site.archetype)}</div>
    <div class="panel">
      <div><strong>${esc(site.name)}</strong><div style="opacity:0.75;margin-top:4px">${esc((site.rules && site.rules[0]) || site.feels)}</div></div>
      <div class="cta">Explore System</div>
    </div>
  </div>
</template>

<template id="button" data-name="Button · resting, hover, and focus states" data-w="540">
  <style>
    :host { display: block; background: var(--taste-ground); color: var(--taste-ink); font: 13px/1.4 var(--taste-sans); }
    .wrap { padding: 28px 30px; display: flex; gap: 14px; flex-wrap: wrap; align-items: center; }
    button { font-family: var(--taste-sans); font-weight: 600; font-size: 13.5px; padding: 11px 20px; border-radius: var(--taste-btn-radius); cursor: pointer; transition: transform var(--taste-dur) var(--taste-ease); }
    .pri { background: var(--taste-accent); color: var(--taste-accent-ink); border: 1px solid transparent; }
    .pri:hover { transform: translateY(-1px); }
    .sec { background: transparent; color: var(--taste-ink); border: 1px solid var(--taste-line); }
    .sec:hover { border-color: var(--taste-ink); }
  </style>
  <div class="wrap">
    <button type="button" class="pri">Primary Action</button>
    <button type="button" class="sec">Secondary Ghost</button>
  </div>
</template>

<template id="interaction" data-name="Interaction · ${esc(site.interaction?.name || 'Signature Motion')}" data-w="580">
  <style>
    :host { display: block; background: var(--taste-ground); color: var(--taste-ink); font: 13px/1.55 var(--taste-sans); }
    .wrap { padding: 26px 28px; display: flex; flex-direction: column; gap: 12px; }
    .card { background: var(--taste-surface); color: var(--taste-ink-on-surface, var(--taste-ink)); border: 1px solid var(--taste-line-on-surface, var(--taste-line)); border-radius: var(--taste-radius); padding: 18px 20px; transition: transform var(--taste-dur) var(--taste-ease), border-color var(--taste-dur) var(--taste-ease); }
    .card:hover { transform: translateY(-2px); border-color: var(--taste-accent); }
    .mono { font-family: var(--taste-mono); font-size: 11px; opacity: 0.78; }
  </style>
  <div class="wrap">
    <div class="card">
      <strong>${esc(site.interaction?.name || 'Signature Interaction')}</strong>
      <div style="margin-top:6px;opacity:0.82">${esc(site.interaction?.stateChange || '')}</div>
      <div class="mono" style="margin-top:10px">${esc(craftEngine || site.interaction?.timing || '')}</div>
    </div>
    <div class="mono">Recipe: ${esc(craftRecipe)}</div>
  </div>
</template>

<template id="application" data-name="Application · reused on an original card" data-w="580">
  <style>
    :host { display: block; background: var(--taste-ground); color: var(--taste-ink); font: 14px/1.55 var(--taste-sans); }
    .wrap { padding: 28px 30px; }
    .card { background: var(--taste-surface); color: var(--taste-ink-on-surface, var(--taste-ink)); border: 1px solid var(--taste-line-on-surface, var(--taste-line)); border-radius: var(--taste-radius); padding: 24px; }
    .title { font-family: var(--taste-display); font-size: 26px; line-height: 1.1; margin: 0 0 10px; }
    .meta { font-family: var(--taste-mono); font-size: 11px; opacity: 0.72; margin-top: 14px; }
  </style>
  <div class="wrap">
    <div class="card">
      <div class="title">Fieldnotes Dispatch · Issue 14</div>
      <div>Original layout reusing ${esc(site.name)}'s measured palette, typography scale, corner grammar, and motion curve.</div>
      <div class="meta">PRESET: ${esc(site.slug)} · OPEN-LICENSE FONTS ONLY</div>
    </div>
  </div>
</template>
</body>
</html>
`;
}

export function buildAllArtifacts({ repoRoot, skillRoot, updatedSlug = null }) {
  const atlasDir = path.join(repoRoot, 'docs/fango-taste');
  const sitesJsonPath = path.join(atlasDir, 'data/sites.json');
  const hasAtlas = fs.existsSync(sitesJsonPath);
  const sitesData = hasAtlas ? JSON.parse(fs.readFileSync(sitesJsonPath, 'utf8')) : { version: '2.0', sites: [] };
  const sites = sitesData.sites || [];

  const tokensPath = path.join(skillRoot, 'templates/tokens.css');
  const compPath = path.join(skillRoot, 'templates/components.css');
  const atlasTplPath = path.join(skillRoot, 'templates/atlas.template.html');
  const demoTplPath = path.join(skillRoot, 'templates/demo.template.html');

  let tokensCss = fs.readFileSync(tokensPath, 'utf8');
  const componentsCss = fs.readFileSync(compPath, 'utf8');
  const surfacesPath = path.join(skillRoot, 'templates/surfaces.css');
  const motionPath = path.join(skillRoot, 'templates/motion.js');
  const showcaseTplPath = path.join(skillRoot, 'templates/showcase.template.html');
  const surfacesCss = fs.existsSync(surfacesPath) ? fs.readFileSync(surfacesPath, 'utf8') : '';
  const motionJs = fs.existsSync(motionPath) ? fs.readFileSync(motionPath, 'utf8') : '';
  const atlasTemplate = fs.readFileSync(atlasTplPath, 'utf8');
  const demoTemplate = fs.readFileSync(demoTplPath, 'utf8');

  // 1. Ensure every site exists in tokens.css AND has its standalone templates/presets/<slug>.css
  const presetsDir = path.join(skillRoot, 'templates/presets');
  fs.mkdirSync(presetsDir, { recursive: true });
  for (const site of sites) {
    if (RESERVED_ORIGINAL_SLUGS.has(site.slug)) {
      throw new Error(`Slug "${site.slug}" is reserved for a built-in fango-taste preset. Choose a distinct slug.`);
    }
    const overwrite = updatedSlug === site.slug;
    tokensCss = upsertSiteInTokensCss(tokensCss, site, { overwrite });
    const existingBlock = extractExistingTokenBlock(tokensCss, site.slug);
    const standalone = renderStandalonePresetCss(site, existingBlock);
    fs.writeFileSync(path.join(presetsDir, `${site.slug}.css`), standalone);
  }
  fs.writeFileSync(tokensPath, tokensCss);

  // 2. Collect preset metadata (works in both repo mode and standalone skill mode)
  const standaloneMeta = hasAtlas ? [] : readStandalonePresetsMeta(presetsDir);
  const fontSources = hasAtlas ? sites : standaloneMeta.map((m) => ({ fonts: { googleFontsHref: m.googleFontsHref } }));
  const googleFontsUrl = buildCombinedGoogleFontsUrl(fontSources);

  // 3. Rebuild docs/fango-taste/index.html if repo Atlas exists (callback substitution avoids $& corruption)
  if (hasAtlas) {
    const atlasHtml = substituteTemplate(atlasTemplate, {
      __GOOGLE_FONTS_URL__: googleFontsUrl,
      __EMBEDDED_JSON__: serializeInlineJson(sitesData),
      __SITE_COUNT__: String(sites.length),
      __PIECE_COUNT__: String(sites.length * 7)
    });
    fs.writeFileSync(path.join(atlasDir, 'index.html'), atlasHtml);
  }

  // 4. Rebuild Demo (templates/podcast-example.html and docs/fango-taste/example/podcast.html)
  const sitePresets = hasAtlas
    ? sites.map((s) => ({
        slug: s.slug,
        name: s.name,
        archetype: s.archetype,
        archetypeZh: s.archetypeZh || s.archetype,
        url: s.url,
        displayUrl: s.displayUrl,
        fonts: [s.fonts?.display, s.fonts?.serif, s.fonts?.sans, s.fonts?.mono].filter(Boolean).join(' + '),
        swatch: [
          s.tokens?.['--taste-ground'] || s.palette?.[0]?.hex || '#141416',
          s.tokens?.['--taste-accent'] || s.palette?.[s.palette.length - 1]?.hex || '#3b82f6'
        ],
        rules: s.rules || []
      }))
    : standaloneMeta.map(({ googleFontsHref, ...rest }) => rest);

  const rawPresets = [
    {
      slug: 'fango-default',
      name: 'Fango Default',
      mode: 'Read',
      archetype: 'Warm Editorial Reference',
      archetypeZh: '温润纸面默认参考',
      url: '',
      displayUrl: 'fango-taste baseline',
      fonts: 'Instrument Serif + Plus Jakarta Sans + JetBrains Mono',
      swatch: ['#f5f3ee', '#0b41c2'],
      rules: [
        'Warm paper ground #f5f3ee with obsidian #121210 ink and cobalt #0b41c2 focus accent',
        'Editorial serif display paired with restrained geometric sans body and mono timestamps'
      ]
    },
    ...ORIGINAL_PRODUCT_PRESETS,
    ...sitePresets
  ];
  const seenPresetSlugs = new Set();
  const presetMeta = rawPresets.filter((item) => {
    if (!item || !item.slug || seenPresetSlugs.has(item.slug)) return false;
    seenPresetSlugs.add(item.slug);
    return true;
  });
  const presetsJson = serializeInlineJson(presetMeta);

  const makeDemo = (includeAtlasBackLink) => {
    const backSlot = includeAtlasBackLink
      ? `<a class="atlas-back" href="../index.html">
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M10.5 3.5L6 8l4.5 4.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
          Taste Atlas
        </a>`
      : `<span class="atlas-back">fango-taste Demo</span>`;
    return substituteTemplate(demoTemplate, {
      __GOOGLE_FONTS_URL__: googleFontsUrl,
      __TOKENS_CSS__: sanitizeStyleText(tokensCss),
      __COMPONENTS_CSS__: sanitizeStyleText(componentsCss),
      __PRESETS_JSON__: presetsJson,
      __ATLAS_BACK_SLOT__: backSlot
    });
  };

  fs.writeFileSync(path.join(skillRoot, 'templates/podcast-example.html'), makeDemo(false));
  if (hasAtlas) {
    fs.mkdirSync(path.join(atlasDir, 'example'), { recursive: true });
    fs.writeFileSync(path.join(atlasDir, 'example/podcast.html'), makeDemo(true));
  }

  if (hasAtlas && fs.existsSync(showcaseTplPath)) {
    const showcaseTemplate = fs.readFileSync(showcaseTplPath, 'utf8');
    const safeMotionJs = motionJs.replace(/<\/script/gi, '<\\/script');
    const showcaseHtml = substituteTemplate(showcaseTemplate, {
      __GOOGLE_FONTS_URL__: googleFontsUrl,
      __TOKENS_CSS__: sanitizeStyleText(tokensCss),
      __SURFACES_CSS__: sanitizeStyleText(surfacesCss),
      __COMPONENTS_CSS__: sanitizeStyleText(componentsCss),
      __MOTION_JS__: safeMotionJs,
      __PRESETS_JSON__: presetsJson
    });
    fs.writeFileSync(path.join(atlasDir, 'showcase.html'), showcaseHtml);
  }

  return { siteCount: sitePresets.length, hasAtlas };
}

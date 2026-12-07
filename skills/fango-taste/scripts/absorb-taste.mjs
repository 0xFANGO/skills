#!/usr/bin/env node
/**
 * fango-taste Absorb CLI ("吸收" 引擎)
 *
 * Turn any inspiring website URL into a standalone reusable template inside
 * fango-taste AND publish it automatically to the online Fango Taste Atlas,
 * its own 1:1 pan/zoom canvas, and the live Podcast Demo.
 *
 * Commands:
 *   node skills/fango-taste/scripts/absorb-taste.mjs list
 *   node skills/fango-taste/scripts/absorb-taste.mjs sync
 *   node skills/fango-taste/scripts/absorb-taste.mjs probe <url> [--slug <slug>] [--out <file>]
 *   node skills/fango-taste/scripts/absorb-taste.mjs add <spec.json> [--force-canvas]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildAllArtifacts, renderGenericCanvasHtml } from './render-site-artifacts.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const skillRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(skillRoot, '../..');
const atlasDir = path.join(repoRoot, 'docs/fango-taste');
const sitesJsonPath = path.join(atlasDir, 'data/sites.json');

function slugifyUrl(rawUrl) {
  const u = new URL(rawUrl);
  return u.hostname
    .replace(/^www\./, '')
    .replace(/\.[a-z]{2,}$/i, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'custom-site';
}

function parseFlags(args) {
  const out = { _: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        out[k] = true;
      } else {
        out[k] = next;
        i++;
      }
    } else {
      out._.push(a);
    }
  }
  return out;
}

function rgbToHex(str) {
  const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!m) return null;
  const toHex = (n) => Number(n).toString(16).padStart(2, '0');
  return '#' + toHex(m[1]) + toHex(m[2]) + toHex(m[3]);
}

function tryLoadPlaywright() {
  const req = createRequire(import.meta.url);
  for (const mod of ['playwright-chromium', 'playwright']) {
    try {
      return req(mod);
    } catch {}
  }
  return null;
}

function detectChromeBinary() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ];
  return candidates.find((p) => fs.existsSync(p));
}

async function probeWithBrowser(url) {
  const pw = tryLoadPlaywright();
  if (!pw) return null;
  const executablePath = detectChromeBinary();
  const browser = await pw.chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const resp = await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await page.waitForTimeout(2500);
    const headers = resp ? resp.headers() : {};
    const measured = await page.evaluate(() => {
      const bodyCs = getComputedStyle(document.body);
      const htmlCs = getComputedStyle(document.documentElement);
      const h1 = document.querySelector('h1');
      const h1Cs = h1 ? getComputedStyle(h1) : null;
      const aBtn = document.querySelector('a, button');
      const btnCs = aBtn ? getComputedStyle(aBtn) : null;
      const bgColors = new Map();
      const nodes = Array.from(document.querySelectorAll('body, header, main, section, article, button, a')).slice(0, 120);
      for (const el of nodes) {
        const cs = getComputedStyle(el);
        for (const c of [cs.backgroundColor, cs.color]) {
          if (!c || c === 'rgba(0, 0, 0, 0)' || c === 'transparent') continue;
          bgColors.set(c, (bgColors.get(c) || 0) + 1);
        }
      }
      const googleFonts = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
        .map((l) => l.href)
        .filter((h) => h && h.includes('fonts.googleapis.com'));
      const signals = [];
      if (document.querySelector('#__next') || window.__NEXT_DATA__) signals.push({ item: 'Next.js', status: 'confirmed', evidence: 'window.__NEXT_DATA__ or #__next detected in DOM' });
      if (document.documentElement.classList.contains('lenis')) signals.push({ item: 'Lenis Smooth Scroll', status: 'confirmed', evidence: 'html.lenis class detected in live DOM' });
      if (document.querySelectorAll('canvas').length > 0) signals.push({ item: 'Canvas / WebGL Layer', status: 'confirmed', evidence: `${document.querySelectorAll('canvas').length} <canvas> element(s) measured in Chromium` });
      if (document.querySelector('meta[name="generator"][content*="Webflow"]') || document.documentElement.dataset.wfSite) {
        signals.push({ item: 'Webflow', status: 'confirmed', evidence: 'Webflow runtime attributes detected in DOM' });
      }
      return {
        title: document.title || '',
        ground: bodyCs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? bodyCs.backgroundColor : htmlCs.backgroundColor,
        ink: bodyCs.color,
        bodyFont: bodyCs.fontFamily,
        h1Font: h1Cs ? h1Cs.fontFamily : bodyCs.fontFamily,
        h1Size: h1Cs ? h1Cs.fontSize : '48px',
        btnBg: btnCs ? btnCs.backgroundColor : '',
        btnRadius: btnCs ? btnCs.borderRadius : '10px',
        topColors: [...bgColors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c]) => c),
        googleFonts,
        signals
      };
    });
    if (headers['x-vercel-id'] || /vercel/i.test(headers.server || '')) {
      measured.signals.unshift({ item: 'Vercel Hosting', status: 'confirmed', evidence: `HTTP header server=${headers.server || 'vercel'}` });
    }
    return measured;
  } finally {
    await browser.close();
  }
}

async function probeWithFetch(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 fango-taste-probe' } });
  const html = await res.text();
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const gfMatches = [...html.matchAll(/https:\/\/fonts\.googleapis\.com\/css2\?[^"'<>]+/g)].map((m) => m[0]);
  const hexMatches = [...new Set([...html.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toLowerCase()))].slice(0, 6);
  const signals = [];
  if (res.headers.get('x-vercel-id') || /vercel/i.test(res.headers.get('server') || '')) {
    signals.push({ item: 'Vercel Hosting', status: 'confirmed', evidence: 'Vercel response header detected' });
  }
  if (html.includes('__NEXT_DATA__') || html.includes('/_next/')) {
    signals.push({ item: 'Next.js', status: 'confirmed', evidence: '/_next/ assets detected in HTML' });
  }
  if (!signals.length) {
    signals.push({ item: 'Static / Custom Web App', status: 'inferred', evidence: 'Measured via HTTP HTML fetch (run with Playwright Chromium for full computed-style probe)' });
  }
  return {
    title: titleMatch ? titleMatch[1].trim() : new URL(url).hostname,
    ground: hexMatches[0] || '#141416',
    ink: hexMatches[1] || '#f4f4f0',
    bodyFont: 'Plus Jakarta Sans',
    h1Font: 'Instrument Serif',
    btnBg: hexMatches[2] || '#0b41c2',
    btnRadius: '10px',
    topColors: hexMatches,
    googleFonts: gfMatches,
    signals
  };
}

async function cmdProbe(args) {
  const flags = parseFlags(args);
  const url = flags._[0];
  if (!url || !url.startsWith('https://')) {
    console.error('Usage: absorb-taste.mjs probe https://example.com [--slug <slug>] [--out <file>]');
    process.exit(1);
  }
  const slug = (flags.slug || slugifyUrl(url)).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const displayUrl = new URL(url).hostname.replace(/^www\./, '');

  let measured = null;
  let method = 'playwright-chromium';
  try {
    measured = await probeWithBrowser(url);
  } catch (err) {
    console.warn('Browser probe unavailable, falling back to HTTP probe:', err.message);
  }
  if (!measured) {
    method = 'http-fetch';
    measured = await probeWithFetch(url);
  }

  const groundHex = rgbToHex(measured.ground) || (String(measured.ground).startsWith('#') ? measured.ground : '#141416');
  const inkHex = rgbToHex(measured.ink) || (String(measured.ink).startsWith('#') ? measured.ink : '#f4f4f0');
  const hexPool = [...new Set([
    groundHex,
    ...measured.topColors.map((c) => rgbToHex(c) || (String(c).startsWith('#') ? c : null)).filter(Boolean),
    inkHex
  ])];
  const surfaceHex = hexPool.find((c) => c !== groundHex && c !== inkHex) || '#222226';
  const accentHex = hexPool.find((c) => c !== groundHex && c !== surfaceHex && c !== inkHex) || '#0b41c2';

  const draft = {
    slug,
    name: (measured.title || displayUrl).split(/[|\-–—]/)[0].trim().slice(0, 36) || displayUrl,
    author: displayUrl,
    url,
    displayUrl,
    provenance: {
      category: 'absorbed',
      label: 'Absorbed',
      labelZh: '吸收沉淀',
      note: `Absorbed via fango-taste probe (${method}) on ${new Date().toISOString().slice(0, 10)}.`
    },
    mood: ['editorial'],
    theme: 'custom',
    archetype: 'Curated Aesthetic System (Refine Title)',
    archetypeZh: '待润色审美原型',
    feels: 'Distill 1-sentence atmosphere after reviewing live palette, typography, and motion.',
    feelsZh: '结合实测色板、字阶与交互，提炼一句中文氛围总结。',
    defaultDecision: 'keep',
    palette: [
      { hex: groundHex, share: 52, role: 'ground', where: 'primary page canvas' },
      { hex: surfaceHex, share: 22, role: 'surface', where: 'secondary cards & containers' },
      { hex: inkHex, share: 18, role: 'ink', where: 'primary display & body copy' },
      { hex: accentHex, share: 8, role: 'accent', where: 'primary CTA & active focus states' }
    ],
    fonts: {
      display: 'Instrument Serif',
      sans: 'Plus Jakarta Sans',
      mono: 'JetBrains Mono',
      googleFontsHref: measured.googleFonts[0] || 'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
      swaps: `Measured display "${measured.h1Font}" / body "${measured.bodyFont}" -> replace any commercial face with open-license Google Fonts.`
    },
    rules: [
      `Anchor ≥70% of the viewport in ${groundHex} ground and ${surfaceHex} surfaces with ${inkHex} primary ink`,
      `Reserve ${accentHex} strictly for high-intent interactive accents (≤8% visual area)`,
      'Maintain a single consistent corner radius and clear display-to-body contrast ratio',
      'Provide visible :focus-visible rings and prefers-reduced-motion degradation on every control'
    ],
    avoid: 'mixing unrelated accent colors, copying source brand logos or screenshots, shipping unlicensed fonts',
    techStack: measured.signals.length ? measured.signals : [
      { item: 'Web Runtime', status: 'inferred', evidence: `Measured via ${method}` }
    ],
    interaction: {
      name: 'Signature Micro-Interaction (Refine After Inspection)',
      nameZh: '待补充签名微交互',
      trigger: 'Hover or keyboard focus on primary interactive cards/buttons',
      stateChange: 'Subtle elevation and hairline border emphasis with zero layout shift',
      feedback: 'Fast 180ms cubic-bezier(0.16, 1, 0.3, 1) transform and border color transition',
      timing: '180ms cubic-bezier(0.16, 1, 0.3, 1)',
      mobileAndReducedMotion: 'Touch targets ≥44px on mobile; prefers-reduced-motion removes transforms.',
      reuseRecipe: 'Bind transform and border-color transitions to --taste-dur and --taste-ease tokens.'
    },
    tokens: {
      '--taste-ground': groundHex,
      '--taste-surface': surfaceHex,
      '--taste-surface-alt': surfaceHex,
      '--taste-ink': inkHex,
      '--taste-ink-soft': 'rgba(127, 127, 127, 0.78)',
      '--taste-accent': accentHex,
      '--taste-accent-ink': groundHex,
      '--taste-accent-2': accentHex,
      '--taste-line': 'rgba(127, 127, 127, 0.22)',
      '--taste-display': "'Instrument Serif', Georgia, serif",
      '--taste-sans': "'Plus Jakarta Sans', system-ui, sans-serif",
      '--taste-mono': "'JetBrains Mono', ui-monospace, monospace",
      '--taste-radius': measured.btnRadius || '10px',
      '--taste-btn-radius': measured.btnRadius || '10px',
      '--taste-ease': 'cubic-bezier(0.16, 1, 0.3, 1)',
      '--taste-dur': '200ms',
      '--taste-shadow': '0 14px 32px rgba(0, 0, 0, 0.22)'
    }
  };

  const outJson = JSON.stringify(draft, null, 2) + '\n';
  if (flags.out) {
    fs.writeFileSync(flags.out, outJson);
    console.log(`Probed ${url} (${method}) -> wrote draft spec to ${flags.out}`);
  } else {
    process.stdout.write(outJson);
  }
}

function validateSpec(site) {
  const errs = [];
  if (!site || typeof site !== 'object') errs.push('Spec must be a JSON object');
  if (!/^[a-z0-9-]+$/.test(site.slug || '')) errs.push('Invalid slug (use lowercase kebab-case)');
  if (!String(site.url || '').startsWith('https://')) errs.push('url must start with https://');
  if (!site.name) errs.push('Missing name');
  const sum = (site.palette || []).reduce((a, p) => a + Number(p.share || 0), 0);
  if (sum !== 100) errs.push(`Palette shares must sum to 100 (got ${sum})`);
  if (!Array.isArray(site.rules) || site.rules.length < 4) errs.push('Provide at least 4 executable rules');
  if (!site.interaction || !site.interaction.trigger || !site.interaction.timing || !site.interaction.reuseRecipe) {
    errs.push('Incomplete interaction object (requires trigger, timing, reuseRecipe)');
  }
  if (errs.length) {
    console.error('Invalid site spec:\n  - ' + errs.join('\n  - '));
    process.exit(1);
  }
}

function cmdAdd(args) {
  const flags = parseFlags(args);
  const specPath = flags._[0];
  if (!specPath || !fs.existsSync(specPath)) {
    console.error('Usage: absorb-taste.mjs add <spec.json> [--force-canvas]');
    process.exit(1);
  }
  const site = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  validateSpec(site);

  const data = JSON.parse(fs.readFileSync(sitesJsonPath, 'utf8'));
  const existingIdx = data.sites.findIndex((s) => s.slug === site.slug);
  const dupUrl = data.sites.find((s, i) => s.url === site.url && i !== existingIdx);
  if (dupUrl) {
    console.error(`URL ${site.url} already exists under slug "${dupUrl.slug}".`);
    process.exit(1);
  }

  if (existingIdx >= 0) {
    data.sites[existingIdx] = site;
  } else {
    data.sites.push(site);
  }
  data.capturedAt = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(sitesJsonPath, JSON.stringify(data, null, 2) + '\n');

  // Generate 7-specimen 1:1 canvas if missing or --force-canvas
  const canvasDir = path.join(atlasDir, 'taste', site.slug);
  const canvasPath = path.join(canvasDir, 'index.html');
  if (flags['force-canvas'] || !fs.existsSync(canvasPath)) {
    fs.mkdirSync(canvasDir, { recursive: true });
    fs.writeFileSync(canvasPath, renderGenericCanvasHtml(site, data.capturedAt));
    console.log(`Generated 1:1 canvas: docs/fango-taste/taste/${site.slug}/index.html`);
  }

  // Rebuild standalone preset CSS, tokens.css, online Taste Atlas, and Podcast Demo
  const res = buildAllArtifacts({ repoRoot, skillRoot });
  console.log(`Absorbed "${site.name}" (${site.slug}):`);
  console.log(`  - Standalone template: skills/fango-taste/templates/presets/${site.slug}.css`);
  console.log(`  - Combined tokens:     skills/fango-taste/templates/tokens.css`);
  console.log(`  - Pan/zoom canvas:     docs/fango-taste/taste/${site.slug}/index.html`);
  console.log(`  - Online Atlas & Demo: docs/fango-taste/index.html + example/podcast.html (${res.siteCount} sites total)`);
}

function cmdSync() {
  const res = buildAllArtifacts({ repoRoot, skillRoot });
  console.log(`Synced ${res.siteCount} sites -> standalone presets, tokens.css, Taste Atlas, and Podcast Demo.`);
}

function cmdList() {
  const data = JSON.parse(fs.readFileSync(sitesJsonPath, 'utf8'));
  for (const s of data.sites) {
    console.log(`${s.slug.padEnd(18)} | ${s.provenance.label.padEnd(14)} | ${s.url.padEnd(34)} | templates/presets/${s.slug}.css`);
  }
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'probe') {
  await cmdProbe(rest);
} else if (cmd === 'add') {
  cmdAdd(rest);
} else if (cmd === 'sync') {
  cmdSync();
} else if (cmd === 'list') {
  cmdList();
} else {
  console.log(`fango-taste Absorb CLI

Usage:
  node skills/fango-taste/scripts/absorb-taste.mjs list
  node skills/fango-taste/scripts/absorb-taste.mjs sync
  node skills/fango-taste/scripts/absorb-taste.mjs probe <https://url> [--slug <slug>] [--out <file>]
  node skills/fango-taste/scripts/absorb-taste.mjs add <spec.json> [--force-canvas]`);
}

#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { serializeInlineJson, substituteTemplate } from './render-site-artifacts.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const skillRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(skillRoot, '../..');

const errors = [];
const assert = (cond, msg) => {
  if (!cond) errors.push(msg);
};

// 1. Required skill files
const requiredSkillFiles = [
  'SKILL.md',
  'agents/openai.yaml',
  'references/taste-rules.md',
  'references/interactions.md',
  'references/tokens-and-components.md',
  'references/absorb-workflow.md',
  'scripts/absorb-taste.mjs',
  'scripts/render-site-artifacts.mjs',
  'templates/atlas.template.html',
  'templates/demo.template.html',
  'templates/tokens.css',
  'templates/components.css',
  'templates/podcast-example.html'
];

for (const rel of requiredSkillFiles) {
  const full = path.join(skillRoot, rel);
  assert(fs.existsSync(full), `Missing required skill file: ${rel}`);
  if (fs.existsSync(full)) {
    assert(fs.statSync(full).size > 0, `Empty skill file: ${rel}`);
  }
}

// 2. SKILL.md frontmatter & line count
const skillMdPath = path.join(skillRoot, 'SKILL.md');
if (fs.existsSync(skillMdPath)) {
  const skillMd = fs.readFileSync(skillMdPath, 'utf8');
  const lines = skillMd.split(/\r?\n/).length;
  assert(lines < 500, `SKILL.md exceeds 500 lines (${lines})`);
  assert(/^---\r?\n[\s\S]*?name:\s*fango-taste\b[\s\S]*?\r?\n---/.test(skillMd), 'SKILL.md missing valid frontmatter name: fango-taste');
}

// 3. tokens.css preset check
const tokensCss = fs.readFileSync(path.join(skillRoot, 'templates/tokens.css'), 'utf8');
assert(tokensCss.includes('[data-taste="fango-default"]'), 'templates/tokens.css missing [data-taste="fango-default"]');

// 4. Renderer safety regression test ($& substitution & </script> inline JSON escaping)
const specialPayload = { name: 'Studio $& Co </script>', slug: 'dollar-test' };
const subbed = substituteTemplate('<script>const X = __EMBEDDED_JSON__;</script>', {
  __EMBEDDED_JSON__: serializeInlineJson(specialPayload)
});
assert(subbed.includes('Studio $& Co \\u003c/script\\u003e'), 'substituteTemplate or serializeInlineJson mishandled $& or </script>');
assert(!subbed.includes('__EMBEDDED_JSON__'), 'substituteTemplate left placeholder unreplaced');

// 5. Atlas template helper smoke tests (shellSingleQuote apostrophe round-trip & 11th-site generic stage)
const atlasTplPath = path.join(skillRoot, 'templates/atlas.template.html');
if (fs.existsSync(atlasTplPath)) {
  const tpl = fs.readFileSync(atlasTplPath, 'utf8');
  const scriptMatch = tpl.match(/<script>([\s\S]*?)<\/script>/);
  assert(Boolean(scriptMatch), 'atlas.template.html missing inline <script>');
  if (scriptMatch) {
    const js = scriptMatch[1];
    const fnBlock = [
      js.match(/function escHtml\([\s\S]*?\n    \}/)?.[0],
      js.match(/function shellSingleQuote\([\s\S]*?\n    \}/)?.[0],
      js.match(/function safeCssVal\([\s\S]*?\n    \}/)?.[0],
      js.match(/function safeHexColor\([\s\S]*?\n    \}/)?.[0],
      js.match(/function pickContrastInk\([\s\S]*?\n    \}/)?.[0],
      js.match(/function renderMiniStage\([\s\S]*?\n    \}/)?.[0],
      js.match(/function renderDetailStage\([\s\S]*?\n    \}/)?.[0]
    ].filter(Boolean).join('\n');
    const ctx = vm.createContext({});
    vm.runInContext(fnBlock, ctx);

    // Apostrophe quoting round-trip
    assert(typeof ctx.shellSingleQuote === 'function', 'shellSingleQuote helper missing in atlas.template.html');
    if (typeof ctx.shellSingleQuote === 'function') {
      const sampleUrl = "https://example.com/O'Brien";
      const quoted = ctx.shellSingleQuote(sampleUrl);
      const roundTripped = execFileSync('/bin/sh', ['-c', `printf %s ${quoted}`], { encoding: 'utf8' });
      assert(roundTripped === sampleUrl, `shellSingleQuote round-trip failed: got "${roundTripped}" from ${quoted}`);
    }

    // 11th-site generic card smoke test
    assert(typeof ctx.renderMiniStage === 'function', 'renderMiniStage helper missing in atlas.template.html');
    if (typeof ctx.renderMiniStage === 'function') {
      const syntheticSite = {
        slug: 'eleventh-site',
        name: 'Studio $& Co',
        displayUrl: 'studio.example',
        archetype: 'Minimalist Monograph',
        palette: [{ hex: '#141416', share: 60 }, { hex: '#f4f4f0', share: 30 }, { hex: '#fc4109', share: 10 }],
        tokens: { '--taste-ground': '#141416', '--taste-surface': '#1f1f24', '--taste-ink': '#f4f4f0', '--taste-accent': '#fc4109' }
      };
      try {
        const rendered = ctx.renderMiniStage(syntheticSite);
        assert(typeof rendered === 'string' && rendered.includes('Studio $&amp; Co'), 'Generic renderMiniStage failed for 11th site');
        const detailRendered = ctx.renderDetailStage(syntheticSite);
        assert(typeof detailRendered === 'string' && detailRendered.includes('Studio $&amp; Co'), 'Generic renderDetailStage failed for 11th site');
      } catch (err) {
        errors.push(`Generic renderMiniStage threw on 11th site: ${err.message}`);
      }
    }
  }
}

// 6. Repository Atlas & Canvas checks (when running inside 0xFANGO/skills repo)
const atlasDir = path.join(repoRoot, 'docs/fango-taste');
const sitesJsonPath = path.join(atlasDir, 'data/sites.json');
if (fs.existsSync(sitesJsonPath)) {
  const data = JSON.parse(fs.readFileSync(sitesJsonPath, 'utf8'));
  assert(Array.isArray(data.sites) && data.sites.length >= 10, `Expected >= 10 sites in sites.json, got ${data.sites?.length}`);

  const seenSlugs = new Set();
  const seenUrls = new Set();

  for (const s of data.sites || []) {
    assert(typeof s.slug === 'string' && /^[a-z0-9-]+$/.test(s.slug), `Invalid slug: ${s.slug}`);
    assert(!seenSlugs.has(s.slug), `Duplicate slug: ${s.slug}`);
    seenSlugs.add(s.slug);

    assert(typeof s.url === 'string' && s.url.startsWith('https://'), `Invalid URL for ${s.slug}: ${s.url}`);
    assert(!seenUrls.has(s.url), `Duplicate URL for ${s.slug}: ${s.url}`);
    seenUrls.add(s.url);

    assert(!('defaultDecision' in s), `Obsolete defaultDecision field present on ${s.slug}`);

    assert(tokensCss.includes(`[data-taste="${s.slug}"]`), `templates/tokens.css missing [data-taste="${s.slug}"]`);
    const standalonePreset = path.join(skillRoot, 'templates/presets', `${s.slug}.css`);
    assert(fs.existsSync(standalonePreset), `Missing standalone preset template: templates/presets/${s.slug}.css`);

    const paletteSum = (s.palette || []).reduce((acc, p) => acc + Number(p.share || 0), 0);
    assert(paletteSum === 100, `Palette shares for ${s.slug} sum to ${paletteSum}, expected 100`);

    assert(Array.isArray(s.rules) && s.rules.length >= 4, `Expected >= 4 rules for ${s.slug}`);
    assert(typeof s.avoid === 'string' && s.avoid.length > 10, `Missing avoid guidance for ${s.slug}`);
    assert(s.interaction && s.interaction.trigger && s.interaction.timing && s.interaction.reuseRecipe, `Incomplete interaction dissection for ${s.slug}`);
    assert(
      s.craft &&
        typeof s.craft.motionEngine === 'string' &&
        s.craft.motionEngine.length > 3 &&
        typeof s.craft.visualLayers === 'string' &&
        s.craft.visualLayers.length > 10 &&
        typeof s.craft.stateMachine === 'string' &&
        s.craft.stateMachine.length > 10 &&
        typeof s.craft.recreationRecipe === 'string' &&
        s.craft.recreationRecipe.length > 10 &&
        typeof s.craft.evidence === 'string' &&
        s.craft.evidence.length > 10 &&
        typeof s.craft.boundaries === 'string' &&
        s.craft.boundaries.length > 10,
      `Incomplete REA craft dissection for ${s.slug}`
    );

    for (const st of s.techStack || []) {
      assert(['confirmed', 'inferred', 'unknown'].includes(st.status), `Invalid techStack status "${st.status}" for ${s.slug}`);
    }

    const canvasPath = path.join(atlasDir, 'taste', s.slug, 'index.html');
    assert(fs.existsSync(canvasPath), `Missing canvas HTML for ${s.slug}: docs/fango-taste/taste/${s.slug}/index.html`);
    if (fs.existsSync(canvasPath)) {
      const html = fs.readFileSync(canvasPath, 'utf8');
      assert(html.includes('<!--') && html.includes('TASTE ·'), `Canvas missing TASTE header comment for ${s.slug}`);
      assert(html.includes(':root'), `Canvas missing :root tokens for ${s.slug}`);
      assert(html.includes('../canvas.js'), `Canvas missing ../canvas.js script reference for ${s.slug}`);
    }
  }

  // Verify Atlas & Demo artifacts exist, have valid JS, and contain zero removed legacy UI copy
  const forbiddenUiTerms = ['并排对比', '我的筛选', 'My Filter', 'Weaken', 'Compare', '播客实测', 'Podcast Demo', '编辑叙事', '触感材质', '实验交互', '动态视觉'];
  for (const rel of ['index.html', 'taste/canvas.js', 'example/podcast.html']) {
    const full = path.join(atlasDir, rel);
    assert(fs.existsSync(full), `Missing Atlas artifact: docs/fango-taste/${rel}`);
    if (fs.existsSync(full) && rel.endsWith('.html')) {
      const html = fs.readFileSync(full, 'utf8');
      for (const term of forbiddenUiTerms) {
        assert(!html.includes(term), `Removed legacy term "${term}" found in docs/fango-taste/${rel}`);
      }
      assert(!/\b(Keep|Drop)\b/.test(html), `Removed Keep/Drop label found in docs/fango-taste/${rel}`);
      assert(!/\bREA\b/i.test(html), `Internal tool acronym REA leaked into docs/fango-taste/${rel}`);
      const m = html.match(/<script>([\s\S]*)<\/script>/);
      if (m) {
        try {
          new Function(m[1]);
        } catch (err) {
          errors.push(`JavaScript syntax error in docs/fango-taste/${rel}: ${err.message}`);
        }
      }
    }
  }
}

// 7. Public boundary hygiene check (no local machine paths)
const localPathPattern = /(\/Users\/[A-Za-z0-9._-]+\/|C:\\Users\\[A-Za-z0-9._-]+\\)/;
function scanDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanDir(full);
    } else if (/\.(md|html|css|js|mjs|json|yaml|yml)$/i.test(entry.name)) {
      if (full === __filename) continue;
      const text = fs.readFileSync(full, 'utf8');
      const m = text.match(localPathPattern);
      if (m) {
        errors.push(`Local filesystem path "${m[0]}" found in ${path.relative(repoRoot, full)}`);
      }
    }
  }
}
scanDir(skillRoot);
if (fs.existsSync(atlasDir)) scanDir(atlasDir);

if (errors.length) {
  console.error('fango-taste validation failed:');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log('fango-taste validation passed.');

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { punctWeight, joinTokens, splitLines, warpWordsBySilences, extractWhisperTokens } from './transcribe.mjs';
import { packageHtml } from './html-source.mjs';
import { resolveZones, boxesOverlapRatio } from './render.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const TEMPLATE = readFileSync(resolve(HERE, '../templates/b-roll.html'), 'utf8');

test('Chinese & English punctuation weights and token joining', () => {
  assert.equal(punctWeight('地方了。'), 1.0);
  assert.equal(punctWeight('乱改？'), 1.0);
  assert.equal(punctWeight('其实，'), 0.6);
  assert.equal(punctWeight('Mr.'), 0);
  assert.equal(joinTokens(['规矩', '放错', '地方了。']), '规矩放错地方了。');
  assert.equal(joinTokens(['放进', 'AGENTS.md', '文件里。']), '放进 AGENTS.md 文件里。');
});

test('splitLines splits on Chinese sentence endings and long pauses', () => {
  const words = [
    { text: '规矩', start: 0.2, end: 0.5 },
    { text: '放错', start: 0.5, end: 0.8 },
    { text: '地方了。', start: 0.8, end: 1.2 },
    { text: '直接', start: 1.4, end: 1.7 },
    { text: '写进', start: 1.7, end: 2.0 },
    { text: '根目录', start: 3.3, end: 3.8 },
  ];
  const lines = splitLines(words, { pauseGap: 1.0 });
  assert.equal(lines.length, 3);
  assert.equal(lines[0].text, '规矩放错地方了。');
  assert.equal(lines[1].text, '直接写进');
  assert.equal(lines[2].text, '根目录');
});

test('warpWordsBySilences preserves monotonicity across detected pauses', () => {
  const words = [
    { text: '第一句。', start: 0.0, end: 1.4 },
    { text: '第二句。', start: 1.4, end: 3.0 },
  ];
  const quiet = [[1.1, 1.6]];
  const warped = warpWordsBySilences(words, quiet, 3.2);
  assert.equal(warped.length, 2);
  assert.ok(warped[0].end <= 1.15, `expected first word before pause, got ${warped[0].end}`);
  assert.ok(warped[1].start >= 1.55, `expected second word after pause, got ${warped[1].start}`);
});

test('resolveZones applies 9:16 portrait defaults and 16:9 face-only defaults', () => {
  const portrait = resolveZones(null, null, 1080, 1920);
  assert.ok(portrait.face && portrait.subtitle && portrait.rail);
  assert.deepEqual(portrait.subtitle, [0, 0.72, 1, 1]);
  assert.deepEqual(portrait.rail, [0.84, 0.42, 1, 0.88]);

  const landscape = resolveZones(null, null, 1920, 1080);
  assert.ok(landscape.face);
  assert.equal(landscape.subtitle, undefined);
  assert.equal(landscape.rail, undefined);
});

test('boxesOverlapRatio flags colliding text boxes and ignores separated boxes', () => {
  assert.equal(boxesOverlapRatio([0, 0, 100, 40], [110, 0, 200, 40]), 0);
  assert.ok(boxesOverlapRatio([0, 0, 100, 40], [50, 10, 150, 40]) > 0.3);
});

test('template enforces dual-clock visual lead and audioNow gating', () => {
  assert.match(TEMPLATE, /const VISUAL_LEAD_FRAMES = 6;/);
  assert.match(TEMPLATE, /const t = \(frame \+ VISUAL_LEAD_FRAMES\) \/ FPS;/);
  assert.match(TEMPLATE, /audioNow: frame \/ FPS/);
  assert.match(TEMPLATE, /s\.audioNow >= \(said \?\? s\.from\)/);
  assert.match(TEMPLATE, /function screenshotFocus\(/);
  assert.match(TEMPLATE, /function overlayCard\(/);
});

test('extractWhisperTokens handles Chinese per-char tokens, punctuation attachment, and Latin BPE glue', () => {
  const words = extractWhisperTokens([{
    tokens: [
      { text: '[_BEG_]', offsets: { from: 0, to: 0 } },
      { text: '写进', offsets: { from: 100, to: 400 } },
      { text: ' AGENTS', offsets: { from: 420, to: 700 } },
      { text: '.md', offsets: { from: 700, to: 900 } },
      { text: '。', offsets: { from: 900, to: 950 } },
    ],
  }]);
  assert.equal(words.length, 2);
  assert.equal(words[0].text, '写进');
  assert.equal(words[1].text, 'AGENTS.md。');
  assert.equal(words[1].start, 0.42);
  assert.equal(words[1].end, 0.95);
});

test('portable HyperFrames source preserves sibling assets and font subsets needed at later seeks', t => {
  const tmp = mkdtempSync(join(tmpdir(), 'fango-source-test-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const root = join(tmp, 'repo');
  const input = join(root, 'pages', '示例.html');
  const css = join(root, 'fonts', 'text.css');
  const font = join(root, 'fonts', '第二组.woff2');
  const avatar = join(root, 'images', '头像.png');
  for (const path of [input, css, avatar]) mkdirSync(dirname(path), { recursive: true });
  writeFileSync(input, '<html><head><link href="/fonts/text.css"></head><body></body></html>');
  writeFileSync(css, '@font-face { src:url("./第二组.woff2") }');
  writeFileSync(font, 'font');
  writeFileSync(avatar, 'image');
  const projectDir = join(tmp, 'project');
  const src = packageHtml({
    file: input, root, projectDir, query: { ratio: '9x16' }, data: { avatar: '/images/头像.png', title: '</script>' },
    files: new Set([input, css, avatar]),
  });

  assert.equal(src, 'source/pages/' + encodeURIComponent('示例.html') + '?ratio=9x16');
  assert.equal(readFileSync(join(projectDir, 'source/fonts/第二组.woff2'), 'utf8'), 'font');
  const html = readFileSync(join(projectDir, 'source/pages/示例.html'), 'utf8');
  assert.ok(html.includes('href="../fonts/text.css"'));
  assert.ok(html.includes('"avatar":"../images/头像.png"'));
  assert.ok(html.includes('"title":"\\u003c/script>"'));
});

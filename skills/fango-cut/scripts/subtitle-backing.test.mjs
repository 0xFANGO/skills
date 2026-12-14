import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-chromium';
import { loadPreset, renderSubtitleLayer, resolveSubtitlePreset, subtitleYRatioForCue } from './subtitles.mjs';

const preset = loadPreset('s3-contrast');

test('contrast preset keeps white on charcoal legible over white and clears the portrait footer', () => {
  const rgb = hex => hex.slice(1).match(/../g).map(c => parseInt(c, 16) / 255);
  const luminance = channels => channels.slice(0, 3).reduce((sum, c, i) =>
    sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), 0);
  const bg = rgb(preset.backingColor);
  const lightest = bg.map(c => c * bg[3] + 1 - bg[3]);
  assert.ok((luminance(rgb(preset.color)) + 0.05) / (luminance(lightest) + 0.05) >= 4.5);
  assert.equal(preset.onLight, undefined);
  assert.ok(resolveSubtitlePreset(preset, { width: 1920, height: 1080 }).yRatio > 0.8);
  assert.equal(loadPreset().backingColor, undefined);
  const scene = { from: 0, to: 2, template: 'splitStage', ratio: 'screen-heavy' };
  const y = subtitleYRatioForCue([scene], { start: 0, end: 1 }, preset.yRatio);
  const size = Math.round(1080 * preset.fontSizeRatio);
  assert.ok(Math.round(y * 1920) + size * (2 * 1.32 + 0.30) <= 1320);
});

test('stage fits the backing to text, avoids left PiP and hides it between cues', async t => {
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  await page.goto(new URL('../templates/editorial-stage.html', import.meta.url).href);
  const result = await page.evaluate(async subtitlePreset => {
    document.body.style.margin = '0';
    await window.initStage({
      themeJson: {}, scenesJs: 'export function listTemplates() { return []; }',
      episode: { scenes: [{ from: 0, to: 2, mode: 'broll-pip', pip: 'left' }] },
      subtitlePreset,
    });
    const box = () => document.querySelector('#preview-sub > .backing').getBoundingClientRect();
    window.seek(0, { subtitleHtml: 'AI', isLight: true });
    const short = box();
    window.seek(1, { subtitleHtml: 'A'.repeat(30) });
    const long = box();
    window.seek(1.5, { hideSubtitle: true, subtitleHtml: 'AI' });
    return { short: short.width, long: long.width, left: long.left, right: long.right, hidden: !box().width };
  }, preset);
  assert.ok(result.short > 0 && result.short < result.long);
  assert.ok(result.left >= 400 && result.right <= 907);
  assert.ok(result.hidden);
});

test('rendered alpha has a fitted translucent backing only while the cue is active', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'caption-backing-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const outPath = join(dir, 'cue.mov');
  const width = 360, height = 640;
  await renderSubtitleLayer({
    outPath, width, height, fps: 4, duration: 1, preset,
    cues: [{ start: 0.25, end: 0.75, text: 'AI' }],
    scenes: [{ from: 0, to: 1, mode: 'broll-full', lightBg: true }],
  });
  const alpha = execFileSync('ffmpeg', [
    '-v', 'error', '-i', outPath, '-vf', 'alphaextract,format=gray', '-f', 'rawvideo', '-',
  ]);
  const size = width * height;
  assert.equal(alpha.length, 4 * size);
  assert.ok(alpha.subarray(0, size).every(a => a < 8));
  const mask = alpha.subarray(size, 2 * size);
  assert.ok(mask.filter(a => a > 210 && a < 238).length > 160);
  const y = Math.round(height * preset.yRatio) + 5;
  assert.ok(mask[y * width + 171] > 200);
  assert.equal(mask[y * width + 80], 0);
  assert.ok(alpha.subarray(3 * size).every(a => a < 8));
});

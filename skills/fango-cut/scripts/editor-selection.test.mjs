import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-chromium';
import { startEditor } from './editor-server.mjs';

test('list, track and picture select the same painted occurrence across cuts', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'fango-layer-selection-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const episode = join(dir, 'episode.json');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=96x160:r=12',
    '-t', '5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', join(dir, 'camera.mp4')]);
  await writeFile(join(dir, 'art.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="140"><rect width="240" height="140" fill="gold"/></svg>');
  const bed = join(dir, 'music.wav');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=180', '-t', '2', bed]);
  await writeFile(join(dir, 'catalog.json'), JSON.stringify({ bgm: [], sfx: [] }));
  await writeFile(episode, JSON.stringify({
    video: 'camera.mp4', duration: 5, fps: 12, sticker: false, avatar: false,
    audio: { libraryDir: '.', bgm: './music.wav', bgmLicense: 'CC0-1.0',
      bgmSha256: createHash('sha256').update(await readFile(bed)).digest('hex'), sfx: false,
      bgmEnterAt: 0.25, muteRanges: [{ from: 0.75, to: 2.5 }] },
    scenes: [[0, 2], [2, 5]].map(([from, to], i) => ({
      id: 'S' + i, from, to, template: 'splitStage', mode: 'speaker', image: 'art.svg',
    })),
    subtitleCues: [{ start: 0.2, end: 1, text: 'First' }, { start: 1, end: 2, text: 'Cut', omitted: true },
      { start: 2.25, end: 4.5, text: 'Second' }],
  }));
  const preview = join(dir, 'prepared.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=96x160:r=12',
    '-f', 'lavfi', '-i', 'sine=frequency=300', '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', preview]);
  const server = await startEditor(episode, { previewPath: preview });
  t.after(() => server.close());
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 1100, height: 840 } });
  page.setDefaultTimeout(8000);
  const errors = [], writes = [];
  page.on('pageerror', error => errors.push(error.stack));
  page.on('request', request => { if (request.method() !== 'GET') writes.push(request.method()); });
  await page.goto(server.url);
  const stage = page.frameLocator('#liveStage');
  const row = key => page.locator('#layerList article[data-layer="' + key + '"]');
  const bar = key => page.locator('#layerTracks button[data-layer="' + key + '"]');

  async function selected(key) {
    await page.waitForFunction(() => {
      const video = document.querySelector('#video');
      return video.readyState >= 2 && !video.seeking;
    });
    await row(key).locator('.sentence-text[aria-pressed=true]').waitFor();
    assert.ok(await bar(key).evaluate(node => node.classList.contains('selected')));
    await stage.locator('[data-selected-layer][data-layer="' + key + '"]').waitFor();
  }
  // Capture the actual text position in the editable composition. The same
  // point must open that cue when the prepared movie is on screen after reload.
  await row('subtitle:0').locator('time').click();
  await selected('subtitle:0');
  const firstText = await stage.locator('[data-selected-layer]').boundingBox();
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#video').currentSrc.includes('/api/jobs/') &&
    !!document.querySelector('#liveStage').contentDocument.getElementById('editor-selection-style'));
  await page.locator('#seek').evaluate(input => { input.value = '0.4'; input.dispatchEvent(new Event('input')); });
  await page.waitForFunction(() => !document.querySelector('#video').seeking && document.querySelector('#video').currentTime > 0.3);
  await page.mouse.click(firstText.x + firstText.width / 2, firstText.y + firstText.height / 2);
  await selected('subtitle:0');

  // Metadata and the surrounding row are clickable, not just the title button.
  await row('subtitle:2').locator('time').click();
  await selected('subtitle:2');
  assert.equal(await page.locator('#now').innerText(), '00:01.25');
  assert.equal(await page.locator('#video').evaluate(v => v.currentTime), 2.25);

  // The same file appears twice. A track selection addresses the second occurrence.
  await bar('image:1:image').click();
  await selected('image:1:image');
  const verifyCanvasClick = async (key, method) => {
    const box = await stage.locator('[data-layer="' + key + '"]').boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    if (method === 'touch') await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await selected(key);
  };
  await verifyCanvasClick('subtitle:2', 'mouse');
  const seek = await page.locator('#video').evaluate(v => v.currentTime);
  await verifyCanvasClick('image:1:image', 'mouse');
  assert.equal(await page.locator('#video').evaluate(v => v.currentTime), seek);
  assert.ok(await page.locator('#video').evaluate(v => v.paused));

  await page.setViewportSize({ width: 390, height: 844 });
  await row('subtitle:2').locator('.sentence-text').focus();
  await page.keyboard.press('Enter');
  await selected('subtitle:2');
  await page.locator('#picture').scrollIntoViewIfNeeded();
  await verifyCanvasClick('image:1:image', 'touch');
  await row('subtitle:2').getByRole('button', { name: '改字', exact: true }).click();
  const input = row('subtitle:2').locator('textarea');
  await input.click();
  assert.ok(await input.evaluate(node => node === document.activeElement));
  await row('subtitle:0').locator('time').click();
  await selected('subtitle:0');
  await page.locator('#toolsMenu > summary').click();
  await page.locator('#timelineMode').click();
  await page.locator('#items button').first().click();
  assert.equal(await page.locator('#caption[data-selected-layer]').innerText(), 'First');
  await page.locator('#subTrack button').last().click();
  assert.equal(await page.locator('#caption[data-selected-layer]').innerText(), 'Second');
  await page.locator('#scriptMode').click();
  await selected('subtitle:2');
  await page.locator('#musicSpan').click();
  assert.equal(await page.locator('#musicTitle').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#now').innerText(), '00:00.25');
  const musicBars = page.locator('#layerTracks [data-layer="bgm"].selected');
  assert.equal(await musicBars.count(), 2);
  await musicBars.last().click();
  assert.equal(await page.locator('#now').innerText(), '00:01.50');
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
});

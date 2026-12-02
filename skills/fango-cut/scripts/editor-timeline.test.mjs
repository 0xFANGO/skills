import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-chromium';
import { startEditor } from './editor-server.mjs';

test('dragging and trimming on the cut timeline edits one gesture at a time', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cut-timeline-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'episode.json');
  const cmd = (...args) => execFileSync('ffmpeg', ['-v', 'error', ...args]);
  cmd('-f', 'lavfi', '-i', 'color=s=96x160:r=10', '-t', '6', '-c:v', 'libx264', join(dir, 'camera.mp4'));
  cmd('-f', 'lavfi', '-i', 'sine=frequency=450', '-t', '0.4', join(dir, 'tap.wav'));
  const sha256 = createHash('sha256').update(await readFile(join(dir, 'tap.wav'))).digest('hex');
  const asset = { title: 'Tap', path: 'tap.wav', license: 'CC0-1.0', sha256 };
  await writeFile(join(dir, 'catalog.json'), JSON.stringify({ bgm: [{ ...asset, id: 'song' }], sfx: [{ ...asset, id: 'tap' }] }));
  const cues = [{ start: 0, end: 1, omitted: true, text: 'Cut' }, { start: 1, end: 2, text: 'One' },
    { start: 2, end: 3, text: 'Two' }, { start: 3, end: 5, text: 'Three' }];
  const scenes = [{ id: 'A', mode: 'speaker', from: 0, to: 6, sfx: [{ id: 'tap', at: 2.2 }, { id: 'tap', at: 4.4 }] }];
  await writeFile(path, JSON.stringify({ title: 'Timeline', video: 'camera.mp4', fps: 10, duration: 6, scenes,
    subtitleCues: cues, audio: { libraryDir: '.', bgm: 'song', bgmEnterAt: 0, sfx: true, muteRanges: [{ from: 1, to: 2.5 }] } }));
  const server = await startEditor(path);
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 }, hasTouch: true });
  const errors = [], exports = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('request', req => { if (req.method() === 'POST') exports.push(req.url()); });
  await page.goto(server.url);
  const byKey = key => page.locator('#layerTracks .layer-clip[data-layer="' + key + '"]').first();
  const handle = (key, end) => page.locator('#layerTracks [data-timing="' + key + '"][data-trim="' + end + '"]');
  async function change(action) {
    const saved = page.waitForResponse(r => r.request().method() === 'PUT' && r.url().endsWith('/api/project'), { timeout: 5000 });
    await action();
    const res = await saved;
    const data = await res.json();
    assert.ok(res.ok(), JSON.stringify(data));
    await page.waitForFunction(() => document.getElementById('saveStatus')?.textContent === '已保存');
    return data;
  }
  async function drag(clip, seconds, { cancel = false, touch = false } = {}) {
    await clip.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await clip.boundingBox();
    const laneWidth = await clip.evaluate(n => n.closest('.layer-lane').getBoundingClientRect().width);
    const startX = x + width / 2, startY = y + height / 2, endX = startX + seconds * laneWidth / 5;
    if (touch) {
      const cdp = await page.context().newCDPSession(page);
      const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
      await send('touchStart', [{ x: startX, y: startY }]);
      await send('touchMove', [{ x: endX, y: startY }]);
      await send('touchEnd', []);
      await cdp.detach();
    } else {
      await page.mouse.move(startX, startY);
      await page.mouse.down();
      await page.mouse.move(endX, startY, { steps: 4 });
      if (cancel) await page.keyboard.press('Escape');
      await page.mouse.up();
    }
  }
  const readDisk = async () => JSON.parse(await readFile(path, 'utf8'));
  await byKey('subtitle:2').waitFor();
  assert.equal(await page.locator('#layerTracks [data-timing="subtitle:0"]').count(), 0);
  await drag(byKey('subtitle:2'), 0.5, { cancel: true });
  assert.deepEqual((await readDisk()).subtitleCues, cues);
  let result = await change(() => drag(byKey('subtitle:2'), 0.5));
  assert.deepEqual(result.subtitles.map(c => [c.start, c.end]), [[0,1],[1,2],[2.5,3.5],[3.5,5]]);
  result = await change(() => page.locator('#undo').click());
  assert.deepEqual(result.subtitles, cues);
  await byKey('bgm').click();
  result = await change(() => drag(handle('bgm', 'end'), -1));
  assert.deepEqual(result.episode.bgmTiming, { from: 0, to: 5, offset: 0 });
  const effects = result.sfxLayers.filter(e => e.sourceId === 'tap');
  const key = effects[0].key, id = 'sfx:' + key;
  await byKey(id).click();
  result = await change(() => drag(handle(id, 'end'), 0.7));
  assert.ok(Math.abs(result.episode.sfxTimings[key].to - effects[0].to - 0.7) < 0.005);
  assert.deepEqual(Object.keys(result.episode.sfxTimings), [key]);
  await handle(id, 'start').focus();
  result = await change(() => page.keyboard.press('ArrowRight'));
  assert.equal(result.episode.sfxTimings[key].from, 2.3);
  assert.equal(result.episode.sfxTimings[key].offset, 0.1);
  assert.equal(await handle(id, 'start').evaluate(n => n === document.activeElement), true);
  await page.setViewportSize({ width: 390, height: 844 });
  result = await change(() => drag(byKey(id), 0.5, { touch: true }));
  assert.equal(result.episode.sfxTimings[key].from, 2.8);
  assert.equal(result.episode.sfxTimings[key].offset, 0.1);
  await page.setViewportSize({ width: 320, height: 844 });
  const shortId = 'sfx:' + effects[1].key;
  await byKey(shortId).click();
  const grips = await Promise.all(['start', 'move', 'end'].map(part => handle(shortId, part).boundingBox()));
  assert.ok(grips.every(rect => rect?.width >= 24 && rect.height >= 24));
  assert.ok(grips[0].x + grips[0].width <= grips[1].x && grips[1].x + grips[1].width <= grips[2].x);
  result = await change(() => drag(handle(shortId, 'move'), -0.5, { touch: true }));
  assert.equal(result.episode.sfxTimings[effects[1].key].from, 3.9);
  await page.reload();
  await byKey(id).waitFor();
  assert.equal((await readDisk()).sfxTimings[key].from, 2.8);
  await byKey('bgm').click();
  result = await change(() => drag(handle('bgm', 'end'), -2.6));
  assert.equal(result.episode.bgmTiming.to, 2.4);
  await page.locator('.music-muted').waitFor();
  result = await change(() => drag(page.locator('.music-muted'), 1));
  assert.equal(result.episode.bgmTiming.from, 2);
  assert.equal(await page.locator('.music-muted').count(), 0);
  await change(() => page.locator('#removeBgm').click());
  await page.locator('.empty-music').click();
  await page.locator('#audioPicker[open]').waitFor();
  assert.deepEqual(exports, []);
  assert.deepEqual(errors, []);
});

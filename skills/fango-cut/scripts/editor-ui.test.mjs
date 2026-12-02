import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-chromium';
import { startEditor } from './editor-server.mjs';

test('default view edits one sentence, saves the cut, and reopens it without changing scene timing', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'fango-sentence-view-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'episode.json');
  const scenes = [{ id: 'A', from: 0, to: 4, mode: 'speaker' }];
  await writeFile(path, JSON.stringify({
    title: 'Voice edit', duration: 4, fps: 25, audio: false, scenes,
    subtitleCues: [{ start: 0, end: 2, text: '开头' }, { start: 2, end: 4, text: '重说一句' }],
  }));
  const editor = await startEditor(path);
  t.after(() => editor.close());
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(editor.url);
  const row = page.locator('#sentenceList article').nth(1);
  await row.getByRole('button', { name: '改字', exact: true }).waitFor();
  assert.equal(await page.locator('#scriptMode').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.inspector').isVisible(), false);
  assert.equal(await page.locator('.timeline').isVisible(), false);

  async function saved(action) {
    const response = page.waitForResponse(r => r.url().endsWith('/api/project') && r.request().method() === 'PUT');
    await action();
    assert.equal((await response).status(), 200);
    return JSON.parse(await readFile(path, 'utf8'));
  }
  await row.getByRole('button', { name: '改字', exact: true }).click();
  await row.locator('textarea').fill('重录一句');
  const edited = await saved(() => row.locator('textarea').press('Enter'));
  assert.equal(edited.subtitleCues[1].text, '重录一句');
  const cut = await saved(() => row.getByRole('button', { name: '剪掉', exact: true }).click());
  assert.equal(cut.subtitleCues[1].omitted, true);
  assert.deepEqual(cut.scenes, scenes);

  await page.reload();
  const restored = await saved(() => row.getByRole('button', { name: '恢复', exact: true }).click());
  assert.ok(!restored.subtitleCues[1].omitted);
  assert.equal((await saved(() => page.locator('#undo').click())).subtitleCues[1].omitted, true);
  await page.locator('#toolsMenu > summary').click();
  await page.locator('#timelineMode').click();
  assert.equal(await page.locator('.timeline').isVisible(), true);
  assert.deepEqual(errors, []);
});

test('a viewer can play the prepared movie with sound on the first click', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'fango-review-view-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  // The source includes a discarded second. The prepared cut already has
  // its transitions and audio in output time, so the UI must use it as-is.
  for (const [name, duration, color] of [['source', 3, 'red'], ['preview', 2, 'blue']]) {
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=' + color + ':s=96x64:r=10',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', String(duration),
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', join(dir, name + '.mp4')]);
  }
  const episode = join(dir, 'episode.json');
  await writeFile(episode, JSON.stringify({
    title: 'Review', video: 'source.mp4', audio: false, fps: 10, duration: 3,
    scenes: [{ from: 0, to: 3, mode: 'speaker' }],
    subtitleCues: [{ start: 1, end: 2, text: 'cut', omitted: true }],
  }));
  const editor = await startEditor(episode, { previewPath: join(dir, 'preview.mp4') });
  t.after(() => editor.close());
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(editor.url);
  await page.waitForFunction(() => document.querySelector('#video')?.duration === 2);
  assert.equal(await page.locator('[data-action="check"]').isVisible(), false);
  const video = page.locator('#video');
  await page.locator('#play').evaluate(button => {
    button.addEventListener('click', async () => {
      const audio = new AudioContext();
      const node = audio.createMediaElementSource(document.querySelector('#video'));
      const meter = audio.createAnalyser();
      node.connect(meter);
      meter.connect(audio.destination);
      await audio.resume();
      const samples = new Float32Array(meter.fftSize);
      const tick = () => {
        meter.getFloatTimeDomainData(samples);
        if (samples.some(v => Math.abs(v) > 0.01)) document.body.dataset.heard = 'yes';
        else if (!document.querySelector('#video').ended) requestAnimationFrame(tick);
      };
      tick();
    }, { once: true });
  });
  await page.locator('#play').click();
  await page.waitForSelector('body[data-heard="yes"]', { timeout: 7000 });
  assert.equal(await video.evaluate(v => !v.muted && v.volume > 0 && !v.paused), true);
  assert.match(await video.evaluate(v => v.currentSrc), /\/api\/jobs\//);
});

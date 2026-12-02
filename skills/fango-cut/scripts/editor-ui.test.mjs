import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-chromium';
import { startEditor } from './editor-server.mjs';

test('the element list edits captions and preserves a legacy sentence cut on reload', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'fango-caption-list-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'episode.json');
  const scenes = [{ id: 'A', from: 0, to: 4, mode: 'speaker' }];
  await writeFile(path, JSON.stringify({
    title: 'Voice edit', duration: 4, fps: 25, audio: false, scenes,
    subtitleCues: [{ start: 0, end: 2, text: '开头' }, { start: 2, end: 4, text: '重说一句', omitted: true }],
  }));
  const editor = await startEditor(path);
  t.after(() => editor.close());
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(editor.url);
  await page.getByRole('heading', { name: '片中元素' }).waitFor();
  assert.equal(await page.getByRole('button', { name: '逐句剪辑' }).count(), 0);
  const row = page.locator('#layerList [data-layer="subtitle:0"]');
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
  assert.equal(edited.subtitleCues[0].text, '重录一句');
  assert.ok(edited.subtitleCues[1].omitted);
  assert.deepEqual(edited.scenes, scenes);

  await page.reload();
  await page.getByRole('heading', { name: '片中元素' }).waitFor();
  await row.getByText('重录一句', { exact: true }).waitFor();
  assert.equal(await page.locator('#duration').innerText(), '00:02.00');
  await page.locator('#toolsMenu > summary').click();
  await page.locator('#timelineMode').click();
  assert.equal(await page.locator('.timeline').isVisible(), true);
  await page.locator('#subsTab').click();
  await page.locator('#items button').nth(1).click();
  const restored = await saved(() => page.getByRole('button', { name: '恢复这段' }).click());
  assert.ok(!restored.subtitleCues[1].omitted);
  assert.ok((await saved(() => page.locator('#undo').click())).subtitleCues[1].omitted);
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

test('layer tracks open the matching reference and edits keep the other uses and scene duration', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'fango-layer-workspace-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const episode = join(dir, 'episode.json');
  const scenes = ['A', 'B'].map((id, i) => ({
    id, from: i, to: i + 1, mode: 'speaker', template: 'splitStage', image: './card.svg',
  }));
  await writeFile(join(dir, 'card.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18"><circle cx="9" cy="9" r="8"/></svg>');
  await writeFile(episode, JSON.stringify({
    audio: false, duration: 2, fps: 25, scenes, sticker: false, avatar: false,
    subtitleCues: [{ start: 1, end: 2, text: '第二句' }],
  }));
  const server = await startEditor(episode);
  t.after(() => server.close());
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(server.url);
  const tracks = page.locator('#layerTracks');
  const list = page.locator('#layerList');
  async function save(action) {
    const pending = page.waitForResponse(r => r.request().method() === 'PUT' && r.url().endsWith('/api/project'));
    await action();
    const response = await pending;
    assert.equal(response.status(), 200);
    return response.json();
  }
  await page.locator('#layerFilters button[data-kind="subtitle"]').click();
  await tracks.locator('button[data-layer="image:1:image"]').click();
  assert.equal(await page.getByRole('heading', { name: '片中元素' }).isVisible(), true);
  const image = list.locator('[data-layer="image:1:image"]');
  assert.equal(await image.locator('img').evaluate(img => img.complete && img.naturalWidth > 0), true);
  const edited = await save(() => image.getByRole('button', { name: '移除', exact: true }).click());
  assert.deepEqual(edited.imageLayers.map(layer => layer.hidden), [false, true]);
  assert.deepEqual(edited.episode.scenes[0], scenes[0]);
  assert.equal(edited.episode.scenes[1].image, scenes[1].image);
  assert.equal(edited.duration, 2);
  const restored = await save(() => page.locator('#undo').click());
  assert.deepEqual(restored.episode.scenes, scenes);
  await tracks.locator('button[data-layer="subtitle:0"]').click();
  const cue = list.locator('[data-layer="subtitle:0"]');
  await cue.getByRole('button', { name: '改字', exact: true }).click();
  await cue.locator('textarea').fill('字幕已改');
  assert.equal((await save(() => cue.locator('textarea').press('Enter'))).subtitles[0].text, '字幕已改');
});

test('removing and restoring an image repaints the monitor even while the save is held', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'fango-live-layer-pixels-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const episode = join(dir, 'episode.json');
  const source = join(dir, 'camera.mp4');
  const movie = join(dir, 'initial.mp4');
  for (const [path, color] of [[source, 'teal'], [movie, 'magenta']]) {
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=' + color + ':s=180x320:r=12',
      '-f', 'lavfi', '-i', 'sine=frequency=220:sample_rate=48000', '-t', '3',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', path]);
  }
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=magenta:s=240x180',
    '-frames:v', '1', join(dir, 'card.png')]);
  await writeFile(episode, JSON.stringify({
    video: 'camera.mp4', audio: false, duration: 3, fps: 12, theme: 'framed-ip',
    orientation: 'portrait', sticker: false, avatar: false, beauty: 'off', autoReframe: false,
    scenes: [{ id: 'A', from: 0, to: 3, mode: 'speaker', template: 'splitStage', image: 'card.png' }],
    subtitleCues: [{ start: 0, end: 3, text: 'test' }],
  }));
  const worker = join(dir, 'slow-render.mjs');
  await writeFile(worker, 'setTimeout(() => {}, 60000);');
  const server = await startEditor(episode, { previewPath: movie, composeScript: worker });
  t.after(() => server.close());
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1100, height: 850 } });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(server.url);
  const picture = page.locator('#layerList article[data-kind=image]');
  await picture.locator('.locate-layer').click();
  // Count the artwork's distinctive color in what Chromium actually painted.
  async function visiblePixels() {
    const png = await page.locator('#stage').screenshot();
    return page.evaluate(async base64 => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + base64;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const { data } = ctx.getImageData(0, 0, img.width, img.height);
      let artwork = 0, camera = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 190 && data[i + 1] < 60 && data[i + 2] > 190) artwork++;
        if (data[i] < 55 && data[i + 1] > 85 && Math.abs(data[i + 1] - data[i + 2]) < 12) camera++;
      }
      return { artwork, camera };
    }, png.toString('base64'));
  }
  assert.ok((await visiblePixels()).artwork > 400);
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  await page.route('**/api/project', async route => {
    if (route.request().method() === 'PUT') await hold;
    await route.continue();
  });
  const saved = page.waitForResponse(r => r.request().method() === 'PUT' && r.url().endsWith('/api/project'));
  try {
    await picture.getByRole('button', { name: '移除', exact: true }).click();
    let pixels;
    const deadline = Date.now() + 1000;
    do { pixels = await visiblePixels(); } while ((pixels.artwork >= 100 || pixels.camera < 400) && Date.now() < deadline);
    assert.ok(pixels.artwork < 100 && pixels.camera >= 400, 'expected the camera in place of the image: ' + JSON.stringify(pixels));
  } finally { release(); }
  assert.equal((await saved).status(), 200);
  await picture.getByRole('button', { name: '恢复', exact: true }).click();
  assert.ok((await visiblePixels()).artwork > 400);
  assert.deepEqual(errors, []);
});

test('library picks play in the draft before saving; a single cue can be replaced and undone', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'fango-audio-picker-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const tones = [];
  for (const [id, frequency] of [['bed', 220], ['tap', 500], ['bell', 800]]) {
    const file = join(dir, id + '.wav');
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=' + frequency,
      '-t', '1.1', file]);
    const sha256 = createHash('sha256').update(await readFile(file)).digest('hex');
    tones.push({ id, title: id, path: id + '.wav', sha256, license: 'CC0-1.0' });
  }
  await writeFile(join(dir, 'catalog.json'), JSON.stringify({ bgm: tones.slice(0, 1), sfx: tones.slice(1) }));
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=96x160:r=12',
    '-t', '5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', join(dir, 'camera.mp4')]);
  const episode = join(dir, 'episode.json');
  await writeFile(episode, JSON.stringify({
    theme: 'framed-ip', video: 'camera.mp4', fps: 12, duration: 5, sticker: false, avatar: false,
    audio: { libraryDir: '.', bgm: false, bgmEnterAt: 0, bgmFadeInSec: 0 },
    scenes: [{ id: 'A', from: 0, to: 5, mode: 'speaker', sfxReplace: true,
      sfx: [{ id: 'tap', at: 0.5 }, { id: 'tap', at: 2.5 }] }],
  }));
  const worker = join(dir, 'wait.mjs');
  await writeFile(worker, 'setTimeout(() => {}, 60000);');
  const server = await startEditor(episode, { composeScript: worker });
  t.after(() => server.close());
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  // Sample real browser-decoded audio while the video clock is running.
  await page.addInitScript(() => {
    window.meters = [];
    const createSource = AudioContext.prototype.createMediaElementSource;
    AudioContext.prototype.createMediaElementSource = function (element) {
      const source = createSource.call(this, element);
      const meter = this.createAnalyser();
      source.connect(meter);
      window.meters.push({ element, meter });
      return source;
    };
  });
  await page.goto(server.url);
  const catalog = await (await page.request.get(server.url + '/api/audio-library')).json();
  const saveResponse = () => page.waitForResponse(res =>
    res.url().endsWith('/api/project') && res.request().method() === 'PUT');
  async function inMix(asset) {
    await page.waitForFunction(url => {
      if (document.getElementById('video').paused) return false;
      return window.meters.some(({ element, meter }) => {
        if (element.paused || !element.currentSrc.endsWith(url)) return false;
        const samples = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(samples);
        return samples.some(v => Math.abs(v) > 0.005);
      });
    }, asset.url);
  }
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  await page.route('**/api/project', async route => {
    if (route.request().method() === 'PUT') await hold;
    await route.continue();
  });
  assert.equal(await page.locator('#musicTitle').textContent(), '未添加');
  await page.locator('#pickBgm').click();
  await page.locator('#audioSearch').fill('nothing matches');
  await page.getByText('没有匹配的素材。').waitFor();
  await page.locator('#audioSearch').fill('bed');
  await page.getByRole('button', { name: '试听 bed' }).click();
  assert.equal(await page.locator('#musicTitle').textContent(), '未添加');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  let saved = saveResponse();
  try {
    await page.locator('#applyAudio').click();
    await inMix(catalog.bgm[0]);
    assert.equal((JSON.parse(await readFile(episode))).audio.bgm, false);
  } finally { release(); }
  assert.equal((await (await saved).json()).episode.audio.bgm, 'bed');

  await page.locator('#layerFilters [data-kind=sfx]').click();
  const cue = page.locator('#layerList article').first();
  const key = (await cue.getAttribute('data-layer')).slice(4);
  await cue.locator('.pick-sound').click();
  await page.locator('#audioSearch').fill('bell');
  await page.getByRole('button', { name: '试听 bell' }).click();
  saved = saveResponse();
  await page.locator('#applyAudio').click();
  await inMix(catalog.sfx.find(item => item.id === 'bell'));
  const edited = await (await saved).json();
  assert.deepEqual(edited.episode.sfxReplacements, { [key]: 'bell' });
  assert.deepEqual(edited.sfxLayers.map(item => item.assetId), ['bell', 'tap']);
  saved = saveResponse();
  await page.locator('#undo').click();
  assert.equal((await (await saved).json()).episode.sfxReplacements, undefined);
  saved = saveResponse();
  await page.locator('#removeBgm').click();
  assert.equal((await (await saved).json()).episode.audio.bgm, false);
  await page.reload();
  await page.waitForFunction(() => !document.getElementById('pickBgm').disabled);
  assert.equal(await page.locator('#musicTitle').textContent(), '未添加');
});

test('the workbench stays idle after editing until Export MP4 is pressed, then downloads once', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'fango-explicit-export-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const episode = join(dir, 'episode.json');
  await writeFile(episode, JSON.stringify({
    title: 'Example', video: 'source.mp4', audio: false, fps: 12, duration: 2,
    scenes: [{ id: 'A', from: 0, to: 2, mode: 'speaker' }],
    subtitleCues: [{ start: 0.1, end: 1.8, text: 'Before' }],
  }));
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=s=96x160:r=12',
    '-f', 'lavfi', '-i', 'sine=frequency=300', '-t', '2', '-c:v', 'libx264', '-c:a', 'aac', join(dir, 'source.mp4')]);
  const worker = join(dir, 'compose.mjs');
  await writeFile(worker, `
    import { copyFileSync } from 'node:fs';
    import { dirname, join } from 'node:path';
    const [ep, action, out] = process.argv.slice(2);
    if (action !== '--render') process.exit(1);
    copyFileSync(join(dirname(ep), 'source.mp4'), out);
  `);
  const server = await startEditor(episode, { composeScript: worker });
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const calls = [];
  page.on('request', req => {
    if (new URL(req.url()).pathname === '/api/jobs') calls.push(req.method());
  });
  await page.goto(server.url);
  const row = page.locator('#layerList [data-kind="subtitle"]');
  await row.getByRole('button', { name: '改字' }).click();
  await row.locator('textarea').fill('After');
  const saving = page.waitForResponse(r => r.request().method() === 'PUT');
  await row.locator('textarea').press('Enter');
  assert.ok((await saving).ok());
  const exportButton = page.getByRole('button', { name: '导出 MP4' });
  await exportButton.waitFor();
  assert.ok(await exportButton.isEnabled());
  // An idle editor previously scheduled a compositor after 750 ms and kept polling jobs.
  await page.waitForTimeout(1700);
  assert.deepEqual(calls, ['GET']);
  const idle = await (await page.request.get(server.url + '/api/jobs')).json();
  assert.equal(idle.latest, undefined);
  const newDownload = page.waitForEvent('download');
  await exportButton.click();
  const download = await newDownload;
  assert.equal(download.suggestedFilename(), 'Example.mp4');
  assert.equal(await download.failure(), null);
  await page.reload();
  const cached = page.getByRole('link', { name: '下载 MP4' });
  await cached.waitFor();
  const repeat = page.waitForEvent('download');
  await cached.click();
  assert.equal((await repeat).url(), download.url());
  assert.deepEqual(calls, ['GET', 'POST', 'GET']);
});

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-chromium';
import { loadProject } from './editor-project.mjs';
import { startEditor } from './editor-server.mjs';

test('the live mix uses clip offsets, loops extended audio, and stops at each edited end', { timeout: 30000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'editable-audio-span-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  async function tone(id, hz, duration) {
    const path = join(dir, id + '.wav');
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=' + hz, '-t', String(duration), path]);
    return { id, path: id + '.wav', license: 'CC0-1.0', duration,
      sha256: createHash('sha256').update(await readFile(path)).digest('hex') };
  }
  const bed = await tone('bed', 320, 0.85), hit = await tone('tap', 650, 0.36);
  await writeFile(join(dir, 'catalog.json'), JSON.stringify({ bgm: [bed], sfx: [hit] }));
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=s=96x160:r=24',
    '-t', '3.5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', join(dir, 'camera.mp4')]);
  const path = join(dir, 'episode.json');
  const episode = { video: 'camera.mp4', duration: 3.5, fps: 24, sticker: false, avatar: false,
    audio: { libraryDir: '.', bgm: 'bed', bgmEnterAt: 0.12, bgmFadeInSec: 0, bgmFadeOutSec: 0 },
    scenes: [{ id: 'A', from: 0, to: 3.5, mode: 'speaker', sfxReplace: true,
      sfx: [{ at: 0.2, id: 'tap' }, { at: 2.7, id: 'tap' }] }] };
  await writeFile(path, JSON.stringify(episode));
  const original = await loadProject(path);
  const key = original.sfxLayers[0].key;
  episode.bgmTiming = { from: 0.4, to: 2.4, offset: 0.73 };
  episode.sfxTimings = { [key]: { from: 0.8, to: 1.85, offset: 0.18 } };
  await writeFile(path, JSON.stringify(episode));
  const server = await startEditor(path);
  t.after(() => server.close());
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.addInitScript(() => {
    const meters = [];
    const connect = AudioContext.prototype.createMediaElementSource;
    AudioContext.prototype.createMediaElementSource = function (element) {
      const source = connect.call(this, element), meter = this.createAnalyser();
      source.connect(meter);
      meters.push({ element, meter, samples: new Float32Array(meter.fftSize) });
      return source;
    };
    window.measure = () => meters.map(({ element, meter, samples }) => {
      meter.getFloatTimeDomainData(samples);
      return { url: new URL(element.currentSrc || location.href).pathname,
        audible: !element.paused && samples.some(v => Math.abs(v) > 0.005),
        position: element.currentTime, loop: element.loop };
    });
  });
  await page.goto(server.url);
  await page.waitForFunction(() => document.querySelector('#musicTitle')?.textContent === 'bed');
  const project = await (await page.request.get(server.url + '/api/project')).json();
  const { music, sound, restored } = await page.evaluate(async project => {
    const { draftMusic, draftEffects } = await import('/audio-picker.js');
    const undo = structuredClone(project.episode);
    delete undo.bgmTiming;
    delete undo.sfxTimings;
    return {
      music: draftMusic(project, project.episode), sound: draftEffects(project, project.episode)[0],
      restored: [draftMusic(project, undo), ...draftEffects(project, undo)].map(({ from, to, offset, loop }) => [from, to, offset, loop]),
    };
  }, project);
  assert.equal(music.offset, 0.73);
  assert.equal(sound.offset, 0.18);
  assert.deepEqual(restored, [[0.12, 3.5, 0.12, true], [0.2, 0.56, 0, false], [2.7, 3.06, 0, false]]);
  const sampling = page.evaluate(() => new Promise(resolve => {
    const video = document.querySelector('#video'), frames = [];
    const tick = () => {
      if (!video.paused) frames.push({ time: video.currentTime, tracks: window.measure() });
      if (video.ended || video.currentTime >= 3.3) resolve(frames);
      else requestAnimationFrame(tick);
    };
    tick();
  }));
  await page.locator('#play').click();
  const frames = await sampling;
  const heard = (start, end, predicate) => frames.some(f =>
    f.time >= start && f.time <= end && f.tracks.some(track => track.audible && predicate(track, f.time)));
  assert.ok(heard(1.2, 2.15, (track, time) => track.url === music.url &&
    Math.abs(track.position - ((time - music.from + music.offset) % bed.duration)) < 0.1), 'music starts at the chosen offset');
  assert.ok(heard(1.25, 1.75, track => track.url === sound.url && track.loop), 'effect remains audible past its first cycle');
  assert.ok(!heard(0, 0.65, track => track.url === sound.url), 'original cue was moved');
  assert.ok(!heard(2.05, 2.55, track => track.url === sound.url), 'edited cue has stopped');
  assert.ok(heard(2.7, 3.05, track => track.url === sound.url && !track.loop), 'the other occurrence plays once');
  assert.ok(!heard(2.55, 3.3, track => track.url === music.url), 'music stops at the edited end');
});

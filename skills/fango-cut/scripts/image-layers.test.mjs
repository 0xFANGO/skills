import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { renderSceneHtml } from '../themes/framed-ip/scenes.js';
import { renderEpisode } from './compose.mjs';
import { applyImageEdits, listImageLayers } from './image-layers.mjs';

test('images are individual visible references, including inherited art, with reversible template fallbacks', () => {
  const scenes = [
    { from: 0, to: 1, template: 'splitWipe', beforeImage: 'a', afterImage: 'a', beforeText: 'old' },
    { from: 1, to: 2, template: 'floatVisual', image: 'a', mode: 'broll-full' },
    { from: 2, to: 3, template: 'irisSignoff' },
    { from: 3, to: 4, template: 'irisSignoff', avatar: 'local' },
    { from: 4, to: 6, template: 'floatVisual', images: ['a', 'b'], cues: { switchAt: [5.4] } },
    {
      from: 6,
      to: 7,
      template: 'chatMockup',
      variant: 'workbench',
      preview: { image: 'before.png', afterImage: 'after.png' },
    },
    { from: 7, to: 8, mode: 'speaker', image: 'unused' },
  ];
  const episode = { scenes };
  const assets = { sticker: 'theme-sticker', avatar: 'theme-avatar' };
  const layers = listImageLayers(episode, assets);
  assert.deepEqual(
    layers.map((l) => l.slot),
    [
      'sticker',
      'avatar',
      'beforeImage',
      'afterImage',
      'image',
      'avatar',
      'images.0',
      'images.1',
      'preview.image',
      'preview.afterImage',
    ]
  );
  assert.equal(layers.find((l) => l.slot === 'images.1').start, 5.4);
  assert.equal(layers[1].start, 2);
  assert.deepEqual(listImageLayers({ ...episode, videoPrecomposed: true }, assets), []);
  const draft = structuredClone(episode);
  draft.hiddenImages = ['sticker'];
  draft.scenes[0].hiddenImages = ['beforeImage'];
  draft.scenes[1].hiddenImages = ['image'];
  draft.scenes[3].hiddenImages = ['avatar'];
  draft.scenes[4].hiddenImages = ['images.0'];
  draft.scenes[5].hiddenImages = ['preview.image'];
  const applied = applyImageEdits(draft);
  assert.equal(applied.sticker, false);
  assert.equal(applied.scenes[0].afterImage, 'a');
  assert.equal(applied.scenes[0].beforeText, 'old');
  assert.equal(applied.scenes[1].mode, 'speaker');
  assert.equal(applied.scenes[1].template, undefined);
  assert.doesNotMatch(
    renderSceneHtml(applied.scenes[3], 3.7, { episode: { themeAssets: { avatarUrl: 'inherited' } } }),
    /<img/
  );
  assert.equal(renderSceneHtml(applied.scenes[4], 4.7), '');
  assert.match(renderSceneHtml(applied.scenes[4], 5.7), /src="b"/);
  const chat = renderSceneHtml(applied.scenes[5], 6.9);
  assert.match(chat, /src="after.png"/);
  assert.doesNotMatch(chat, /src="before.png"/);
  assert.equal(draft.scenes[0].beforeImage, 'a');
  delete draft.hiddenImages;
  for (const scene of draft.scenes) delete scene.hiddenImages;
  assert.deepEqual(applyImageEdits(draft), episode);
});

test('exporting a hidden picture removes only the selected use of the same PNG', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'cut-image-slot-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = (args) => execFileSync('ffmpeg', ['-v', 'error', ...args]);
  run([
    '-f',
    'lavfi',
    '-i',
    'color=c=navy:s=320x180:r=10:d=1.2',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    join(dir, 'source.mp4'),
  ]);
  run(['-f', 'lavfi', '-i', 'color=c=0xff00ff:s=100x100', '-frames:v', '1', join(dir, 'figure.png')]);
  const pictureBytes = readFileSync(join(dir, 'figure.png'));
  const scene = {
    id: 'one',
    from: 0,
    to: 1.2,
    mode: 'broll-full',
    template: 'visualFlow',
    items: [
      { label: 'Left', image: 'figure.png' },
      { label: 'Right', image: 'figure.png' },
    ],
  };
  const ep = {
    title: 'Layers',
    theme: 'framed-ip',
    orientation: 'landscape',
    fps: 10,
    duration: 1.2,
    video: 'source.mp4',
    frameChrome: false,
    audio: false,
    sticker: false,
    avatar: false,
    scenes: [scene],
  };
  const path = join(dir, 'episode.json');
  async function exportPixels(name) {
    writeFileSync(path, JSON.stringify(ep));
    const movie = join(dir, name + '.mp4');
    await renderEpisode(path, movie, { skipCheck: true });
    const pixels = run([
      '-ss',
      '0.9',
      '-i',
      movie,
      '-frames:v',
      '1',
      '-vf',
      'scale=480:270',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      '-',
    ]);
    // Count separate patches of magenta. The template centers the remaining
    // items after an edit, so compare patch count and area rather than x alone.
    const columns = new Uint32Array(480);
    for (let i = 0; i < pixels.length; i += 3) {
      if (pixels[i] > 200 && pixels[i + 1] < 60 && pixels[i + 2] > 190) columns[(i / 3) % 480]++;
    }
    const patches = [];
    for (let x = 0; x < columns.length; x++) {
      if (!columns[x]) continue;
      if (!columns[x - 1]) patches.push({ x, area: 0 });
      patches.at(-1).area += columns[x];
    }
    return patches;
  }
  const both = await exportPixels('both');
  scene.hiddenImages = ['items.0.image'];
  const one = await exportPixels('one');
  assert.equal(both.length, 2, JSON.stringify(both));
  assert.equal(one.length, 1, JSON.stringify(one));
  assert.ok(one[0].x > both[0].x);
  assert.ok(Math.abs(one[0].area / both[1].area - 1) < 0.1);
  assert.deepEqual(readFileSync(join(dir, 'figure.png')), pictureBytes);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkEpisode, scenePeakTime, validateEpisode } from './compose.mjs';
import { listTemplates, renderSceneHtml } from '../themes/framed-ip/scenes.js';

const compare = {
  id: 'times', from: 10, to: 18, mode: 'broll-full', template: 'metricCompare', title: 'Render time', unit: 'min',
  items: [{ label: 'Original', value: 8, at: 10 }, { label: 'Revised', value: 2, at: 13 }],
};
const parts = {
  id: 'audio', from: 10, to: 18, mode: 'broll-full', template: 'partsDiagram', title: 'Audio mixer',
  items: [{ label: 'Voice', at: 10 }, { label: 'Music & FX', at: 13 }],
};

function checkScene(scene) {
  const episode = { scenes: [{ id: 'intro', mode: 'speaker', from: 0, to: 10 }, scene] };
  return validateEpisode(episode).errors.filter(error => error.startsWith(scene.id + ':'));
}

test('metrics use one zero baseline and do not disclose future speech cues', () => {
  assert.ok(listTemplates().includes('metricCompare'));
  const early = renderSceneHtml(compare, 11);
  assert.match(early, /Original/);
  assert.doesNotMatch(early, /Revised/);
  const late = renderSceneHtml(compare, 16);
  assert.match(late, /8 min/);
  assert.match(late, /2 min/);
  assert.match(late, /width:100%/);
  assert.match(late, /width:25%/);
  const allZero = { ...compare, items: compare.items.map(item => ({ ...item, value: 0 })) };
  assert.match(renderSceneHtml(allZero, 16), /width:0%/);
  assert.doesNotMatch(renderSceneHtml(allZero, 16), /NaN|Infinity/);
});

test('parts stay attached to the named whole and appear on absolute project time', () => {
  assert.ok(listTemplates().includes('partsDiagram'));
  assert.equal(renderSceneHtml(parts, 9), '');
  assert.equal(renderSceneHtml(parts, 18), '');
  const early = renderSceneHtml(parts, 11);
  assert.match(early, /Audio mixer/);
  assert.match(early, /Voice/);
  assert.doesNotMatch(early, /Music/);
  const late = renderSceneHtml(parts, 16);
  assert.match(late, /Voice/);
  assert.match(late, /Music &amp; FX/);
});

test('episode check reports unusable units, values, labels and spoken timing', () => {
  assert.deepEqual(checkScene(compare), []);
  assert.deepEqual(checkScene(parts), []);
  assert.match(checkScene({ ...compare, unit: '  ' }).join(), /unit/);
  for (const value of [null, '2', -2, Infinity]) {
    assert.match(checkScene({ ...compare, items: [compare.items[0], { ...compare.items[1], value }] }).join(), /value/);
  }
  assert.match(checkScene({ ...parts, title: '' }).join(), /title/);
  assert.match(checkScene({ ...parts, items: [] }).join(), /items/);
  assert.match(checkScene({ ...parts, items: [null, parts.items[1]] }).join(), /items/);
  assert.match(checkScene({ ...parts, items: [parts.items[0], { label: ' ', at: 13 }] }).join(), /label/);
  for (const at of [9, 10, 18, null]) {
    assert.match(checkScene({ ...parts, items: [parts.items[0], { label: 'Other', at }] }).join(), /at/);
  }
});


test('contact sheet shows the last spoken part', () => {
  const lateCue = { ...parts, items: [parts.items[0], { ...parts.items[1], at: 17.90 }] };
  assert.equal(scenePeakTime(lateCue, 25), 17.96);
  const tooLate = { ...parts, items: [parts.items[0], { ...parts.items[1], at: 17.999 }] };
  assert.match(checkScene(tooLate).join(), /frame/);
});

test('the shared preview and render stage passes layout checks in all three aspect ratios', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'explainer-scenes-'));
  try {
    const scenes = [
      { id: 'intro', mode: 'speaker', from: 0, to: 10 },
      { ...compare, items: [...compare.items, { label: 'Review', value: 1, at: 14 }, { label: 'Upload', value: 3, at: 16 }] },
      { ...parts, from: 18, to: 26, items: [
        { label: 'Voice', at: 18 }, { label: 'Sound effects', at: 20 },
        { label: 'Atmosphere', at: 22 }, { label: 'Music', at: 24 },
      ] },
    ];
    for (const orientation of ['16:9', '4:3', '9:16']) {
      const path = join(directory, 'episode.json');
      writeFileSync(path, JSON.stringify({
        title: 'Editing', theme: 'framed-ip', orientation, audio: false,
        cameraPip: { source: [0, 0, 120, 80] }, avatar: false, sticker: false, scenes,
      }));
      const result = await checkEpisode(path, { dryAudio: true });
      assert.deepEqual(result.errors, [], orientation);
      assert.deepEqual(result.qaIssues, [], orientation);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('an illustrated passage reports shot durations without imposing a shot quota', () => {
  const episode = {
    title: 'Parts', sticker: false, avatar: false, audio: false,
    scenes: [
      { ...parts, id: 'diagram', from: 0, to: 10, items: [{ label: 'One', at: 0 }, { label: 'Two', at: 3 }] },
      { ...parts, id: 'detail', mode: 'broll-pip', pip: 'right' },
    ],
  };
  const result = validateEpisode(episode);
  assert.equal(result.stats.brollRatio, 1);
  assert.deepEqual(result.warnings, []);
});

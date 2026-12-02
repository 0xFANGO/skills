import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setEpisodeBgm } from './editor-audio.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadProject, saveProject, resolveVideoPath, resolveProjectImage, resolvePreviewMedia } from './editor-project.mjs';
import { loadOrBuildSubtitles } from './compose.mjs';
import { formatSrt } from './subtitles.mjs';

function fixture(t, overrides = {}, { video = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'fango-cut-editor-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (name, value) => writeFileSync(join(dir, name), JSON.stringify(value, null, 2));
  if (video) execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=size=32x32:rate=24:duration=2', '-c:v', 'mpeg4', join(dir, 'source.mp4')]);
  const transcript = { words: [{ start: 0.1, end: 0.8, text: 'hello' }, { start: 0.8, end: 1.5, text: 'world' }] };
  write('transcript.json', transcript);
  write('fixes.json', [{ from: 'world', to: 'Fango' }]);
  const ep = {
    title: '初剪', ...(video ? {} : { duration: 2 }), video: './source.mp4',
    transcript: './transcript.json', fixes: './fixes.json',
    editorUnknown: { keep: true },
    scenes: [{ id: 'S01', mode: 'speaker', from: 0, to: 2, image: './existing.png', custom: { keep: true } }],
    ...overrides,
  };
  write('episode.json', ep);
  return { dir, episode: ep, path: join(dir, 'episode.json'), write };
}

test('editor loads real media timing and uses renderer transcript correction and segmentation', async t => {
  const f = fixture(t, {}, { video: true });
  const loaded = await loadProject(f.path);
  assert.equal(await resolveVideoPath(f.path), join(f.dir, 'source.mp4'));
  assert.equal(loaded.duration, 2);
  assert.equal(loaded.fps, 24);
  assert.equal(loaded.videoUrl, '/media/source');
  assert.deepEqual(loaded.subtitles, [{ start: 0.1, end: 1.5, text: 'hello Fango' }]);
  const edited = structuredClone(loaded);
  edited.episode.title = '定稿';
  edited.episode.scenes[0].to = 1;
  edited.episode.scenes.push({ ...edited.episode.scenes[0], id: 'S02', from: 1, to: 2, title: '另一个镜头', omitted: true });
  edited.subtitles[0] = { start: 0.2, end: 0.8, text: '新字幕' };
  const saved = await saveProject(f.path, edited);
  assert.deepEqual(saved, await loadProject(f.path));
  assert.notEqual(saved.revision, loaded.revision);
  assert.equal(saved.episode.scenes[1].image, './existing.png');
  assert.deepEqual(saved.episode.editorUnknown, { keep: true });
  assert.equal(JSON.parse(readFileSync(join(f.dir, 'transcript.json'))).words[1].text, 'world');
  const disk = JSON.parse(readFileSync(f.path, 'utf8'));
  assert.equal(formatSrt(loadOrBuildSubtitles(disk, f.dir)), '1\n00:00:00,200 --> 00:00:00,800\n新字幕\n');
  await assert.rejects(saveProject(f.path, loaded), { statusCode: 409 });
});

test('unchanged external cues remain linked, external changes conflict, empty subtitle edit persists', async t => {
  const f = fixture(t, { subtitles: 'external.json' });
  f.write('external.json', { cues: [{ start: 0.1, end: 1, text: '一', speaker: 'A' }] });
  const first = await loadProject(f.path);
  first.episode.scenes[0].title = '镜头文案';
  const second = await saveProject(f.path, first);
  assert.equal(second.episode.subtitleCues, undefined);
  assert.equal(second.episode.subtitles, 'external.json');
  f.write('external.json', { cues: [{ start: 0, end: 1, text: '已改', speaker: 'A' }] });
  await assert.rejects(saveProject(f.path, second), { statusCode: 409 });
  const third = await loadProject(f.path);
  third.subtitles[0].text = '再次修改';
  const fourth = await saveProject(f.path, third);
  assert.equal(fourth.subtitles[0].speaker, 'A');
  fourth.subtitles = [];
  const silent = await saveProject(f.path, fourth);
  assert.deepEqual(silent.subtitles, []);
  assert.deepEqual(loadOrBuildSubtitles(JSON.parse(readFileSync(f.path)), f.dir), []);
  assert.equal(JSON.parse(readFileSync(join(f.dir, 'external.json'))).cues[0].text, '已改');
});

test('unsuitable time ranges, empty cuts, protected settings and file references never reach disk', async t => {
  const f = fixture(t);
  const intact = readFileSync(f.path, 'utf8');
  for (const edit of [
    e => e.episode.video = 'other.mp4',
    e => e.episode.subtitleCues = [],
    e => e.episode.scenes[0].image = './other.png',
    e => e.episode.audio = { bgm: 'elsewhere.mp3' },
    e => e.episode.scenes[0].from = 3,
    e => e.episode.scenes[0].omitted = true,
    e => { e.episode.scenes[0].to = 1; e.episode.scenes.push({ id: 'S02', mode: 'speaker', from: 1, to: 2, clip: { src: 'other.mp4' } }); },
    e => e.subtitles.push({ start: 0.6, end: 1.6, text: '重叠' }),
  ]) {
    const draft = await loadProject(f.path);
    edit(draft);
    await assert.rejects(saveProject(f.path, draft), { statusCode: 422 });
    assert.equal(readFileSync(f.path, 'utf8'), intact);
  }
  assert.equal(existsSync(f.path + '.editor-lock'), false);
});

test('sentence cuts preserve complex camera scenes and source cues and reject an empty union before saving', async t => {
  const scene = { id: 'A', mode: 'speaker', from: 0, to: 1, clip: { src: 'demo.mp4', from: 1.2 }, omitted: true };
  const next = { id: 'B', mode: 'speaker', from: 1, to: 2, clipAnnotations: [{ at: 1, text: 'Demo' }] };
  const f = fixture(t, { scenes: [scene, next], subtitles: 'external.json' });
  const source = [{ start: 0.5, end: 1.4, text: 'Retake', speaker: 'A' }, { start: 1.4, end: 2, text: 'Last' }];
  f.write('external.json', source);
  const first = await loadProject(f.path);
  first.subtitles[0].omitted = true;
  const edited = await saveProject(f.path, first);
  assert.equal((await loadProject(f.path)).subtitles[0].omitted, true);
  assert.deepEqual(edited.episode.scenes, [scene, next]);
  const invalid = structuredClone(edited);
  invalid.subtitles[1].omitted = true;
  await assert.rejects(saveProject(f.path, invalid), /保留一帧/);
  invalid.subtitles[1].omitted = 1;
  await assert.rejects(saveProject(f.path, invalid), /布尔值/);
  delete edited.subtitles[0].omitted;
  const restored = await saveProject(f.path, edited);
  assert.deepEqual(restored.subtitles, source);
  assert.deepEqual(restored.episode.scenes, [scene, next]);
  assert.deepEqual(JSON.parse(readFileSync(join(f.dir, 'external.json'))), source);
});

test('editing a numbered episode title updates the associated opening plate', async t => {
  const f = fixture(t, { title: 'EP01 · 初稿', scenes: [{ mode: 'speaker', from: 0, to: 2, opening: { titlePlate: { episode: 'EP01', title: '初稿' } } }] });
  const draft = await loadProject(f.path);
  draft.episode.title = 'EP02 · 定稿';
  const saved = await saveProject(f.path, draft);
  assert.deepEqual(saved.episode.scenes[0].opening.titlePlate, { episode: 'EP02', title: '定稿' });
});

test('two sessions with the same starting revision cannot overwrite each other', async t => {
  const f = fixture(t);
  const a = await loadProject(f.path);
  const b = structuredClone(a);
  a.episode.title = '第一个';
  b.episode.title = '第二个';
  const results = await Promise.allSettled([saveProject(f.path, a), saveProject(f.path, b)]);
  assert.equal(results[0].status, 'fulfilled');
  assert.equal(results[1].reason.statusCode, 409);
  assert.equal((await loadProject(f.path)).episode.title, '第一个');
});

test('undo after saving can restore old external scene references, subtitle text and opening title', async t => {
  const f = fixture(t, {
    title: '初稿',
    scenes: [
      { id: 'A', mode: 'speaker', from: 0, to: 1, opening: { titlePlate: { episode: 'EP01', title: '初稿' } } },
      { id: 'B', mode: 'speaker', from: 1, to: 2, image: './already-approved.png' },
    ],
  });
  const before = await loadProject(f.path);
  const edited = structuredClone(before);
  edited.episode.title = '编辑后';
  edited.episode.scenes.length = 1;
  edited.episode.scenes[0].to = 2;
  edited.subtitles[0].text = '另一个版本';
  const merged = await saveProject(f.path, edited);
  const restored = await saveProject(f.path, { ...before, revision: merged.revision });
  assert.deepEqual(restored.episode, before.episode);
  assert.deepEqual(restored.subtitles, before.subtitles);
});

test('replacing declared footage, images, branding and caption sources expires an open edit', async t => {
  const f = fixture(t, { audio: false, dryVideo: 'dry.mp4', sticker: 'brand.png', avatar: 'avatar.jpg', subtitles: 'cues.json' });
  const names = ['image.png', 'before.png', 'after.png', 'list.png', 'item.png', 'preview.png', 'preview-after.png', 'sticker.png'];
  Object.assign(f.episode.scenes[0], {
    image: pathToFileURL(join(f.dir, names[0])).href,
    beforeImage: names[1], afterImage: names[2], images: [names[3]], items: [{ image: names[4] }],
    preview: { image: names[5], afterImage: names[6] }, slip: { sticker: names[7] }, clip: { src: 'screen.mp4' },
  });
  f.write('episode.json', f.episode);
  f.write('cues.json', { cues: [] });
  for (const file of [...names, 'screen.mp4', 'dry.mp4', 'brand.png', 'avatar.jpg', 'transcript.json', 'fixes.json', 'cues.json']) {
    const first = await loadProject(f.path);
    if (file.endsWith('.json')) {
      // Changing formatting preserves the resolved cue array.
      const prior = readFileSync(join(f.dir, file), 'utf8');
      writeFileSync(join(f.dir, file), prior + '\n');
    } else writeFileSync(join(f.dir, file), 'replacement media');
    assert.notEqual((await loadProject(f.path)).revision, first.revision, file);
    await assert.rejects(saveProject(f.path, first), { statusCode: 409 });
  }
  const last = await loadProject(f.path);
  writeFileSync(join(f.dir, 'unrelated.txt'), 'scratch notes');
  assert.equal((await loadProject(f.path)).revision, last.revision);
});

test('revisions track selected BGM stems, SFX alias targets, catalog changes and direct music files', async t => {
  const f = fixture(t, {
    audio: { libraryDir: '.', bgm: 'bed-alias', useBedStem: true },
    scenes: [{ id: 'S01', from: 0, to: 2, mode: 'speaker', sfx: [{ id: 'cue-alias', at: 1 }] }],
  });
  f.write('catalog.json', {
    bgm: [{ id: 'bed', aliases: ['bed-alias'], license: 'CC0-1.0', bedLoopPath: 'bed.wav', path: 'unused.wav' }],
    sfx: [{ id: 'cue', aliases: ['cue-alias'], path: 'cue.wav' }],
  });
  for (const name of ['bed.wav', 'cue.wav']) {
    const first = await loadProject(f.path);
    writeFileSync(join(f.dir, name), 'updated');
    await assert.rejects(saveProject(f.path, first), { statusCode: 409 });
  }
  const first = await loadProject(f.path);
  writeFileSync(join(f.dir, 'unused.wav'), 'unused alternate mix');
  assert.equal((await loadProject(f.path)).revision, first.revision);
  f.write('catalog.json', { bgm: [], sfx: [] });
  await assert.rejects(saveProject(f.path, first), { statusCode: 409 });
  f.episode.audio.bgm = './custom.mp3';
  f.write('episode.json', f.episode);
  const custom = await loadProject(f.path);
  writeFileSync(join(f.dir, 'custom.mp3'), 'new track');
  await assert.rejects(saveProject(f.path, custom), { statusCode: 409 });
});

test('image selections persist per use and can only address layers carried by the project', async t => {
  const scenes = ['first', 'second'].map((id, i) => ({
    id, from: i, to: i + 1, mode: 'speaker', template: 'splitStage', image: './card.png',
  }));
  const f = fixture(t, { scenes, audio: false, sticker: false, avatar: false });
  const original = await loadProject(f.path);
  assert.equal(original.imageLayers.length, 2);
  assert.equal(original.imageLayers[0].thumbnailUrl, original.imageLayers[1].thumbnailUrl);
  assert.equal(resolveProjectImage(f.path, original.imageLayers[0].thumbnailUrl), join(f.dir, 'card.png'));
  assert.throws(() => resolveProjectImage(f.path, '/media/image/not-in-project'), { statusCode: 404 });
  const draft = structuredClone(original);
  draft.episode.scenes[0].hiddenImages = ['image'];
  const saved = await saveProject(f.path, draft);
  assert.deepEqual(saved.imageLayers.map(im => im.hidden), [true, false]);
  assert.equal(saved.episode.scenes[0].image, scenes[0].image);
  for (const update of [
    ep => ep.scenes[1].hiddenImages = ['not-a-layer'],
    ep => ep.scenes[1].hiddenImages = ['image', 'image'],
    ep => ep.scenes[1].hiddenImages = 5,
    ep => ep.hiddenImages = ['image'],
    ep => ep.omittedSfx = ['unknown'],
    ep => ep.scenes[0].image = 'other-file.png',
  ]) {
    const invalid = structuredClone(saved);
    update(invalid.episode);
    await assert.rejects(saveProject(f.path, invalid), { statusCode: 422 });
  }
  delete saved.episode.scenes[0].hiddenImages;
  const restored = await saveProject(f.path, saved);
  assert.deepEqual(restored.episode.scenes, scenes);
  assert.deepEqual(restored.imageLayers, original.imageLayers);
});

test('saving library selections changes the music and one effect, with protected paths and undo', async t => {
  const f = fixture(t, {
    audio: { libraryDir: '.', bgm: false },
    scenes: [{ id: 'A', mode: 'speaker', from: 0, to: 2, sfx: [{ id: 'tap', at: 0.3 }, { id: 'tap', at: 1.3 }] }],
  }, { video: true });
  function asset(id) {
    const bytes = Buffer.from(id);
    writeFileSync(join(f.dir, id + '.wav'), bytes);
    return { id, title: id.toUpperCase(), path: id + '.wav', license: 'CC0-1.0',
      duration: 0.2, sha256: createHash('sha256').update(bytes).digest('hex') };
  }
  f.write('catalog.json', { bgm: [asset('bed')], sfx: [asset('tap'), asset('ding')] });
  const before = await loadProject(f.path);
  assert.equal(before.livePreview.bgm, null);
  assert.ok(before.livePreview.bgmMix.gain > 0);
  const [first, second] = before.sfxLayers;
  assert.equal(second.assetId, 'tap');
  for (const edit of [
    ep => setEpisodeBgm(ep, 'tap'),
    ep => { setEpisodeBgm(ep, 'bed'); ep.audio.libraryDir = '/'; },
    ep => { ep.sfxReplacements = { [first.key]: 'bed' }; },
    ep => { ep.sfxReplacements = { missing: 'ding' }; },
    ep => { ep.bgmTiming = { from: -0.1, to: 1, offset: 0 }; },
    ep => { ep.bgmTiming = { from: 0, to: 2.1, offset: 0 }; },
    ep => { ep.sfxTimings = { missing: { from: 0, to: 1, offset: 0 } }; },
    ep => { ep.sfxTimings = { [first.key]: { from: 0.4, to: 0.4, offset: 0 } }; },
    ep => { ep.sfxTimings = { [first.key]: { from: 0.4, to: 1, offset: -0.2 } }; },
    ep => { ep.sfxTimings = { [first.key]: { from: 0.4, to: 1, offset: 0, url: '/any.wav' } }; },
  ]) {
    const request = structuredClone(before);
    edit(request.episode);
    await assert.rejects(saveProject(f.path, request), { statusCode: 422 });
  }
  const request = structuredClone(before);
  setEpisodeBgm(request.episode, 'bed');
  request.episode.sfxReplacements = { [first.key]: 'ding' };
  request.episode.bgmTiming = { from: 0.2, to: 1.5, offset: 0.4 };
  request.episode.sfxTimings = { [first.key]: { from: 0.7, to: 1.2, offset: 0.1 } };
  const saved = await saveProject(f.path, request);
  assert.equal(saved.livePreview.bgm.title, 'BED');
  assert.equal(saved.livePreview.bgm.from, 0.2);
  assert.equal(saved.livePreview.bgm.to, 1.5);
  assert.equal(saved.livePreview.bgm.offset, 0.4);
  const moved = saved.sfxLayers.find(layer => layer.key === first.key);
  assert.deepEqual([moved.from, moved.to, moved.offset], [0.7, 1.2, 0.1]);
  assert.equal(saved.livePreview.bgm.id, 'bed');
  assert.deepEqual(saved.sfxLayers.map(layer => [layer.key, layer.sourceId, layer.assetId]),
    [[first.key, 'tap', 'ding'], [second.key, 'tap', 'tap']]);
  assert.deepEqual(await loadProject(f.path), saved);
  assert.deepEqual(await saveProject(f.path, { ...before, revision: saved.revision }), before);

  f.episode.audio = { enabled: false, libraryDir: '.' };
  f.write('episode.json', f.episode);
  const disabled = await loadProject(f.path);
  const choose = structuredClone(disabled);
  setEpisodeBgm(choose.episode, 'bed');
  const musicOnly = await saveProject(f.path, choose);
  assert.equal(musicOnly.livePreview.bgm.id, 'bed');
  assert.deepEqual(musicOnly.sfxLayers, []);
  assert.deepEqual(await saveProject(f.path, { ...disabled, revision: musicOnly.revision }), disabled);
});

test('undo can preview the original custom score, and replacing its bytes revokes the old URL', async t => {
  const bytes = Buffer.from('custom score fixture');
  const f = fixture(t, { audio: { bgm: './custom.wav', bgmLicense: 'CC0-1.0',
    bgmSha256: createHash('sha256').update(bytes).digest('hex') } }, { video: true });
  const file = join(f.dir, 'custom.wav');
  writeFileSync(file, bytes);
  const before = await loadProject(f.path);
  const url = before.bgm.url;
  assert.equal(before.bgm.title, 'custom.wav');
  const removed = structuredClone(before);
  setEpisodeBgm(removed.episode, false);
  const saved = await saveProject(f.path, removed);
  assert.equal(saved.bgm, null);
  assert.equal(resolvePreviewMedia(f.path, url), file);
  writeFileSync(file, 'replacement');
  assert.throws(() => resolvePreviewMedia(f.path, url), { statusCode: 404 });
  const restored = await saveProject(f.path, { ...before, revision: saved.revision });
  assert.ok(restored.bgm.unavailable);
  assert.equal(restored.bgm.url, undefined);
});

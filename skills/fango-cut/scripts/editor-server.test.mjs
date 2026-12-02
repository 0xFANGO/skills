import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { startEditor } from './editor-server.mjs';

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'fango-editor-http-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const episode = join(dir, 'episode.json');
  const media = join(dir, 'source.mp4');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=s=64x96:r=10:d=1',
    '-f', 'lavfi', '-i', 'sine=frequency=220:duration=1', '-c:v', 'libx264', media]);
  const initial = { title: '测试', video: 'source.mp4', fps: 10, duration: 1, audio: false, scenes: [{ id: 'one', mode: 'speaker', from: 0, to: 1 }] };
  await writeFile(episode, JSON.stringify(initial));
  return { dir, episode, media, initial };
}

function client(editor) {
  const get = (route, opts) => fetch(editor.url + route, opts);
  const send = (route, body, method = 'POST') => get(route, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const json = async route => (await get(route)).json();
  async function startJob(body) {
    const response = await send('/api/jobs', body);
    assert.equal(response.status, 202);
    return '/api/jobs/' + (await response.json()).id;
  }
  async function finish(route) {
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      const job = await json(route);
      if (job.state !== 'running') return job;
      await sleep(20);
    }
    assert.fail('worker failed to finish');
  }
  return { get, send, json, startJob, finish };
}

test('only explicit exports run, repeated requests share a movie, and completed downloads survive restart', async t => {
  const { dir, episode, media } = await fixture(t);
  // Exercise real process, status and download boundaries without running HyperFrames for each failure case.
  const worker = join(dir, 'compose-double.mjs');
  await writeFile(worker, `
    import { copyFileSync, existsSync, writeFileSync } from 'node:fs';
    import { dirname, join } from 'node:path';
    import { setTimeout as sleep } from 'node:timers/promises';
    const [episode, flag, output] = process.argv.slice(2);
    if (flag === '--render') {
      while (!existsSync(join(dirname(episode), 'release'))) await sleep(15);
      copyFileSync(join(dirname(episode), 'source.mp4'), output); writeFileSync(output.replace(/\\.mp4$/, '.srt'), 'current cues');
      console.log('render finished');
    } else if (flag === '--frame') {
      if (process.argv.at(-2) !== '--at' || process.argv.at(-1) !== '0.4') process.exit(2);
      writeFileSync(output, 'current frame');
    } else if (flag === '--audio-preview') {
      console.log(JSON.stringify({enabled: false, mode: 'dry-audio'}));
    } else process.exit(1);
  `);
  const editor = await startEditor(episode, { composeScript: worker });
  t.after(() => editor.close());
  const { get, send, json, startJob, finish } = client(editor);
  const project = await (await get('/api/project')).json();
  assert.ok(project.revision);
  const peaks = await (await get('/api/waveform')).json();
  assert.equal(peaks.length, 80);
  assert.ok(peaks.some(value => value > 0));
  assert.deepEqual(await (await get('/api/waveform')).json(), peaks);
  assert.equal((await get('/')).status, 200);
  const sharedCuts = await get('/edit-cuts.mjs');
  assert.equal(sharedCuts.status, 200);
  assert.match(sharedCuts.headers.get('content-type'), /javascript/);
  assert.equal((await get('/api/project', { headers: { Origin: 'https://other.example' } })).status, 403);
  const source = await get('/media/source', { headers: { Range: 'bytes=0-63' } });
  assert.equal(source.status, 206);
  assert.match(source.headers.get('content-range'), /^bytes 0-63\//);
  assert.deepEqual(Buffer.from(await source.arrayBuffer()), (await readFile(media)).subarray(0, 64));
  assert.equal((await get('/media/source', { headers: { Range: 'bytes=-0' } })).status, 416);
  assert.equal((await send('/api/jobs', { action: 'frame', revision: project.revision, at: 1 })).status, 400);
  assert.equal((await send('/api/jobs', { action: 'check', revision: 'old' })).status, 409);
  const body = { revision: project.revision, action: 'render' };
  assert.deepEqual(await json('/api/jobs'), { artifacts: [], preview: null });
  await assert.rejects(readdir(join(dir, 'editor-exports')), { code: 'ENOENT' });
  const [route, duplicate] = await Promise.all([startJob(body), startJob(body)]);
  assert.equal(duplicate, route);
  const status = await json('/api/jobs');
  assert.equal(status.latest.state, 'running');
  assert.equal(status.preview, null);
  assert.equal(route, '/api/jobs/' + status.latest.id);
  assert.equal(await startJob(body), route);
  assert.equal((await send('/api/project', project, 'PUT')).status, 200);
  await writeFile(join(dir, 'release'), '');
  const job = await finish(route);
  assert.equal(job.state, 'done', job.log);
  const restored = await (await get('/api/jobs')).json();
  assert.equal(restored.artifacts[0].url, job.url);
  assert.equal(restored.latest.id, job.id);
  assert.match(job.log, /render finished/);
  assert.equal(restored.preview.hasAudio, true);
  assert.equal(restored.preview.duration, 1);
  assert.equal(restored.preview.revision, project.revision);
  assert.deepEqual(Buffer.from(await (await get(job.url)).arrayBuffer()), await readFile(media));
  assert.equal(await (await get(job.srtUrl)).text(), 'current cues');
  assert.equal((await get(route + '/episode.json')).status, 404);
  assert.equal(await startJob(body), route);
  assert.equal((await readdir(join(dir, 'editor-exports'))).length, 1);
  const frame = await finish(await startJob({ ...body, action: 'frame', at: 0.4 }));
  assert.equal(frame.state, 'done', frame.log);
  assert.equal(await (await get(frame.url)).text(), 'current frame');
  const silent = await finish(await startJob({ ...body, action: 'audio' }));
  assert.equal(silent.state, 'error');
  assert.equal(silent.url, undefined);
  assert.match(silent.log, /试听/);
  const failed = await finish(await startJob({ ...body, action: 'check' }));
  assert.equal(failed.state, 'error');
  await rm(join(dir, 'release'));
  await editor.close();
  const reopened = await startEditor(episode, { composeScript: worker });
  t.after(() => reopened.close());
  const next = client(reopened);
  assert.equal((await next.json('/api/jobs')).preview.id, job.id);
  assert.equal((await next.get(job.url, { headers: { Range: 'bytes=0-15' } })).status, 206);

  project.episode.title = '新一版';
  const saved = await next.send('/api/project', project, 'PUT');
  assert.equal(saved.status, 200);
  const revised = await saved.json();
  assert.notEqual(revised.revision, project.revision);
  assert.equal((await next.json('/api/jobs')).preview, null);
  assert.equal((await next.get(job.url, { method: 'HEAD' })).status, 200);
  assert.equal((await next.json('/api/jobs')).latest.id, job.id);
  const canceledRoute = await next.startJob({ action: 'render', revision: revised.revision });
  revised.episode.title = '改在导出过程中';
  const newer = await (await next.send('/api/project', revised, 'PUT')).json();
  assert.equal((await next.finish(canceledRoute)).state, 'error');
  assert.equal((await next.json('/api/jobs')).latest.id, canceledRoute.split('/').pop());
  const staleRoute = await next.startJob({ action: 'render', revision: newer.revision });
  await writeFile(episode, JSON.stringify({ ...newer.episode, title: 'external edit' }));
  await writeFile(join(dir, 'release'), '');
  const stale = await next.finish(staleRoute);
  assert.equal(stale.state, 'error');
  assert.equal(stale.url, undefined);
  assert.equal((await next.json('/api/jobs')).preview, null);
  // Another session starts on a different revision. Exporting the original
  // revision later reuses its saved file.
  await reopened.close();
  const third = await startEditor(episode, { composeScript: worker });
  t.after(() => third.close());
  const later = client(third);
  const current = await later.json('/api/project');
  current.episode.title = '测试';
  const undo = await (await later.send('/api/project', current, 'PUT')).json();
  assert.equal(undo.revision, body.revision);
  assert.equal(await later.startJob(body), route);
});

test('supplied movies require sound and the edited duration; the CLI immediately serves the copied movie', async t => {
  const { dir, episode, initial, media } = await fixture(t);
  const cues = [
    { start: 0, end: 0.3, text: '前' },
    { start: 0.3, end: 0.7, text: '剪掉', omitted: true },
    { start: 0.7, end: 1, text: '后' },
  ];
  await writeFile(episode, JSON.stringify({ ...initial, subtitleCues: cues }));
  const movie = join(dir, 'finished.mp4'), silent = join(dir, 'silent.mp4');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-i', media, '-t', '0.6', '-c:v', 'libx264', '-c:a', 'aac', movie]);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-i', movie, '-an', '-c:v', 'copy', silent]);
  await assert.rejects(() => startEditor(episode, { previewPath: silent }), /音轨/);
  await assert.rejects(() => startEditor(episode, { previewPath: media }), /时长/);

  const proc = spawn(process.execPath, [fileURLToPath(new URL('./editor-server.mjs', import.meta.url)), episode, '--port', '0', '--preview', movie],
    { stdio: ['ignore', 'pipe', 'pipe'] });
  const closed = once(proc, 'close');
  t.after(async () => { if (proc.exitCode === null) proc.kill(); await closed; });
  const url = await new Promise((resolve, reject) => {
    let log = '';
    proc.stdout.on('data', bytes => {
      log += bytes;
      const found = log.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (found) resolve(found[0]);
    });
    proc.stderr.on('data', bytes => { log += bytes; });
    proc.once('error', reject);
    proc.once('close', () => reject(new Error(log)));
  });
  const api = client({ url });
  const { preview } = await api.json('/api/jobs');
  assert.equal(preview.state, 'done');
  assert.equal(preview.hasAudio, true);
  assert.equal(preview.duration, 0.6);
  const movieBytes = await readFile(movie);
  await rm(movie);
  assert.deepEqual(Buffer.from(await (await api.get(preview.url)).arrayBuffer()), movieBytes);
  const srt = await (await api.get(preview.srtUrl)).text();
  assert.match(srt, /00:00:00,300 --> 00:00:00,600\n后/);
  assert.doesNotMatch(srt, /剪掉/);
});

test('successive edits and playback create no jobs until one export produces the final picture, sound and captions', async t => {
  const { dir, episode, initial } = await fixture(t);
  const cues = [
    { start: 0, end: 0.3, text: '前' },
    { start: 0.3, end: 0.7, text: '中' },
    { start: 0.7, end: 1, text: '后' },
  ];
  await writeFile(episode, JSON.stringify({ ...initial, videoPrecomposed: true, frameChrome: false,
    audioComfort: false, sticker: false, avatar: false, subtitleCues: cues }));
  const editor = await startEditor(episode);
  t.after(() => editor.close());
  const api = client(editor);
  let draft = await api.json('/api/project');
  assert.equal((await api.json('/api/jobs')).latest, undefined);

  draft.episode.title = '第一版';
  let response = await api.send('/api/project', draft, 'PUT');
  assert.equal(response.status, 200);
  draft = await response.json();
  assert.equal((await api.json('/api/jobs')).latest, undefined);
  draft.subtitles[1].omitted = true;
  response = await api.send('/api/project', draft, 'PUT');
  assert.equal(response.status, 200);
  const saved = await response.json();
  assert.equal((await api.get('/media/source', { headers: { Range: 'bytes=0-127' } })).status, 206);
  assert.equal((await api.get('/preview/stage.html')).status, 200);
  assert.deepEqual(await api.json('/api/jobs'), { artifacts: [], preview: null });
  await assert.rejects(readdir(join(dir, 'editor-exports')), { code: 'ENOENT' });
  const route = await api.startJob({ action: 'render', revision: saved.revision });
  const done = await api.finish(route);
  assert.equal(done.state, 'done', done.log);
  assert.equal((await readdir(join(dir, 'editor-exports'))).length, 1);
  assert.equal(done.revision, saved.revision);
  assert.equal(done.hasAudio, true);
  assert.equal(done.duration, 0.6);
  assert.equal((await api.json('/api/jobs')).preview.id, done.id);
  const srt = await (await api.get(done.srtUrl)).text();
  assert.match(srt, /00:00:00,300 --> 00:00:00,600\n后/);
  assert.doesNotMatch(srt, /中/);
  const downloaded = join(dir, 'download.mp4');
  await writeFile(downloaded, Buffer.from(await (await api.get(done.url)).arrayBuffer()));
  const pcm = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', downloaded, '-vn', '-ac', '1', '-ar', '48000', '-f', 's16le', '-']);
  assert.ok(pcm.length >= 0.59 * 48000 * 2 && pcm.some(byte => byte !== 0));
});

test('live stage uses project geometry and streams only the current project’s separate sound effects', async t => {
  const { dir, episode, media, initial } = await fixture(t);
  const sound = join(dir, 'click.wav');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=600:duration=0.1', sound]);
  await writeFile(join(dir, 'catalog.json'), JSON.stringify({
    sfx: [{ id: 'click', path: 'click.wav', duration: 0.1, license: 'CC0-1.0' }],
  }));
  const scene = { ...initial.scenes[0], template: 'splitStage', image: 'overlay.png', hiddenImages: ['image'],
    sfx: [{ id: 'click', at: 0.25 }], sfxReplace: true };
  await writeFile(episode, JSON.stringify({
    ...initial, audio: { libraryDir: '.', bgm: false }, scenes: [scene], orientation: 'portrait',
  }));
  const editor = await startEditor(episode, { previewPath: media });
  t.after(() => editor.close());
  const { get, json } = client(editor);
  const project = await json('/api/project');
  const live = project.livePreview;
  assert.deepEqual(live.sourceSize, { width: 64, height: 96 });
  const { normal, withoutImage } = live.placements[0];
  assert.ok(normal.splitGeo);
  assert.ok(withoutImage.dest.h > normal.dest.h);
  assert.ok(Number.isFinite(normal.subtitle.yRatio));
  assert.equal(live.bgm, null);
  const effect = project.sfxLayers[0];
  assert.ok(effect.gain > 0);
  assert.match(effect.url, /^\/media\/preview\/[a-f0-9]{64}$/);
  const chunk = await get(effect.url, { headers: { Range: 'bytes=0-3' } });
  assert.equal(chunk.status, 206);
  assert.equal(chunk.headers.get('Content-Type'), 'audio/wav');
  assert.equal(await chunk.text(), 'RIFF');
  assert.equal((await get('/media/preview/catalog.json')).status, 404);
  const stage = await get('/preview/stage.html');
  assert.equal(stage.headers.get('Content-Security-Policy'), "frame-ancestors 'self'");
  const html = await stage.text();
  assert.ok(html.includes('window.initStage'));
  assert.ok(!html.includes('/* FANGO_THEME */'));
  for (const asset of ['scenes.js', 'opening-card.js', 'image-layers.mjs', 'float-visual.css', 'theme.css']) {
    assert.equal((await get('/preview/' + asset)).status, 200);
  }
  assert.equal((await get('/preview/episode.json')).status, 404);
  await writeFile(episode, JSON.stringify(initial));
  assert.equal((await get(effect.url)).status, 404);
});


test('audition verified Eagle and local catalog tracks with the project mix variant, even when audio is disabled', async t => {
  const { dir, episode, initial } = await fixture(t);
  const library = join(dir, 'sounds');
  await mkdir(library);
  const wav = frequency => execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i',
    'sine=frequency=' + frequency + ':duration=0.3', '-f', 'wav', '-']);
  const sha = bytes => createHash('sha256').update(bytes).digest('hex');
  const full = wav(240), bed = wav(320), hit = wav(720);
  const fields = { license: 'CC0-1.0', duration: 0.3 };
  const sound = { ...fields, id: 'tap', title: '轻点', path: 'tap.wav', sha256: sha(hit), category: 'ui', aliases: ['click'], moods: ['bright'] };
  await writeFile(join(library, 'full.wav'), full);
  await writeFile(join(library, 'bed.wav'), bed);
  await writeFile(join(library, 'tap.wav'), hit);
  await writeFile(join(dir, 'outside.wav'), hit);
  await symlink(join(dir, 'outside.wav'), join(library, 'shortcut.wav'));
  const catalog = {
    bgm: [{ ...fields, id: 'calm/strings', title: 'Strings', path: 'full.wav', bedLoopPath: 'bed.wav',
      sha256: sha(full), stemsSha256: { loopBed60: sha(bed) }, eagle: { fullLoopItemId: 'full-item', bedLoopItemId: 'bed-item' } },
      { ...fields, id: 'off', path: 'full.wav', sha256: sha(full) }],
    sfx: [sound, { ...sound, id: 'bad-license', license: 'CC-BY-NC' },
      { ...sound, id: 'bad-hash', sha256: sha(full) }, { ...sound, id: 'missing', path: 'gone.wav' },
      { ...sound, id: 'outside', path: '../outside.wav' }, { ...sound, id: 'link', path: 'shortcut.wav' }],
  };
  await writeFile(join(library, 'catalog.json'), JSON.stringify(catalog));
  const episodeWith = async useBedStem => writeFile(episode, JSON.stringify({ ...initial, audio: { enabled: false, libraryDir: 'sounds', useBedStem } }));
  await episodeWith(true);
  const editor = await startEditor(episode, { composeScript: join(dir, 'unused.mjs') });
  t.after(() => editor.close());
  const { get, json } = client(editor);
  const listing = await json('/api/audio-library');
  assert.equal(listing.source, 'mixed');
  assert.deepEqual(listing.bgm.map(row => row.id), ['calm/strings']);
  assert.deepEqual(listing.sfx.map(row => row.id), ['tap']);
  const music = listing.bgm[0], effect = listing.sfx[0];
  assert.deepEqual([music.id, music.eagleId, music.source, music.category], ['calm/strings', 'bed-item', 'eagle', 'calm']);
  assert.deepEqual([effect.title, effect.source, effect.duration, effect.category], ['轻点', 'local', 0.3, 'ui']);
  assert.deepEqual([...effect.tags].sort(), ['bright', 'click']);
  assert.ok(Number.isFinite(effect.gain) && effect.gain > 0);
  assert.equal(JSON.stringify(listing).includes(dir), false);
  const slice = await get(music.url, { headers: { Range: 'bytes=48-127' } });
  assert.equal(slice.status, 206);
  assert.equal(slice.headers.get('Content-Type'), 'audio/wav');
  assert.deepEqual(Buffer.from(await slice.arrayBuffer()), bed.subarray(48, 128));
  const head = await get(effect.url, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(Number(head.headers.get('Content-Length')), hit.length);
  assert.equal((await get('/media/library/not-a-track')).status, 404);

  const draft = await json('/api/project');
  draft.episode.audio = { ...draft.episode.audio, enabled: true, sfx: false, bgm: music.id };
  const saved = await client(editor).send('/api/project', draft, 'PUT');
  assert.equal(saved.status, 200, await saved.text());
  assert.deepEqual(await json('/api/jobs'), { artifacts: [], preview: null });
  await assert.rejects(readdir(join(dir, 'editor-exports')), { code: 'ENOENT' });

  await episodeWith(false);
  const fullTrack = (await json('/api/audio-library')).bgm[0];
  assert.deepEqual([fullTrack.eagleId, fullTrack.url !== music.url], ['full-item', true]);
  assert.deepEqual(Buffer.from(await (await get(fullTrack.url)).arrayBuffer()), full);

  const receipt = { items: { 'sfx:tap': { eagleId: 'fx-item', sha256: sha(hit), catalogId: 'tap', folderPath: 'Audio/FX' } } };
  await writeFile(join(library, 'eagle-sync-receipt.json'), JSON.stringify(receipt));
  const synced = await json('/api/audio-library');
  assert.deepEqual([synced.source, synced.sfx[0].eagleId, synced.sfx[0].folderPath], ['eagle', 'fx-item', 'Audio/FX']);
  await writeFile(join(library, 'tap.wav'), full);
  assert.equal((await get(effect.url)).status, 404);
  await rm(join(library, 'catalog.json'));
  assert.deepEqual(await json('/api/audio-library'), { source: 'unavailable', bgm: [], sfx: [] });
});

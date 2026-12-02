import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { startEditor } from './editor-server.mjs';

test('local editor serves seekable media, serializes revisioned work, and links only completed outputs', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'fango-editor-http-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const episode = join(dir, 'episode.json');
  const media = join(dir, 'source.mp4');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=s=64x96:r=10:d=1',
    '-f', 'lavfi', '-i', 'sine=frequency=220:duration=1', '-c:v', 'libx264', media]);
  const initial = { title: '测试', video: 'source.mp4', fps: 10, duration: 1, audio: false, scenes: [{ id: 'one', mode: 'speaker', from: 0, to: 1 }] };
  await writeFile(episode, JSON.stringify(initial));
  // Exercise real process, status and download boundaries without running HyperFrames for each failure case.
  const worker = join(dir, 'compose-double.mjs');
  await writeFile(worker, `
    import { existsSync, writeFileSync } from 'node:fs';
    import { dirname, join } from 'node:path';
    import { setTimeout as sleep } from 'node:timers/promises';
    const [episode, flag, output] = process.argv.slice(2);
    if (flag === '--render') {
      while (!existsSync(join(dirname(episode), 'release'))) await sleep(15);
      writeFileSync(output, 'current video'); writeFileSync(output.replace(/\\.mp4$/, '.srt'), 'current cues');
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
  const get = (route, opts) => fetch(editor.url + route, opts);
  const send = (route, body, method = 'POST') => get(route, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  async function startJob(body) {
    const response = await send('/api/jobs', body);
    assert.equal(response.status, 202);
    return '/api/jobs/' + (await response.json()).id;
  }
  async function finish(route) {
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      const job = await (await get(route)).json();
      if (job.state !== 'running') return job;
      await sleep(20);
    }
    assert.fail('worker failed to finish');
  }
  const project = await (await get('/api/project')).json();
  assert.ok(project.revision);
  const peaks = await (await get('/api/waveform')).json();
  assert.equal(peaks.length, 80);
  assert.ok(peaks.some(value => value > 0));
  assert.deepEqual(await (await get('/api/waveform')).json(), peaks);
  assert.equal((await get('/')).status, 200);
  assert.equal((await get('/api/project', { headers: { Origin: 'https://other.example' } })).status, 403);
  const source = await get('/media/source', { headers: { Range: 'bytes=0-63' } });
  assert.equal(source.status, 206);
  assert.match(source.headers.get('content-range'), /^bytes 0-63\//);
  assert.deepEqual(Buffer.from(await source.arrayBuffer()), (await readFile(media)).subarray(0, 64));
  assert.equal((await get('/media/source', { headers: { Range: 'bytes=-0' } })).status, 416);
  assert.equal((await send('/api/jobs', { action: 'frame', revision: project.revision, at: 1 })).status, 400);
  assert.equal((await send('/api/jobs', { action: 'check', revision: 'old' })).status, 409);
  const body = { revision: project.revision, action: 'render' };
  const route = await startJob(body);
  assert.equal((await send('/api/jobs', body)).status, 409);
  assert.equal((await send('/api/project', project, 'PUT')).status, 409);
  assert.equal((await (await get('/api/jobs')).json()).latest.state, 'running');
  await writeFile(join(dir, 'release'), '');
  const job = await finish(route);
  assert.equal(job.state, 'done', job.log);
  const restored = await (await get('/api/jobs')).json();
  assert.equal(restored.artifacts[0].url, job.url);
  assert.equal(restored.latest.id, job.id);
  assert.match(job.log, /render finished/);
  assert.equal(await (await get(job.url)).text(), 'current video');
  assert.equal(await (await get(job.srtUrl)).text(), 'current cues');
  assert.equal((await get(route + '/episode.json')).status, 404);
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
  const staleRoute = await startJob(body);
  await writeFile(episode, JSON.stringify({ ...initial, title: 'external edit' }));
  await writeFile(join(dir, 'release'), '');
  const stale = await finish(staleRoute);
  assert.equal(stale.state, 'error');
  assert.equal(stale.url, undefined);
  assert.notEqual((await (await get('/api/project')).json()).revision, body.revision);
});

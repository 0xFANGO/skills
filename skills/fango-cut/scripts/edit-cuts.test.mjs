import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { renderEpisode } from './compose.mjs';
import { activeCutRanges, keptRanges, retimeCues } from './edit-cuts.mjs';

const compose = fileURLToPath(new URL('./compose.mjs', import.meta.url));
const ffmpeg = args => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);

test('kept ranges union adjacent cuts, retain timeline gaps and snap to output frames', () => {
  const scenes = [
    { from: 1.49, to: 2.21, omitted: true },
    { from: 0.38, to: 1.47, omitted: true },
    { from: 2.4, to: 2.8, omitted: false },
  ];
  const ranges = keptRanges(scenes, 3, 10);
  assert.deepEqual(ranges, [{ start: 0, end: 0.4 }, { start: 2.2, end: 3 }]);
  assert.throws(() => keptRanges([{ from: 0, to: 3, omitted: true }], 3, 10), /保留/);
  const cues = retimeCues([
    { start: 0.2, end: 0.5, text: 'left' },
    { start: 0.5, end: 1.0, text: 'dropped' },
    { start: 2.1, end: 2.6, text: 'right' },
  ], ranges);
  assert.deepEqual(cues.map(c => [Number(c.start.toFixed(3)), Number(c.end.toFixed(3)), c.text]), [
    [0.2, 0.4, 'left'], [0.4, 0.8, 'right'],
  ]);
});

test('sentence and scene cuts are unioned on the frame grid and restored independently', () => {
  const scenes = [{ mode: 'speaker', from: 1, to: 2, omitted: true }];
  const cues = [{ start: 0.705, end: 1.601, omitted: true }];
  assert.deepEqual(activeCutRanges(scenes, cues, 3, 30), [{ start: 0, end: 0.7 }, { start: 2, end: 3 }]);
  cues[0].omitted = false;
  assert.deepEqual(activeCutRanges(scenes, cues, 3, 30), [{ start: 0, end: 1 }, { start: 2, end: 3 }]);
  scenes[0].omitted = false;
  assert.equal(activeCutRanges(scenes, cues, 3, 30), null);
});

test('precomposed middle cut delivers matching picture frames, voice samples, preview and subtitles', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'cut-preview-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const source = join(dir, 'source.mp4'), voice = join(dir, 'voice.mp4');
  // Each second is distinguishable in both streams. Use a separate dry track
  // to ensure the audition and final render pick the same source of speech.
  ffmpeg(['-f', 'lavfi', '-i', 'color=red:s=64x64:r=10:d=1[r];color=green:s=64x64:r=10:d=1[g];color=blue:s=64x64:r=10:d=1[b];[r][g][b]concat=n=3:v=1:a=0',
    '-f', 'lavfi', '-i', 'sine=frequency=1200:sample_rate=48000:duration=3',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', source]);
  ffmpeg(['-i', source, '-f', 'lavfi', '-i',
    'sine=f=220:r=48000:d=1[a];sine=f=600:r=48000:d=1[b];sine=f=880:r=48000:d=1[c];[a][b][c]concat=n=3:v=0:a=1',
    '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', voice]);
  const manifest = join(dir, 'episode.json');
  writeFileSync(manifest, JSON.stringify({
    title: 'Baked picture', video: 'source.mp4', dryVideo: 'voice.mp4', videoPrecomposed: true,
    audioComfort: false, audio: false, autoReframe: false, sticker: false, avatar: false,
    scenes: [
      { id: 'first', mode: 'speaker', from: 0, to: 0.94 },
      { id: 'drop', mode: 'speaker', from: 0.94, to: 1.4, omitted: true },
      { id: 'last', mode: 'speaker', from: 2.06, to: 3 },
    ],
    subtitleCues: [
      { start: 0.1, end: 0.95, text: 'Before' },
      { start: 1.28, end: 2.06, text: 'Removed', omitted: true },
      { start: 2.06, end: 2.8, text: 'After' },
    ],
  }));
  const original = readFileSync(source);
  await assert.rejects(() => renderEpisode(manifest, source, { skipCheck: true }), /输出文件名/);
  assert.deepEqual(readFileSync(source), original);

  const orphanedSrt = join(dir, 'other.srt');
  writeFileSync(orphanedSrt, 'Independent captions');
  const otherOutput = join(dir, 'other.mp4');
  await assert.rejects(() => renderEpisode(manifest, otherOutput, { skipCheck: true }), /同名字幕/);
  assert.equal(readFileSync(orphanedSrt, 'utf8'), 'Independent captions');
  assert.equal(existsSync(otherOutput), false);

  const out = join(dir, 'final'); // Extensionless output must have a distinct sidecar.
  const result = await renderEpisode(manifest, out, { skipCheck: true });
  assert.equal(result.totalFrames, 18);
  assert.equal(result.srtPath, out + '.srt');
  const srt = readFileSync(result.srtPath, 'utf8');
  assert.match(srt, /00:00:00,100 --> 00:00:00,900\nBefore/);
  assert.match(srt, /00:00:00,900 --> 00:00:01,600\nAfter/);
  assert.doesNotMatch(srt, /Removed/);

  const colors = ffmpeg(['-i', out, '-an', '-vf', 'scale=1:1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-']);
  assert.equal(colors.length, 18 * 3);
  for (let i = 0; i < 18; i++) {
    const [r, g, b] = colors.subarray(i * 3, i * 3 + 3);
    assert.ok(i < 9 ? r > 230 && g < 20 && b < 20 : b > 230 && r < 20 && g < 20, 'frame ' + i);
  }
  const frame = join(dir, 'peek.png');
  assert.throws(() => execFileSync(process.execPath, [compose, manifest, '--frame', frame, '--at', '1.7'], { stdio: 'pipe' }), /已剪掉/);
  execFileSync(process.execPath, [compose, manifest, '--frame', frame, '--at', '2.3']);
  const pixels = file => ffmpeg(['-i', file, '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-']);
  const raw = pixels(frame);
  assert.equal(raw.length, 64 * 64 * 3); // A native baked frame, without a second frame or caption.
  for (let i = 0; i < raw.length; i += 3) assert.ok(raw[i] < 20 && raw[i + 1] < 20 && raw[i + 2] > 230);

  const audition = join(dir, 'mix.wav');
  execFileSync(process.execPath, [compose, manifest, '--audio-preview', audition]);
  for (const file of [out, audition]) {
    const pcm = ffmpeg(['-i', file, '-vn', '-ar', '48000', '-ac', '1', '-f', 's16le', '-']);
    // AAC decoding may leave at most one packet of padding.
    assert.ok(Math.abs(pcm.length / 2 - 1.8 * 48000) <= 1024);
    for (const [start, frequency] of [[0.65, 220], [0.95, 880]]) {
      let crossings = 0;
      for (let i = start * 48000; i < (start + 0.2) * 48000; i++) {
        if (pcm.readInt16LE(i * 2) < 0 && pcm.readInt16LE(i * 2 + 2) >= 0) crossings++;
      }
      assert.ok(Math.abs(crossings / 0.2 - frequency) <= 6, file + ' at ' + start + 's');
    }
  }
  const cleared = JSON.parse(readFileSync(manifest, 'utf8'));
  cleared.subtitleCues = [];
  writeFileSync(manifest, JSON.stringify(cleared));
  await assert.rejects(() => renderEpisode(manifest, otherOutput, { skipCheck: true }), /同名字幕/);
  assert.equal(readFileSync(orphanedSrt, 'utf8'), 'Independent captions');
  assert.equal(existsSync(otherOutput), false);
  const clearedResult = await renderEpisode(manifest, out, { skipCheck: true });
  assert.equal(clearedResult.srtPath, null);
  assert.equal(existsSync(out + '.srt'), false);
  assert.ok(readFileSync(out).length > 0);
});

test('dry voice audition keeps its final syllable after loudness normalization and a middle cut', t => {
  const dir = mkdtempSync(join(tmpdir(), 'cut-loudness-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const source = join(dir, 'voice.mp4');
  ffmpeg(['-f', 'lavfi', '-i', 'color=black:s=32x32:r=24:d=6',
    '-f', 'lavfi', '-i', 'sine=f=520:r=48000:d=6',
    '-af', "volume='0.4+0.3*sin(t*4)':eval=frame", '-c:v', 'libx264', '-c:a', 'aac', source]);
  const episode = join(dir, 'episode.json'), out = join(dir, 'mix.mp3');
  writeFileSync(episode, JSON.stringify({
    theme: 'framed-ip', video: 'voice.mp4', audio: false,
    scenes: [{ from: 0, to: 6, mode: 'speaker' }],
    subtitleCues: [{ start: 1.25, end: 2.375, text: 'Retake', omitted: true }],
  }));
  execFileSync(process.execPath, [compose, episode, '--audio-preview', out]);
  const pcm = ffmpeg(['-i', out, '-ac', '1', '-ar', '48000', '-f', 's16le', '-']);
  assert.equal(pcm.length / (2 * 48000), 4.875);
  const lastSyllable = Array.from({ length: 960 }, (_, i) => pcm.readInt16LE(pcm.length - (i + 1) * 2));
  assert.ok(Math.max(...lastSyllable) > 100, 'last 20ms contains the retained voice');
});

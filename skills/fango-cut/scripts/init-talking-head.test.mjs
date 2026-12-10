import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  collectSentenceBoundaries,
  computeHookEnd,
  buildTalkingHeadSkeleton,
  scaffoldTalkingHeadEpisode,
} from './init-talking-head.mjs';
import { checkEpisode, validateEpisode } from './compose.mjs';

test('computeHookEnd aligns bgmEnterAt cleanly to end of first hook sentence', () => {
  const tr = {
    words: [
      { text: '写', start: 0.1, end: 0.3 },
      { text: '代码', start: 0.3, end: 0.7 },
      { text: '最怕', start: 0.7, end: 1.2 },
      { text: '乱改', start: 1.2, end: 1.9 },
      { text: '。', start: 1.9, end: 2.05 },
      { text: '所以', start: 2.3, end: 2.7 },
      { text: '用', start: 2.7, end: 2.9 },
      { text: 'Git', start: 2.9, end: 3.3 },
      { text: '。', start: 3.3, end: 3.4 },
    ],
  };
  assert.deepEqual(collectSentenceBoundaries(tr), [2.05, 3.4]);
  assert.equal(computeHookEnd(tr, 30), 2.05);
  assert.equal(computeHookEnd(null, 30), 2.2);
  // Sentence boundary at 3.0s inside a 3.6s clip must not be clipped back to duration*0.45
  assert.equal(computeHookEnd({ words: [{ text: '好了。', start: 0.2, end: 3.0 }] }, 3.6), 3.0);
  assert.equal(computeHookEnd({ words: [{ text: '行。', start: 0.2, end: 2.6 }] }, 2.9), 2.6);
});

test('scaffoldTalkingHeadEpisode creates valid framed-ip episode passing checkEpisode across durations', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'init-th-'));
  try {
    const mp4 = join(dir, 'talk.mp4');
    execFileSync('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'color=c=0x554433:s=216x384:r=10:d=24',
      '-f', 'lavfi', '-i', 'sine=frequency=220:sample_rate=44100:duration=24,volume=0.06',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
      mp4,
    ]);
    const trPath = join(dir, 'sample-tr.json');
    writeFileSync(trPath, JSON.stringify({
      words: [
        { text: '先跑通', start: 0.2, end: 1.1 },
        { text: '一件事。', start: 1.1, end: 1.95 },
        { text: '别一上来', start: 2.4, end: 4.5 },
        { text: '搭大团队。', start: 4.5, end: 6.8 },
        { text: '看清楚', start: 7.5, end: 9.2 },
        { text: '三点原因。', start: 9.2, end: 11.1 },
        { text: '最关键的', start: 11.6, end: 13.4 },
        { text: '在后面。', start: 13.4, end: 15.0 },
        { text: '前后一对比', start: 15.6, end: 18.0 },
        { text: '就明白了。', start: 18.0, end: 20.6 },
        { text: '下期再见。', start: 21.0, end: 23.4 },
      ],
    }));

    const outDir = join(dir, 'ep-01');
    const res = scaffoldTalkingHeadEpisode(mp4, {
      outDir,
      title: '先跑通一件事再扩张',
      palette: 'Y2',
      mood: 'story',
      transcriptPath: trPath,
    });

    assert.equal(existsSync(res.epPath), true);
    assert.equal(existsSync(res.fixesPath), true);
    assert.equal(existsSync(res.transcriptPath), true);
    assert.equal(res.bgmEnterAt, 1.95);
    assert.equal(res.sceneCount, 5);

    const ep = JSON.parse(readFileSync(res.epPath, 'utf8'));
    assert.equal(ep.theme, 'framed-ip');
    assert.equal(ep.palette, 'Y2');
    assert.equal(ep.backgroundBokeh, true);
    assert.equal(ep.backgroundStyle, 'studio-warm');
    assert.equal(ep.audio.mood, 'story');
    assert.equal(ep.audio.sfxPack, 'off');
    assert.equal(ep.audio.sfxDensity, 'off');
    assert.equal(ep.scenes.some(s => s.template === 'frostedBeat' && s.bgmPause === true), true);

    const chk = await checkEpisode(res.epPath);
    assert.deepEqual(chk.errors, []);
    assert.deepEqual(chk.qaIssues, []);
    assert.equal(chk.ok, true);

    // Compact 5.2s & ultra-short 1.2s skeleton sanity checks pass validateEpisode
    const shortSkel = buildTalkingHeadSkeleton({ duration: 5.2 });
    assert.equal(shortSkel.scenes.length, 2);
    const ultraShort = buildTalkingHeadSkeleton({ duration: 1.2 });
    assert.equal(ultraShort.scenes.length, 1);
    assert.equal(ultraShort.scenes[0].to, 1.2);
    const valShort = validateEpisode(ultraShort, { duration: 1.2, width: 1080, height: 1920 }, dir, { dryAudio: true });
    assert.deepEqual(valShort.errors, []);
    const micro = buildTalkingHeadSkeleton({ duration: 0.3 });
    assert.equal(micro.scenes[0].to, 0.3);
    assert.deepEqual(validateEpisode(micro, { duration: 0.3, width: 1080, height: 1920 }, dir, { dryAudio: true }).errors, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('buildTalkingHeadSkeleton keeps framed-ip beauty default natural and supports disabling beauty when raw footage is already smoothed', () => {
  const defEp = buildTalkingHeadSkeleton({ title: 'Default Beauty', duration: 10 });
  assert.equal(defEp.beauty, 'natural');
  const offEp = buildTalkingHeadSkeleton({ title: 'Skip Beauty', duration: 10, beauty: 'off' });
  assert.equal(offEp.beauty, 'off');
  const falseEp = buildTalkingHeadSkeleton({ title: 'Skip Beauty Bool', duration: 10, beauty: false });
  assert.equal(falseEp.beauty, 'off');
});

test('scaffoldTalkingHeadEpisode reports usesDemoMascot and respects sticker/avatar overrides without demo warning', () => {
  const dir = mkdtempSync(join(tmpdir(), 'init-th-mascot-'));
  try {
    const mp4 = join(dir, 'talk.mp4');
    execFileSync('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'color=c=0x554433:s=216x384:r=10:d=8',
      '-f', 'lavfi', '-i', 'sine=frequency=220:sample_rate=44100:duration=8,volume=0.06',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
      mp4,
    ]);

    const resDefault = scaffoldTalkingHeadEpisode(mp4, {
      outDir: join(dir, 'ep-default'),
      title: 'Default Demo Mascot',
      skipTranscribe: true,
    });
    assert.equal(resDefault.usesDemoMascot, true);
    const epDefault = JSON.parse(readFileSync(resDefault.epPath, 'utf8'));
    const valDefault = validateEpisode(epDefault, { duration: 8, width: 1080, height: 1920 }, resDefault.workDir, { dryAudio: true });
    assert.deepEqual(valDefault.errors, []);
    assert.ok(valDefault.warnings.some(w => w.includes('demo mascot/avatar')));

    const resDisabled = scaffoldTalkingHeadEpisode(mp4, {
      outDir: join(dir, 'ep-no-mascot'),
      title: 'No Mascot Episode',
      sticker: false,
      avatar: false,
      skipTranscribe: true,
    });
    assert.equal(resDisabled.usesDemoMascot, false);
    const epDisabled = JSON.parse(readFileSync(resDisabled.epPath, 'utf8'));
    assert.equal(epDisabled.sticker, false);
    assert.equal(epDisabled.avatar, false);
    const valDisabled = validateEpisode(epDisabled, { duration: 8, width: 1080, height: 1920 }, resDisabled.workDir, { dryAudio: true });
    assert.deepEqual(valDisabled.errors, []);
    assert.equal(valDisabled.warnings.some(w => w.includes('demo mascot/avatar')), false);

    // Preferred semantic "mascot" field also satisfies demo check without warning
    const resMascot = scaffoldTalkingHeadEpisode(mp4, {
      outDir: join(dir, 'ep-semantic-mascot'),
      title: 'Semantic Mascot Episode',
      mascot: false,
      avatar: false,
      skipTranscribe: true,
    });
    assert.equal(resMascot.usesDemoMascot, false);
    const epMascot = JSON.parse(readFileSync(resMascot.epPath, 'utf8'));
    assert.equal(epMascot.mascot, false);
    assert.equal(epMascot.avatar, false);
    const valMascot = validateEpisode(epMascot, { duration: 8, width: 1080, height: 1920 }, resMascot.workDir, { dryAudio: true });
    assert.deepEqual(valMascot.errors, []);
    assert.equal(valMascot.warnings.some(w => w.includes('demo mascot/avatar')), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('init --edit opens a new cut, reopens saved edits, and rejects different footage in the same folder', { timeout: 20000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'fango editor cli '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const video = join(dir, 'my talk.mp4');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i',
    'color=c=black:s=32x32:r=10:d=1', '-c:v', 'libx264', video]);
  const cli = fileURLToPath(new URL('./init-talking-head.mjs', import.meta.url));
  const flags = ['--edit', '--skip-transcribe', '--no-mascot', '--out-dir', dir];
  async function openProject() {
    const child = spawn(process.execPath, [cli, video, ...flags], { stdio: ['ignore', 'pipe', 'pipe'] });
    const exited = once(child, 'close');
    const lines = createInterface({ input: child.stdout });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk; });
    const timeout = setTimeout(() => child.kill(), 5000);
    try {
      for await (const line of lines) {
        if (line.startsWith('http://127.0.0.1:')) {
          const res = await fetch(line + '/api/project');
          assert.equal(res.status, 200);
          return (await res.json()).episode;
        }
      }
      assert.fail('The editor did not print its URL. ' + stderr);
    } finally {
      clearTimeout(timeout);
      child.kill();
      await exited;
    }
  }
  const first = await openProject();
  const manifest = join(dir, '_work', 'episode.json');
  assert.equal(first.title, 'my talk');
  first.title = 'Saved title';
  writeFileSync(manifest, JSON.stringify(first));
  const saved = readFileSync(manifest, 'utf8');
  assert.equal((await openProject()).title, 'Saved title');
  assert.equal(readFileSync(manifest, 'utf8'), saved);
  const other = join(dir, 'another.mp4');
  writeFileSync(other, readFileSync(video));
  const wrong = spawnSync(process.execPath, [cli, other, ...flags], { encoding: 'utf8', timeout: 3000 });
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /different footage/);
  assert.equal(readFileSync(manifest, 'utf8'), saved);
});

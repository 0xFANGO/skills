import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { loadTheme, checkEpisode, renderEpisode, validateEpisode } from './compose.mjs';
import { setEpisodeBgm } from './editor-audio.mjs';
import {
  resolveAudioConfig,
  shouldMixEpisodeAudio,
  resolveBgmSelection,
  planSceneSfxEvents,
  listSfxLayers,
  validateEpisodeAudio,
  renderEpisodeAudioMix,
  measureAudioLoudness,
  sha256File,
} from './audio-mix.mjs';

function createTempAudioLibrary(rootDir) {
  const libDir = join(rootDir, 'audio-lib');
  mkdirSync(join(libDir, 'bgm', 'upbeat-groove', 'rhodes-workbench-96bpm'), { recursive: true });
  mkdirSync(join(libDir, 'bgm', 'focus-tech', 'lofi-rhodes-boombap-86bpm'), { recursive: true });
  mkdirSync(join(libDir, 'bgm', 'warm-story', 'neosoul-guitar-brush-78bpm'), { recursive: true });
  mkdirSync(join(libDir, 'sfx', 'paper-desk'), { recursive: true });
  mkdirSync(join(libDir, 'sfx', 'ui-tech'), { recursive: true });
  mkdirSync(join(libDir, 'sfx', 'transition'), { recursive: true });
  mkdirSync(join(libDir, 'sfx', 'emphasis'), { recursive: true });

  const makeBgm = (relPath, freq) => {
    const abs = join(libDir, relPath);
    mkdirSync(join(abs, '..'), { recursive: true });
    execFileSync('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', `sine=frequency=${freq}:sample_rate=48000:duration=6`,
      '-af', 'pan=stereo|c0=0.22*c0|c1=0.22*c0,loudnorm=I=-16:TP=-1.5:LRA=7',
      '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
      abs,
    ]);
    return { relPath, sha256: sha256File(abs) };
  };

  const makeSfx = (relPath, freq = 660, dur = 0.16) => {
    const abs = join(libDir, relPath);
    mkdirSync(join(abs, '..'), { recursive: true });
    execFileSync('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', `sine=frequency=${freq}:sample_rate=48000:duration=${dur}`,
      '-af', `afade=t=out:st=0.02:d=${Math.max(0.05, dur - 0.02)},pan=stereo|c0=0.25*c0|c1=0.25*c0`,
      '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
      abs,
    ]);
    return { relPath, sha256: sha256File(abs) };
  };

  const bgm1 = makeBgm('bgm/upbeat-groove/rhodes-workbench-96bpm/loop-bed-60s.wav', 196);
  const bgm1Full = makeBgm('bgm/upbeat-groove/rhodes-workbench-96bpm/loop-60s.wav', 220);
  const bgm2 = makeBgm('bgm/focus-tech/lofi-rhodes-boombap-86bpm/loop-bed-60s.wav', 174);
  const bgm3 = makeBgm('bgm/warm-story/neosoul-guitar-brush-78bpm/loop-bed-60s.wav', 164);

  const sfxIds = [
    'paper-desk/paper-slide-in',
    'paper-desk/paper-unfold',
    'paper-desk/tape-tear-soft',
    'paper-desk/stamp-thud',
    'paper-desk/marker-highlight',
    'paper-desk/pen-strike',
    'paper-desk/notebook-page-settle',
    'ui-tech/typewriter-tick',
    'ui-tech/typewriter-return',
    'ui-tech/key-typing-burst-1s',
    'ui-tech/mouse-click-clean',
    'ui-tech/ui-pop-warm',
    'ui-tech/loupe-zoom',
    'ui-tech/camera-shutter-soft',
    'transition/soft-whoosh-low',
    'transition/soft-whoosh-short',
    'transition/riser-subtle-1s',
    'emphasis/chime-reveal-warm',
    'emphasis/ding-metric',
    'emphasis/woodblock-tick',
    'emphasis/crisp-snap',
    'emphasis/felt-piano-warm',
    'emphasis/warm-thump-soft',
    'transition/air-swish-velvet',
    'transition/breath-swell-soft',
    'ui-tech/shutter-leaf-soft',
  ];

  const sfxEntries = sfxIds.map((id, idx) => {
    const rel = `sfx/${id}.wav`;
    const f = makeSfx(rel, 440 + idx * 35, 0.14);
    return {
      id,
      aliases: [id.split('/').pop()],
      kind: 'sfx',
      path: f.relPath,
      sha256: f.sha256,
      license: 'CC0-1.0',
      sourceUrl: 'https://kenney.nl/assets/interface-sounds',
      commercialSafe: true,
      defaultMixGainDb: -7,
      lufs: -25,
      truePeakDb: -12,
      onsetMs: 0.5,
    };
  });

  const catalog = {
    schemaVersion: '1.0.0',
    bgm: [
      {
        id: 'upbeat-groove/rhodes-workbench-96bpm',
        aliases: ['upbeat-groove/rhodes-workbench-92bpm'],
        kind: 'bgm',
        title: 'Rhodes Workbench',
        path: bgm1Full.relPath,
        bedLoopPath: bgm1.relPath,
        sha256: bgm1Full.sha256,
        stemsSha256: { loop60: bgm1Full.sha256, loopBed60: bgm1.sha256 },
        license: 'Apache-2.0',
        sourceUrl: 'local://mlx-yue/vanch007-mlx-Yue2-3B',
        commercialSafe: true,
        bpm: 96,
        lufs: -16,
        moods: ['upbeat-groove'],
      },
      {
        id: 'focus-tech/lofi-rhodes-boombap-86bpm',
        kind: 'bgm',
        title: 'Lofi Rhodes',
        path: bgm2.relPath,
        bedLoopPath: bgm2.relPath,
        sha256: bgm2.sha256,
        license: 'Apache-2.0',
        sourceUrl: 'local://mlx-yue/vanch007-mlx-Yue2-3B',
        commercialSafe: true,
        bpm: 86,
        lufs: -16,
        moods: ['focus-tech'],
      },
      {
        id: 'warm-story/acoustic-warm-bass-84bpm',
        kind: 'bgm',
        title: 'Acoustic Warm Bass',
        path: bgm3.relPath,
        bedLoopPath: bgm3.relPath,
        sha256: bgm3.sha256,
        license: 'Apache-2.0',
        sourceUrl: 'local://mlx-yue/vanch007-mlx-Yue2-3B',
        commercialSafe: true,
        bpm: 84,
        lufs: -16,
        moods: ['warm-story'],
      },
      {
        id: 'warm-story/neosoul-guitar-brush-78bpm',
        kind: 'bgm',
        title: 'NeoSoul Guitar',
        path: bgm3.relPath,
        bedLoopPath: bgm3.relPath,
        sha256: bgm3.sha256,
        license: 'Apache-2.0',
        sourceUrl: 'local://mlx-yue/vanch007-mlx-Yue2-3B',
        commercialSafe: true,
        bpm: 78,
        lufs: -16,
        moods: ['warm-story'],
      },
    ],
    sfx: sfxEntries,
  };
  writeFileSync(join(libDir, 'catalog.json'), JSON.stringify(catalog, null, 2));
  return libDir;
}

test('theme acoustic defaults set -14 LUFS portrait / -16 LUFS landscape, keep auto SFX off by default, and map zero SFX onto A-roll speaker jump cuts when opted in', () => {
  const fip = loadTheme('framed-ip').theme;

  const pCfg = resolveAudioConfig({ theme: 'framed-ip' }, fip, 'portrait').config;
  assert.equal(pCfg.targetLufs, -14);
  assert.equal(pCfg.sfxPack, 'off');
  assert.equal(pCfg.sfxDensity, 'off');

  const lCfg = resolveAudioConfig({ theme: 'framed-ip', orientation: 'landscape' }, fip, 'landscape').config;
  assert.equal(lCfg.targetLufs, -16);
  assert.equal(lCfg.sfxPack, 'off');
  assert.equal(lCfg.sfxDensity, 'off');

  // Default voice-first episode emits ZERO automatic template SFX
  const defaultEp = {
    theme: 'framed-ip',
    scenes: [
      { id: 'S01', from: 0, to: 5, mode: 'speaker' },
      { id: 'S02', from: 5, to: 12, mode: 'speaker', template: 'cornerNote', badge: '原则 1', notes: ['先备份'] },
      { id: 'S03', from: 12, to: 20, mode: 'speaker', template: 'frostedBeat', num: '01.', title: '核心分水岭' },
    ],
  };
  const defPlan = planSceneSfxEvents(defaultEp, pCfg, { duration: 20 });
  assert.deepEqual(defPlan.errors, []);
  assert.equal(defPlan.events.length, 0);

  // Explicit opt-in via audio.sfx: true resolves theme pack & density automatically
  const pOptIn = resolveAudioConfig({ theme: 'framed-ip', audio: { sfx: true } }, fip, 'portrait').config;
  assert.equal(pOptIn.sfxPack, 'framed-editorial');
  assert.equal(pOptIn.sfxDensity, 'normal');
  const lOptIn = resolveAudioConfig({ theme: 'framed-ip', orientation: 'landscape', audio: { sfx: true } }, fip, 'landscape').config;
  assert.equal(lOptIn.sfxPack, 'landscape-screencast');
  assert.equal(lOptIn.sfxDensity, 'minimal');

  // Verify pure A-roll speaker jump cuts get ZERO SFX, while visual components get precise cues when opted in
  const ep = {
    theme: 'framed-ip',
    audio: {
      sfxPack: 'framed-editorial',
      muteRanges: [[24.8, 25.4], { from: 40.0, to: 41.0, reason: '反转留白', snap: true }],
    },
    scenes: [
      { id: 'S01', from: 0, to: 5, mode: 'speaker' },
      { id: 'S02', from: 5, to: 10, mode: 'speaker' }, // Jump cut! Must NOT trigger SFX
      { id: 'S03', from: 10, to: 16, mode: 'speaker', template: 'cornerNote', badge: '原则 1', notes: ['先备份'] },
      { id: 'S04', from: 16, to: 28, mode: 'speaker', template: 'frostedBeat', num: '01.', title: '核心分水岭' },
      { id: 'S05', from: 28, to: 35, mode: 'speaker' }, // Another plain speaker jump cut -> 0 SFX
      { id: 'S06', from: 35, to: 44, mode: 'speaker', template: 'cornerNote', badge: '静音', notes: ['关闭音效'], sfx: false }, // Explicitly disabled
    ],
  };
  const cfgWithMutes = resolveAudioConfig(ep, fip, 'portrait').config;
  const { events, errors } = planSceneSfxEvents(ep, cfgWithMutes, { duration: 45 });
  assert.deepEqual(errors, []);

  // Zero SFX from S01, S02, S05, or S06 (sfx: false)
  for (const silentId of ['S01', 'S02', 'S05', 'S06']) {
    assert.equal(events.filter(e => e.sceneId === silentId).length, 0, `expected 0 SFX on ${silentId}`);
  }
  assert.ok(events.some(e => e.sceneId === 'S03' && e.id === 'paper-desk/marker-highlight'));
  assert.ok(events.some(e => e.sceneId === 'S04' && e.id === 'emphasis/felt-piano-warm'));
  assert.ok(events.some(e => e.reason === 'muteRange.snap' && e.id === 'emphasis/crisp-snap' && e.at === 40.0));
});

test('validateEpisodeAudio & checkEpisode reject missing tracks and non-commercial licenses (CC-BY-NC / BBC RemArc / Apple SLA)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'audio-lic-qa-'));
  try {
    const libDir = createTempAudioLibrary(dir);
    const catPath = join(libDir, 'catalog.json');
    const cat = JSON.parse(execFileSync('cat', [catPath], { encoding: 'utf8' }));
    cat.bgm.push({
      id: 'focus-tech/nc-bad-track',
      kind: 'bgm',
      path: cat.bgm[0].path,
      bedLoopPath: cat.bgm[0].bedLoopPath,
      sha256: cat.bgm[0].sha256,
      license: 'CC-BY-NC-4.0',
      sourceUrl: 'https://example.com/nc',
      commercialSafe: false,
      bpm: 90,
      lufs: -16,
    });
    cat.sfx.push({
      id: 'emphasis/bbc-forbidden',
      kind: 'sfx',
      path: cat.sfx[0].path,
      sha256: cat.sfx[0].sha256,
      license: 'BBC RemArc Licence',
      sourceUrl: 'https://sound-effects.bbcrewind.co.uk',
      commercialSafe: true,
    });
    writeFileSync(catPath, JSON.stringify(cat, null, 2));

    const fip = loadTheme('framed-ip').theme;

    // 1. Missing BGM
    const miss = validateEpisodeAudio({
      theme: 'framed-ip',
      audio: { libraryDir: libDir, bgm: 'upbeat-groove/does-not-exist' },
      scenes: [{ id: 'S1', from: 0, to: 4, mode: 'speaker' }],
    }, { themeJson: fip, epDir: dir });
    assert.ok(miss.errors.some(e => /not found in catalog/.test(e)));

    // 2. Non-commercial BGM license
    const ncBgm = validateEpisodeAudio({
      theme: 'framed-ip',
      audio: { libraryDir: libDir, bgm: 'focus-tech/nc-bad-track' },
      scenes: [{ id: 'S1', from: 0, to: 4, mode: 'speaker' }],
    }, { themeJson: fip, epDir: dir });
    assert.ok(ncBgm.errors.some(e => /non-commercial|CC-BY-NC/i.test(e)));

    // 3. Forbidden BBC RemArc SFX license via compose.mjs checkEpisode
    const epPath = join(dir, 'episode.json');
    writeFileSync(epPath, JSON.stringify({
      title: 'License QA Test',
      theme: 'framed-ip',
      audio: { libraryDir: libDir, bgm: 'upbeat-groove/rhodes-workbench-92bpm' }, // alias works!
      scenes: [
        { id: 'S1', from: 0, to: 4, mode: 'speaker', sfx: [{ id: 'emphasis/bbc-forbidden', at: 1.2 }] },
      ],
    }));
    const chkBad = await checkEpisode(epPath);
    assert.equal(chkBad.ok, false);
    assert.ok(chkBad.errors.some(e => /BBC RemArc/i.test(e)));

    // 4. Valid commercial-safe alias + CC0 SFX passes checkEpisode cleanly
    writeFileSync(epPath, JSON.stringify({
      title: 'License QA Valid',
      theme: 'framed-ip',
      audio: { libraryDir: libDir, bgm: 'upbeat-groove/rhodes-workbench-92bpm' },
      scenes: [
        { id: 'S1', from: 0, to: 4, mode: 'speaker', sfx: [{ id: 'emphasis/crisp-snap', at: 1.2 }] },
      ],
    }));
    const chkOk = await checkEpisode(epPath);
    assert.equal(chkOk.ok, true);
    assert.equal(chkOk.stats.audio.bgmId, 'upbeat-groove/rhodes-workbench-96bpm');
    assert.equal(chkOk.stats.audio.sfxCount, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('compose.mjs --render outputs -14±1 LUFS portrait & -16±1 LUFS landscape with TP <= -1.0 dBTP, and --dry-audio preserves dry voice', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'audio-render-e2e-'));
  try {
    const libDir = createTempAudioLibrary(dir);
    const talkMp4 = join(dir, 'talk.mp4');
    // Generate 5s video with speech-like modulated voice from 0.5s..2.5s and 3.5s..4.8s at quiet -22 LUFS
    execFileSync('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'color=c=0x222222:s=360x640:r=15:d=5',
      '-f', 'lavfi', '-i', 'sine=frequency=210:sample_rate=48000:duration=5',
      '-af', "volume='if(between(t,0.4,2.4)+between(t,3.4,4.7),0.09,0.001)':eval=frame",
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k',
      talkMp4,
    ]);

    const epPortrait = join(dir, 'ep-portrait.json');
    writeFileSync(epPortrait, JSON.stringify({
      title: 'Portrait Mix Test',
      theme: 'framed-ip',
      audioComfort: false,
      video: 'talk.mp4',
      fps: 15,
      audio: {
        libraryDir: libDir,
        bgm: 'upbeat-groove/rhodes-workbench-96bpm',
        muteRanges: [[2.5, 3.2]],
      },
      scenes: [
        { id: 'S01', from: 0, to: 2.5, mode: 'speaker' },
        { id: 'S02', from: 2.5, to: 5.0, mode: 'speaker', template: 'cornerNote', badge: '#1', notes: ['测试混音'] },
      ],
    }));

    const outMixed = join(dir, 'final-mixed.mp4');
    const resMixed = await renderEpisode(epPortrait, outMixed, { skipCheck: true });
    assert.equal(resMixed.audio.mode, 'mixed');
    const measuredPortrait = measureAudioLoudness(outMixed);
    assert.ok(
      Math.abs(measuredPortrait.integratedLufs - (-14.0)) <= 1.0,
      `portrait LUFS expected -14.0±1.0, got ${measuredPortrait.integratedLufs}`,
    );
    assert.ok(
      measuredPortrait.truePeakDb <= -1.0,
      `portrait true peak expected <= -1.0 dBTP, got ${measuredPortrait.truePeakDb}`,
    );

    // --dry-audio keeps original quiet dry voice (-22 LUFS range) without BGM or loudnorm mix
    const outDry = join(dir, 'final-dry.mp4');
    const resDry = await renderEpisode(epPortrait, outDry, { skipCheck: true, dryAudio: true });
    assert.equal(resDry.audio.mode, 'dry-audio');
    const measuredDry = measureAudioLoudness(outDry);
    assert.ok(measuredDry.integratedLufs < -18.0, `dry-audio should preserve original quiet voice (${measuredDry.integratedLufs} LUFS)`);

    // --remux-from refuses to copy raw dry episode.video unless videoPrecomposed=true
    await assert.rejects(
      () => renderEpisode(epPortrait, join(dir, 'raw-reject.mp4'), { skipCheck: true, remuxFrom: join(dir, 'talk.mp4') }),
      /cannot be the raw dry voice clip/,
    );

    // --remux-video refuses to strip visuals when no composited source exists
    const missingRemux = join(dir, 'missing-remux.mp4');
    await assert.rejects(
      () => renderEpisode(epPortrait, missingRemux, { skipCheck: true, remuxVideo: true }),
      /requires an existing composited video/,
    );

    // --remux-video preserves outMixed video stream while re-mixing cleanly from dry episode.video
    const outRemux = join(dir, 'final-remux.mp4');
    const resRemux = await renderEpisode(epPortrait, outRemux, { skipCheck: true, remuxVideo: true, remuxFrom: outMixed });
    assert.equal(resRemux.remuxedVideo, true);
    assert.equal(resRemux.remuxSource, outMixed);
    assert.equal(resRemux.audio.mode, 'mixed');
    const measuredRemux = measureAudioLoudness(outRemux);
    assert.ok(Math.abs(measuredRemux.integratedLufs - (-14.0)) <= 1.0);
    assert.ok(measuredRemux.truePeakDb <= -1.0);

    // --dry-audio passes checkEpisode & renderEpisode even when audio libraryDir does not exist
    const epNoLib = join(dir, 'ep-dry-nolib.json');
    writeFileSync(epNoLib, JSON.stringify({
      title: 'Dry Audio Missing Lib Test',
      theme: 'framed-ip',
      video: 'talk.mp4',
      fps: 15,
      audio: { libraryDir: join(dir, 'nonexistent-lib'), mood: 'workflow' },
      scenes: [{ id: 'S01', from: 0, to: 5.0, mode: 'speaker' }],
    }));
    const chkDry = await checkEpisode(epNoLib, { dryAudio: true });
    assert.equal(chkDry.ok, true, `dry-audio checkEpisode should pass without catalog: ${JSON.stringify(chkDry.errors)}`);
    const valOff = validateEpisodeAudio({
      theme: 'framed-ip',
      audio: { libraryDir: join(dir, 'nonexistent-lib'), bgm: false, sfxPack: 'off' },
      scenes: [{ id: 'S01', from: 0, to: 5.0, mode: 'speaker' }],
    }, { themeJson: loadTheme('framed-ip').theme, epDir: dir });
    assert.deepEqual(valOff.errors, []);

    // Landscape 16:9 hits -16.0 ± 1.0 LUFS and TP <= -1.0 dBTP
    const epLandscape = join(dir, 'ep-landscape.json');
    writeFileSync(epLandscape, JSON.stringify({
      title: 'Landscape Mix Test',
      theme: 'framed-ip',
      orientation: 'landscape',
      video: 'talk.mp4',
      fps: 15,
      audio: {
        libraryDir: libDir,
      },
      scenes: [
        { id: 'S01', from: 0, to: 5.0, mode: 'screen-focus', focus: { crop: [0, 0, 320, 480] } },
      ],
    }));
    const outLs = join(dir, 'final-landscape.mp4');
    const resLs = await renderEpisode(epLandscape, outLs, { skipCheck: true });
    assert.equal(resLs.audio.targetLufs, -16);
    const measuredLs = measureAudioLoudness(outLs);
    assert.ok(
      Math.abs(measuredLs.integratedLufs - (-16.0)) <= 1.0,
      `landscape LUFS expected -16.0±1.0, got ${measuredLs.integratedLufs}`,
    );
    assert.ok(
      measuredLs.truePeakDb <= -1.0,
      `landscape true peak expected <= -1.0 dBTP, got ${measuredLs.truePeakDb}`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('framed-ip framed-editorial pack enforces moodPresets, cold dry hook, autoMuteOnBeats, and pro restraint (<=5 auto cues/min)', () => {
  const fip = loadTheme('framed-ip').theme;
  const dir = mkdtempSync(join(tmpdir(), 'fip-audio-plan-'));
  try {
    const libDir = createTempAudioLibrary(dir);
    const ep = {
      theme: 'framed-ip',
      audio: {
        libraryDir: libDir,
        mood: 'story',
        sfxPack: 'framed-editorial',
      },
      scenes: [
        { id: 'S01', from: 0, to: 5, mode: 'speaker' },
        { id: 'S02', from: 5, to: 12, mode: 'speaker' },
        { id: 'S03', from: 12, to: 20, mode: 'speaker', template: 'circleAvatar', arcText: '重点' },
        { id: 'S04', from: 20, to: 28, mode: 'speaker', template: 'frostedBeat', num: '01.', title: '先看清本质' },
        { id: 'S05', from: 28, to: 38, mode: 'speaker', template: 'tiltAside', bottomText: '不是网盘' },
        { id: 'S06', from: 38, to: 48, mode: 'speaker', template: 'framePullback', badge: '拆解' },
        { id: 'S07', from: 48, to: 58, mode: 'speaker', template: 'cornerChars', corners: ['稳', '准', '省', '快'] },
        { id: 'S08', from: 58, to: 65, mode: 'speaker', template: 'irisSignoff', handle: '@creator', cta: '下期见' },
      ],
    };

    const { config } = resolveAudioConfig(ep, fip, 'portrait', { epDir: dir });
    assert.equal(config.sfxPack, 'framed-editorial');
    assert.equal(config.useBedStem, false);
    assert.equal(config.bgmEnterAt, 2.2);
    assert.equal(config.bgm, 'warm-story/acoustic-warm-bass-84bpm');
    assert.equal(config.autoMuteOnBeats, true);
    assert.equal(config.muteRanges.length, 1);
    assert.equal(config.muteRanges[0].from, 20);
    assert.equal(config.muteRanges[0].auto, true);
    assert.equal(config.maxAutoSfxPerMin, 5);

    const val = validateEpisodeAudio(ep, { themeJson: fip, orientation: 'portrait', epDir: dir, duration: 65 });
    assert.deepEqual(val.errors, []);
    assert.equal(val.plan.bgmId, 'warm-story/acoustic-warm-bass-84bpm');

    // Zero SFX on plain A-roll S01/S02 and silent irisSignoff S08
    for (const quietId of ['S01', 'S02', 'S08']) {
      assert.equal(val.plan.events.filter(e => e.sceneId === quietId).length, 0, `expected 0 SFX on ${quietId}`);
    }
    // High-priority felt-piano cue kept at frostedBeat S04, total auto cues capped <= 6 for 65s
    assert.ok(val.plan.events.some(e => e.sceneId === 'S04' && e.id === 'emphasis/felt-piano-warm'));
    assert.ok(val.plan.events.length <= 6, `expected <= 6 restrained cues for 65s, got ${val.plan.events.length}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


test('catalog sha256 tampering is rejected and landscape framed-ip defaults to -16 LUFS clean audio with opt-in landscape-screencast', () => {
  const fip = loadTheme('framed-ip').theme;
  const ls = resolveAudioConfig({}, fip, 'landscape');
  assert.equal(ls.config.targetLufs, -16);
  assert.equal(ls.config.sfxPack, 'off');
  assert.equal(ls.config.sfxDensity, 'off');
  const lsOpt = resolveAudioConfig({ audio: { sfx: true } }, fip, 'landscape');
  assert.equal(lsOpt.config.sfxPack, 'landscape-screencast');
  assert.equal(lsOpt.config.sfxDensity, 'minimal');

  const dir = mkdtempSync(join(tmpdir(), 'audio-sha-'));
  try {
    const libDir = createTempAudioLibrary(dir);
    const catPath = join(libDir, 'catalog.json');
    const cat = JSON.parse(readFileSync(catPath, 'utf8'));
    cat.bgm[1].sha256 = '0'.repeat(64);
    cat.sfx[0].sha256 = 'f'.repeat(64);
    writeFileSync(catPath, JSON.stringify(cat, null, 2));

    const val = validateEpisodeAudio({
      theme: 'framed-ip',
      audio: { libraryDir: libDir, bgm: cat.bgm[1].id },
      scenes: [{ id: 'S01', from: 0, to: 4.0, mode: 'speaker', sfx: [{ id: cat.sfx[0].id, at: 1.0 }] }],
    }, { themeJson: fip, orientation: 'portrait', epDir: dir, duration: 4.0 });
    assert.ok(val.errors.some(e => /bgm.*sha256 mismatch/.test(e)), `expected BGM sha256 error, got ${JSON.stringify(val.errors)}`);
    assert.ok(val.errors.some(e => /SFX.*sha256 mismatch/.test(e)), `expected SFX sha256 error, got ${JSON.stringify(val.errors)}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


test('custom BGM requires bgmSha256 and measureAudioLoudness handles quotes safely without shell', () => {
  const dir = mkdtempSync(join(tmpdir(), 'audio-custom-sec-'));
  try {
    const wav = join(dir, 'tone "special" $(echo hi).wav');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=f=440:d=1.2', '-c:a', 'pcm_s16le', wav]);
    const loud = measureAudioLoudness(wav);
    assert.ok(loud.integratedLufs > -40);

    const noSha = resolveBgmSelection({ enabled: true, bgm: wav, bgmLicense: 'CC0-1.0' }, null, { epDir: dir });
    assert.match(noSha.error || '', /requires audio\.bgmSha256/);

    const okSha = resolveBgmSelection({ enabled: true, bgm: wav, bgmLicense: 'CC0-1.0', bgmSha256: sha256File(wav) }, null, { epDir: dir });
    assert.equal(okSha.error, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


test('renderEpisodeAudioMix keeps BGM audible near target voiceTargetLufs + bgmUnderVoiceDb instead of over-ducking', () => {
  const dir = mkdtempSync(join(tmpdir(), 'audio-bgm-audible-'));
  try {
    const libDir = createTempAudioLibrary(dir);
    const fip = loadTheme('framed-ip').theme;
    // Generate 6s speech-like voice + check that with bgmUnderVoiceDb=-15.5, BGM pauses/underscore stay cleanly audible
    const silentTalk = join(dir, 'silent-talk.mp4');
    execFileSync('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'color=c=0x222222:s=360x640:r=15:d=6',
      '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
      '-t', '6', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
      silentTalk,
    ]);
    const ep = {
      title: 'BGM Audible Test',
      theme: 'framed-ip',
      audio: { libraryDir: libDir, bgm: 'upbeat-groove/rhodes-workbench-96bpm', bgmEnterAt: 0, bgmFadeInSec: 0.1, bgmFadeOutSec: 0.1, sfxPack: 'off' },
      scenes: [{ id: 'S01', from: 0, to: 6, mode: 'speaker' }],
    };
    const mix = renderEpisodeAudioMix({
      episode: ep,
      videoPath: silentTalk,
      hasSourceAudio: false,
      duration: 6,
      themeJson: fip,
      orientation: 'portrait',
      epDir: dir,
      workDir: dir,
    });
    assert.ok(mix && mix.masterWav);
    const stats = measureAudioLoudness(mix.masterWav);
    // Master loudnorm lifts standalone BGM toward -14 LUFS when voice is silent, confirming strong audible BGM energy
    assert.ok(stats.integratedLufs > -20, `BGM should be strongly audible, got ${stats.integratedLufs}`);
    rmSync(mix.mixDir, { recursive: true, force: true });

    // Also test voiced track: verify pre-master BGM+voice mix measures calibrated audible BGM when bgmUnderVoiceDb=-15.5
    const voiced = join(dir, 'voiced.mp4');
    execFileSync('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'color=c=0x222222:s=360x640:r=15:d=6',
      '-f', 'lavfi', '-i', 'sine=frequency=210:sample_rate=48000:duration=6',
      '-af', "volume='if(lt(t,4.0),0.18,0.0)' :eval=frame",
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
      voiced,
    ]);
    const mixVoiced = renderEpisodeAudioMix({
      episode: ep,
      videoPath: voiced,
      hasSourceAudio: true,
      duration: 6,
      themeJson: fip,
      orientation: 'portrait',
      epDir: dir,
      workDir: dir,
    });
    // Check last 1.5s (voice silent, BGM playing) is genuinely audible (> -34 LUFS, NOT buried at -48 LUFS)
    const tailWav = join(dir, 'tail.wav');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', '4.3', '-t', '1.4', '-i', mixVoiced.masterWav, tailWav]);
    const tailStats = measureAudioLoudness(tailWav);
    assert.ok(tailStats.integratedLufs > -33.5 && tailStats.integratedLufs < -16,
      `BGM gap level expected in [-33.5, -16] LUFS, got ${tailStats.integratedLufs}`);
    rmSync(mixVoiced.mixDir, { recursive: true, force: true });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('LUFS-compensated SFX leveling, cornerNote/frostedBeat paired cues, and framed-ip landscape BGM+SFX work cleanly', () => {
  const fip = loadTheme('framed-ip').theme;
  const lsCfg = resolveAudioConfig({ theme: 'framed-ip', orientation: 'landscape' }, fip, 'landscape').config;
  assert.equal(lsCfg.bgm, 'focus-tech/lofi-rhodes-boombap-86bpm');
  assert.equal(lsCfg.sfxPack, 'off');
  assert.equal(lsCfg.sfxDensity, 'off');
  assert.equal(lsCfg.targetLufs, -16);
  assert.equal(lsCfg.bgmUnderVoiceDb, -16.5);

  const dir = mkdtempSync(join(tmpdir(), 'audio-lufs-comp-'));
  try {
    const libDir = createTempAudioLibrary(dir);
    const catPath = join(libDir, 'catalog.json');
    const cat = JSON.parse(readFileSync(catPath, 'utf8'));
    for (const s of cat.sfx) {
      if (s.id === 'paper-desk/marker-highlight') {
        s.lufs = -33.2;
        s.defaultMixGainDb = -8;
      } else if (s.id === 'emphasis/felt-piano-warm') {
        s.lufs = -24.8;
        s.defaultMixGainDb = -8;
      } else if (s.id === 'transition/breath-swell-soft') {
        s.lufs = -26.9;
        s.defaultMixGainDb = -9;
      }
    }
    writeFileSync(catPath, JSON.stringify(cat, null, 2));

    const epPortrait = {
      theme: 'framed-ip',
      audio: { libraryDir: libDir, bgmEnterAt: 1.9, sfxPack: 'framed-editorial' },
      scenes: [
        { id: 'S01', from: 0, to: 2.5, mode: 'speaker' },
        { id: 'S02', from: 2.5, to: 8.6, mode: 'speaker', template: 'cornerNote', badge: '关键判断', notes: ['小项目', '单 AI 更快'] },
        { id: 'S03', from: 8.6, to: 14.0, mode: 'speaker' },
        { id: 'S04', from: 14.0, to: 16.5, mode: 'speaker', template: 'frostedBeat', num: '01.', title: '该不该搭团队？', bgmPause: true },
        { id: 'S05', from: 16.5, to: 22.5, mode: 'speaker' },
      ],
    };
    const pVal = validateEpisodeAudio(epPortrait, { themeJson: fip, orientation: 'portrait', epDir: dir, duration: 22.5 });
    assert.deepEqual(pVal.errors, []);
    const marker = pVal.plan.events.find(e => e.id === 'paper-desk/marker-highlight');
    const swell = pVal.plan.events.find(e => e.id === 'transition/breath-swell-soft');
    const piano = pVal.plan.events.find(e => e.id === 'emphasis/felt-piano-warm');
    assert.ok(marker, 'cornerNote must schedule marker-highlight');
    assert.ok(swell, 'frostedBeat paired breath-swell-soft lead-in must not be eaten by minAutoGap');
    assert.ok(piano, 'frostedBeat must schedule felt-piano-warm');
    assert.ok(marker.gainDb > 0, `quiet -33.2 LUFS marker-highlight should receive positive LUFS compensation, got ${marker.gainDb}`);

    const epLandscape = {
      theme: 'framed-ip',
      orientation: 'landscape',
      audio: { libraryDir: libDir, sfxDensity: 'normal' },
      scenes: [
        { id: 'S01', from: 0, to: 4, mode: 'chapter-lead', template: 'chapterLead', showFrom: 0.2, tag: '#1', title: '开场' },
        { id: 'S02', from: 4, to: 10, mode: 'broll-pip', pip: 'right', template: 'ruleSlip', cues: { highlightAt: 6.0 } },
        { id: 'S03', from: 10, to: 16, mode: 'speaker', template: 'cornerNote', badge: '要点', notes: ['先跑通'] },
      ],
    };
    const lVal = validateEpisodeAudio(epLandscape, { themeJson: fip, orientation: 'landscape', epDir: dir, duration: 16 });
    assert.deepEqual(lVal.errors, []);
    assert.ok(lVal.plan.bgmId, 'framed-ip landscape should resolve default BGM');
    assert.ok(lVal.plan.events.some(e => e.id === 'paper-desk/tape-tear-soft'));
    assert.ok(lVal.plan.events.some(e => e.id === 'paper-desk/marker-highlight'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('audio.sfx=false cleanly disables all SFX while preserving quiet BGM bed on landscape screencasts', () => {
  const fip = loadTheme('framed-ip').theme;
  const ep = {
    theme: 'framed-ip',
    audio: {
      enabled: true,
      bgm: 'focus-tech/clean-acoustic-shaker-92bpm',
      bgmUnderVoiceDb: -26,
      sfx: false,
    },
    scenes: [
      { id: 'S01', from: 0, to: 10, mode: 'broll-full', template: 'chatMockup' },
      { id: 'S02', from: 10, to: 30, mode: 'screen-focus', template: 'screenFocus', focus: { crop: [0, 0, 1200, 800] } },
    ],
  };
  const { config, errors } = resolveAudioConfig(ep, fip, 'landscape');
  assert.deepEqual(errors, []);
  assert.equal(config.sfxDensity, 'off');
  assert.equal(config.sfxPack, 'off');
  assert.equal(config.bgmUnderVoiceDb, -26);
  const plan = planSceneSfxEvents(ep, config, { duration: 30 });
  assert.equal(plan.events.length, 0);
});

test('broadcast-chime SFX pack schedules ding-metric on 1-2-3 enumerations and UI highlights without paper slaps', () => {
  const fip = loadTheme('framed-ip').theme;
  const ep = {
    theme: 'framed-ip',
    orientation: 'portrait',
    audio: {
      enabled: true,
      sfxPack: 'broadcast-chime',
      sfxDensity: 'normal',
    },
    scenes: [
      { id: 'S01', from: 0, to: 5, mode: 'speaker', template: 'cornerNote', badge: 'Hook', notes: ['A', 'B'] },
      {
        id: 'S02', from: 6, to: 18, mode: 'broll-full', template: 'gridStack', title: 'Three Points',
        items: [
          { icon: 'terminal', label: '01', at: 6.1 },
          { icon: 'wrench', label: '02', at: 10.0 },
          { icon: 'shield', label: '03', at: 14.0 },
        ],
      },
      { id: 'S03', from: 18, to: 22, mode: 'speaker', template: 'tiltAside', topText: 'Key Rule', bottomText: 'Build First' },
      {
        id: 'S04', from: 23, to: 32, mode: 'speaker', template: 'splitStage', ratio: 'screen-heavy',
        image: 'ui.png',
        clipAnnotations: [
          { type: 'spotlight', from: 23.2, to: 27.0, x: 0.05, y: 0.4, w: 0.9, h: 0.12, label: 'Target' },
          { type: 'callout', from: 28.0, to: 31.5, x: 0.7, y: 0.2, label: 'Tip' },
        ],
      },
    ],
  };
  const { config, errors } = resolveAudioConfig(ep, fip, 'portrait');
  assert.deepEqual(errors, []);
  assert.equal(config.sfxPack, 'broadcast-chime');
  const plan = planSceneSfxEvents(ep, config, { duration: 35 });
  assert.deepEqual(plan.errors, []);
  const ids = plan.events.map(e => e.id);
  assert.ok(!ids.some(id => id.startsWith('paper-desk/')), 'broadcast-chime must never schedule paper-desk slaps');
  assert.ok(ids.includes('ui-tech/ui-pop-warm'), 'cornerNote/callout should schedule ui-pop-warm');
  assert.ok(ids.includes('emphasis/chime-reveal-warm'), 'tiltAside should schedule chime-reveal-warm');
  const dings = plan.events.filter(e => e.id === 'emphasis/ding-metric');
  assert.equal(dings.length, 4, `expected 4 ding-metric cues (3 enum items + 1 spotlight), got ${dings.length}`);
  assert.ok(!plan.events.some(e => e.sceneId === 'S02' && e.id === 'transition/air-swish-velvet'),
    'immediate enum item at scene start should suppress redundant velvet whoosh');
  assert.ok(!plan.events.some(e => e.sceneId === 'S04' && e.id === 'transition/soft-whoosh-short'),
    'immediate clipAnnotation at scene start should suppress redundant splitStage whoosh');
});


test('a removed sound stays out of the mix without promoting a different automatic cue', () => {
  const episode = { audio: { sfxPack: 'framed-editorial' }, scenes: [0, 3, 6, 9].map((from, i) => ({
    id: 'S' + i, from, to: from + 3, mode: 'speaker', template: 'cornerNote',
  })) };
  const { config } = resolveAudioConfig(episode, { id: 'framed-ip' });
  const original = planSceneSfxEvents(episode, config, { duration: 12 }).events;
  assert.equal(original.length, 2);
  episode.omittedSfx = [original[0].key];
  assert.deepEqual(planSceneSfxEvents(episode, config, { duration: 12 }).events, original.slice(1));
  episode.scenes[0].from += 0.2;
  assert.deepEqual(planSceneSfxEvents(episode, config, { duration: 12 }).events, original.slice(1));
});

test('an old project with a chosen replacement reports a missing library on export', t => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-offline-library-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const theme = { audio: { libraryDir: dir, bgm: false } };
  const episode = { scenes: [{ id: 'cue', from: 0, to: 3, sfx: [{ id: 'paper', at: 0.5 }] }] };
  const { config } = resolveAudioConfig(episode, theme);
  const [cue] = planSceneSfxEvents(episode, config).events;
  assert.equal(shouldMixEpisodeAudio(episode, theme, 'portrait', dir), false);
  episode.sfxReplacements = { [cue.key]: 'ui-tech/mouse-click-clean' };
  assert.equal(shouldMixEpisodeAudio(episode, theme, 'portrait', dir), true);
  assert.match(validateEpisodeAudio(episode, { themeJson: theme }).errors.join(' '), /audio catalog not found/);
  const [missing] = listSfxLayers(episode, config, { mediaUrl: () => assert.fail('missing media cannot have a URL') });
  assert.equal(missing.key, cue.key);
  assert.equal(missing.assetId, 'ui-tech/mouse-click-clean');
  assert.equal(missing.unavailable, true);
  episode.audio = false;
  assert.equal(shouldMixEpisodeAudio(episode, theme, 'portrait', dir), false);
});

test('explicit catalog music can share a name with a mood or a filename', t => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-bgm-names-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'asset.wav');
  writeFileSync(file, 'audio fixture');
  for (const id of ['demo', 'track.wav', './track']) {
    const entry = { id, path: 'asset.wav', sha256: sha256File(file), license: 'CC0-1.0' };
    const catalog = { libraryDir: dir, bgmById: new Map([[id, entry]]) };
    const { config } = resolveAudioConfig({ audio: { bgm: id } });
    const selected = resolveBgmSelection(config, catalog, { epDir: dir });
    assert.equal(selected.error, null);
    assert.equal(selected.entry.id, id);
    assert.equal(selected.absPath, file);
  }
});

test('music choices preserve project settings and explicitly disabled effects', () => {
  const track = 'upbeat-groove/rhodes-workbench-96bpm';
  const legacy = { enabled: false, libraryDir: 'my-library', bgmEnterAt: 2, sfxDensity: 'normal' };
  for (const original of [false, 'off', legacy]) {
    const episode = { audio: original, scenes: [{ id: 'cue', from: 0, to: 3, sfx: [{ id: 'paper', at: 0.5 }] }] };
    setEpisodeBgm(episode, track, original);
    const { config } = resolveAudioConfig(episode);
    assert.equal(config.bgm, track);
    assert.deepEqual(planSceneSfxEvents(episode, config).events, []);
    if (original === legacy) {
      assert.equal(config.bgmEnterAt, 2);
      assert.equal(legacy.enabled, false);
    }
    setEpisodeBgm(episode, false, original);
    assert.deepEqual(episode.audio, original);
    assert.equal(resolveAudioConfig(episode).config.enabled, false);
  }
  const episode = { audio: { mood: 'demo', audioComfort: true, sfxMasterGainDb: -2 } };
  const saved = structuredClone(episode.audio);
  setEpisodeBgm(episode, track);
  assert.deepEqual(episode.audio, { ...saved, bgm: track });
  setEpisodeBgm(episode, false);
  assert.deepEqual(episode.audio, { ...saved, bgm: false });
});

// A short Fourier projection isolates each fixture tone in the final soundtrack.
function toneLevel(samples, from, frequency) {
  const length = 1600, offset = Math.round(from * 16000);
  let real = 0, imaginary = 0;
  for (let n = 0; n < length; n++) {
    const angle = 2 * Math.PI * frequency * n / 16000;
    const sample = samples[offset + n] * (1 - Math.cos(2 * Math.PI * n / (length - 1)));
    real += sample * Math.cos(angle);
    imaginary += sample * Math.sin(angle);
  }
  return 2 * Math.hypot(real, imaginary) / length;
}

test('removing and replacing one use of a sound preserves the other use and speech in the exported AAC', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-single-sfx-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const libraryDir = createTempAudioLibrary(dir);
  const source = join(dir, 'voice.mp4');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=s=64x64:r=20:d=4',
    '-f', 'lavfi', '-i', 'sine=frequency=300:sample_rate=48000:duration=4',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', source]);
  const episode = {
    video: 'voice.mp4', videoPrecomposed: true, duration: 4, fps: 20, theme: 'framed-ip',
    audio: { libraryDir, bgm: 'upbeat-groove/rhodes-workbench-96bpm', bgmEnterAt: 0, bgmFadeInSec: 0, bgmFadeOutSec: 0, sfxPack: 'framed-editorial' },
    scenes: [
      { id: 'intro', from: 0, to: 1, mode: 'speaker' },
      { id: 'note', from: 1, to: 4, mode: 'speaker', template: 'cornerNote',
        sfxEvents: [{ id: 'marker-highlight', at: 2.08 }] },
    ],
  };
  const { config } = resolveAudioConfig(episode, loadTheme('framed-ip').theme);
  const layers = () => listSfxLayers(episode, config, { duration: 4 });
  const [automatic, authored] = layers();
  assert.equal(automatic.from, 1.08);
  assert.equal(authored.from, 2.08);
  assert.ok(Math.abs(authored.to - authored.from - 0.14) < 0.001);
  assert.notEqual(automatic.key, authored.key);

  const episodePath = join(dir, 'episode.json');
  async function render(name) {
    writeFileSync(episodePath, JSON.stringify(episode));
    const outPath = join(dir, name + '.mp4');
    await renderEpisode(episodePath, outPath, { skipCheck: true });
    const bytes = execFileSync('ffmpeg', ['-v', 'error', '-i', outPath, '-map', '0:a:0',
      '-f', 'f32le', '-ac', '1', '-ar', '16000', '-']);
    return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
  }
  const original = await render('original');
  episode.omittedSfx = [automatic.key];
  assert.deepEqual(layers(), [{ ...automatic, removed: true }, authored]);
  const edited = await render('edited');
  assert.ok(toneLevel(original, 1.11, 580) > toneLevel(edited, 1.11, 580) * 8, 'selected 580 Hz sound removed');
  assert.ok(toneLevel(edited, 2.11, 580) > 0.003, 'second use of the same sound retained');
  assert.ok(toneLevel(edited, 1.11, 300) > 0.01, 'voice retained');
  assert.ok(toneLevel(edited, 1.11, 220) > 0.003, 'music retained');
  delete episode.omittedSfx;
  assert.deepEqual(layers(), [automatic, authored]);
  const restored = await render('restored');
  const before = toneLevel(original, 1.11, 580), after = toneLevel(edited, 1.11, 580);
  const restoredLevel = toneLevel(restored, 1.11, 580);
  assert.ok(Math.abs(restoredLevel - before) < before * 0.02, 'restored cue matches the original level');
  episode.sfxReplacements = { [automatic.key]: 'paper-desk/paper-slide-in' };
  setEpisodeBgm(episode, 'focus-tech/lofi-rhodes-boombap-86bpm');
  const [changed, untouched] = layers();
  assert.equal(changed.key, automatic.key);
  assert.equal(changed.from, automatic.from);
  assert.equal(changed.gainOffsetDb, automatic.gainOffsetDb);
  assert.equal(changed.assetId, 'paper-desk/paper-slide-in');
  assert.equal(changed.sourceId, 'paper-desk/marker-highlight');
  assert.deepEqual(untouched, authored);
  const replacement = await render('replacement');
  assert.ok(toneLevel(replacement, 1.11, 440) > toneLevel(original, 1.11, 440) * 8, 'replacement effect plays');
  assert.ok(toneLevel(replacement, 1.11, 580) < before / 8, 'original effect removed at that occurrence');
  assert.ok(toneLevel(replacement, 2.11, 580) > 0.003, 'other occurrence retains original effect');
  assert.ok(toneLevel(replacement, 2.45, 300) > 0.01, 'voice retained');
  assert.ok(toneLevel(replacement, 2.45, 174) > toneLevel(original, 2.45, 174) * 5, 'selected music plays');

  episode.omittedSfx = [automatic.key];
  setEpisodeBgm(episode, false);
  const muted = await render('muted');
  assert.ok(toneLevel(muted, 1.11, 440) < toneLevel(replacement, 1.11, 440) / 8, 'removed replacement stays muted');
  assert.ok(toneLevel(muted, 2.45, 174) < toneLevel(replacement, 2.45, 174) / 5, 'music mute is independent');
  assert.ok(toneLevel(muted, 2.11, 580) > 0.003 && toneLevel(muted, 2.45, 300) > 0.01);
  t.diagnostic(`Replaced cue (440 Hz) ${toneLevel(replacement, 1.11, 440).toFixed(4)}, muted ${toneLevel(muted, 1.11, 440).toFixed(4)}. New music (174 Hz) ${toneLevel(replacement, 2.45, 174).toFixed(4)}, muted ${toneLevel(muted, 2.45, 174).toFixed(4)}.`);
  t.diagnostic(`580 Hz amplitude: selected ${before.toFixed(4)} → ${after.toFixed(4)} → ${restoredLevel.toFixed(4)}; other use ${toneLevel(edited, 2.11, 580).toFixed(4)}`);
});

test('edited music and effect intervals move, trim and loop from the selected source offsets in an AAC export', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-audio-intervals-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // Two distinct tones per sample make the clip's source phase audible.
  function tones(id, first, second) {
    const path = id + '.wav';
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=f=' + first + ':d=0.25:r=48000',
      '-f', 'lavfi', '-i', 'sine=f=' + second + ':d=0.25:r=48000', '-filter_complex',
      '[0:a][1:a]concat=n=2:v=0:a=1', '-c:a', 'pcm_s16le', join(dir, path)]);
    return { id, path, sha256: sha256File(join(dir, path)), license: 'CC0-1.0' };
  }
  writeFileSync(join(dir, 'catalog.json'), JSON.stringify({ bgm: [tones('music', 220, 330)], sfx: [tones('effect', 550, 770)] }));
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=s=64x96:r=20:d=4',
    '-f', 'lavfi', '-i', 'sine=f=110:r=48000:d=4', '-c:v', 'libx264', '-c:a', 'aac', join(dir, 'source.mp4')]);
  const episode = { video: 'source.mp4', videoPrecomposed: true, duration: 4, fps: 20,
    audio: { libraryDir: dir, bgm: 'music', useBedStem: false, bgmEnterAt: 0.6, bgmFadeInSec: 0, bgmFadeOutSec: 0 },
    scenes: [{ id: 'A', from: 0, to: 4, mode: 'speaker', sfxReplace: true,
      sfx: [{ id: 'effect', at: 0.15 }, { id: 'effect', at: 2.8 }] }],
  };
  const inherited = { bgmTiming: { from: 0.2, to: 0.8, offset: 0 }, scenes: episode.scenes };
  const missing = { audio: { bgm: 'music', libraryDir: join(dir, 'missing') } };
  assert.ok(shouldMixEpisodeAudio(inherited, missing, 'portrait', dir));
  assert.match(validateEpisodeAudio(inherited, { themeJson: missing, duration: 4 }).errors.join(' '), /audio catalog not found/);
  const { config } = resolveAudioConfig(episode);
  const [first, second] = listSfxLayers(episode, config, { duration: 4 });
  episode.bgmTiming = { from: 0.8, to: 2.1, offset: 0.75 };
  episode.sfxTimings = { [first.key]: { from: 1.6, to: 2.3, offset: 0.25 } };
  const [moved, untouched] = listSfxLayers(episode, config, { duration: 4 });
  assert.deepEqual([moved.key, moved.baseFrom, moved.from, moved.to, moved.offset, moved.loop, moved.assetDuration],
    [first.key, 0.15, 1.6, 2.3, 0.25, true, 0.5]);
  assert.deepEqual(untouched, second);
  assert.equal(validateEpisodeAudio({ ...episode, bgmTiming: { ...episode.bgmTiming, to: 4.1 } }, { duration: 4 }).errors.length, 1);
  assert.equal(validateEpisodeAudio({ ...episode, sfxTimings: { [first.key]: { ...episode.sfxTimings[first.key], offset: -1 } } }, { duration: 4 }).errors.length, 1);

  const ep = join(dir, 'episode.json'), out = join(dir, 'timed.mp4');
  writeFileSync(ep, JSON.stringify(episode));
  await renderEpisode(ep, out, { skipCheck: true });
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', out, '-map', '0:a:0', '-f', 'f32le', '-ac', '1', '-ar', '16000', '-']);
  const samples = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  function signal(time, frequency, audible) {
    const amplitude = toneLevel(samples, time, frequency);
    assert.ok(audible ? amplitude > 0.002 : amplitude < 0.001, time + 's, ' + frequency + ' Hz: ' + amplitude);
  }
  signal(0.25, 550, false);
  signal(0.55, 330, false);
  signal(0.85, 330, true);
  signal(1.1, 220, true);
  signal(1.36, 330, true);
  signal(2.2, 220, false);
  signal(1.65, 770, true);
  signal(1.92, 550, true);
  signal(2.16, 770, true);
  signal(2.45, 770, false);
  signal(2.85, 550, true);
  signal(3.15, 770, true);
  signal(2.5, 110, true);
});

test('variety-emotion SFX pack schedules all 20 emotion cues, suppresses redundant auto hits, and works with workbench layer edits', () => {
  const fip = loadTheme('framed-ip').theme;
  const ep = {
    theme: 'framed-ip',
    orientation: 'landscape',
    audio: {
      enabled: true,
      bgm: 'upbeat-groove/rhodes-workbench-96bpm',
      sfxPack: 'variety-emotion',
      sfxDensity: 'normal',
    },
    scenes: [
      { id: 'A01', from: 0, to: 3, mode: 'speaker' }, // plain A-roll jump cut -> ZERO SFX
      {
        id: 'V01', from: 3, to: 14, mode: 'broll-full', template: 'visualFlow',
        items: [
          { image: 'a.png', label: 'Hook', at: 3.15 },
          { image: 'b.png', label: 'Question', at: 6.5 },
          { image: 'c.png', label: 'Wrong', at: 9.8 },
        ],
        cues: { hookAt: 3.15, questionAt: 6.5, wrongAt: 9.8, twistAt: 12.2 },
      },
      {
        id: 'V02', from: 14, to: 26, mode: 'broll-full', template: 'visualFlow',
        items: [
          { image: 's1.png', num: '01', label: 'Step 1', at: 14.2 },
          { image: 's2.png', num: '02', label: 'Step 2', at: 18.0 },
        ],
        cues: { ideaAt: 21.0, correctAt: 24.5 },
      },
      {
        id: 'S01', from: 26, to: 38, mode: 'screen-focus', template: 'screenFocus',
        focus: { crop: [0, 72, 2360, 1500], zoomInSec: 0.35 },
        spotlight: { rect: [100, 100, 400, 200] },
        cues: { spotlightAt: 26.8, setupAt: 31.0, problemAt: 35.0 },
      },
      {
        id: 'S02', from: 38, to: 58, mode: 'screen-focus', template: 'screenFocus',
        focus: { crop: [1565, 72, 1455, 1460], zoomInSec: 0 },
        cues: {
          attentionAt: 38.2, exciteAt: 41.0, censorAt: 43.5, breakdownAt: 46.0,
          confusedAt: 48.2, suspenseAt: 50.2, weirdAt: 52.0, mvpAt: 53.6,
          helplessAt: 55.2, shockAt: 56.8,
        },
      },
    ],
  };
  const { config, errors } = resolveAudioConfig(ep, fip, 'landscape');
  assert.deepEqual(errors, []);
  assert.equal(config.sfxPack, 'variety-emotion');
  const plan = planSceneSfxEvents(ep, config, { duration: 58 });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.events.filter(e => e.sceneId === 'A01').length, 0, 'plain A-roll jump cut must have zero SFX');

  const ids = new Set(plan.events.map(e => e.id));
  const expected20 = [
    'variety/hook-sparkle', 'variety/key-drip-eerie', 'variety/question-knock', 'variety/problem-dingdong',
    'variety/tip-system-start', 'variety/excite-heartbeat', 'variety/twist-spring', 'variety/attention-gong',
    'variety/correct-chime', 'variety/wrong-dagger', 'variety/censor-beep', 'variety/breakdown-scream',
    'variety/confused-dizzy', 'variety/suspense-waterdrop', 'variety/setup-glissando', 'variety/weird-charming',
    'variety/mvp-drop', 'variety/helpless-down', 'variety/shock-gasp', 'variety/idea-thinking',
  ];
  for (const id of expected20) {
    assert.ok(ids.has(id), `expected variety-emotion plan to schedule ${id}`);
  }
  // V01 items at 3.15/6.5/9.8 all had explicit emotion cues -> zero redundant tip-system-start on V01
  assert.equal(plan.events.filter(e => e.sceneId === 'V01' && e.id === 'variety/tip-system-start').length, 0);
  // S01 zoom at 26.0 + spotlightAt 26.8 (<1.8s) -> deduped to 1 key-drip-eerie
  assert.equal(plan.events.filter(e => e.sceneId === 'S01' && e.id === 'variety/key-drip-eerie').length, 1);
});

test('tactile-explainer pack uses 100% pure round-robin tactile foley with zero variety SFX', () => {
  const fip = loadTheme('framed-ip');
  const ep = {
    audio: {
      enabled: true,
      bgm: 'upbeat-groove/rhodes-workbench-96bpm',
      sfxPack: 'tactile-explainer',
      sfxDensity: 'normal',
    },
    scenes: [
      { id: 'A01', from: 0, to: 2.5, mode: 'speaker' }, // plain A-roll jump cut -> ZERO SFX
      {
        id: 'V01', from: 2.5, to: 15, mode: 'broll-full', template: 'visualFlow',
        items: [
          { image: 'a.png', num: '01', label: 'Step 1', at: 3.0 },
          { image: 'b.png', num: '02', label: 'Step 2', at: 6.0 },
          { image: 'c.png', num: '03', label: 'Step 3', at: 9.0 },
        ],
        cues: { enterAt: 11.5, wrongAt: 13.5 },
      },
      {
        id: 'S01', from: 15, to: 30, mode: 'screen-focus', template: 'screenFocus',
        focus: { crop: [0, 72, 2360, 1500], zoomInSec: 0.3 },
        cues: { typeAt: [16.0, 22.0], clickAt: [18.5, 24.5], shutterAt: 20.5, popAt: 26.5, shockAt: 28.5 },
      },
      {
        id: 'V02', from: 30, to: 38, mode: 'broll-full', template: 'visualFlow',
        cues: { paperAt: 30.2, whooshAt: 33.5, correctAt: 36.0 },
      },
    ],
  };
  const { config, errors } = resolveAudioConfig(ep, fip, 'landscape');
  assert.deepEqual(errors, []);
  assert.equal(config.sfxPack, 'tactile-explainer');
  const plan = planSceneSfxEvents(ep, config, { duration: 38 });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.events.filter(e => e.sceneId === 'A01').length, 0, 'plain A-roll jump cut must have zero SFX');

  const ids = plan.events.map(e => e.id);
  // Every single scheduled SFX must be tactile/* — zero noisy variety/* SFX
  assert.ok(ids.every(id => id.startsWith('tactile/')), `expected 100% tactile/*, got ${ids.filter(id => !id.startsWith('tactile/'))}`);
  assert.ok(ids.includes('tactile/key-thock-01'));
  assert.ok(ids.includes('tactile/key-thock-02'));
  assert.ok(ids.includes('tactile/key-thock-03'));
  assert.ok(ids.includes('tactile/typing-burst-short'));
  assert.ok(ids.includes('tactile/typing-burst-creamy'));
  assert.ok(ids.includes('tactile/click-mouse-01'));
  assert.ok(ids.includes('tactile/click-mouse-02'));
  assert.ok(ids.includes('tactile/key-space-settle'));
  assert.ok(ids.includes('tactile/key-topre-soft'));
  assert.ok(ids.includes('tactile/shutter-focus'));
  assert.ok(ids.includes('tactile/pop-dry-soft'));
  assert.ok(ids.includes('tactile/paper-slide-warm'));
  assert.ok(ids.includes('tactile/whoosh-air-micro'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(__dirname, 'screencast-focus.py');
import {
  SCREENCAST_INTERACTION_SFX,
  buildScreencastEpisode,
  measureAudioLoudness,
  planScreencastSfxEvents,
} from './audio-mix.mjs';

const AUDIO_MIX_SCRIPT = join(__dirname, 'audio-mix.mjs');


test('screencast-focus crops whiteboard chrome cleanly and applies input spotlight without clipping', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-screencast-'));
  try {
    const srcMp4 = join(dir, 'src.mp4');
    const cfgPath = join(dir, 'shots.json');
    const previewJpg = join(dir, 'preview.jpg');
    const outMp4 = join(dir, 'out.mp4');

    // Generate synthetic 1920x1080 30fps 2s video:
    // - Bright red browser bar at y=0..240 (must be 100% cropped out in whiteboard shot)
    // - Pure white whiteboard interior at (296, 285, 1557, 995)
    // - Bright white input card at (671, 377, 1554, 599) on light-gray background during t>=1.0s
    // - Blue webcam PiP at bottom-right (1635, 919, 1918, 1078)
    execFileSync('python3', ['-c', `
import sys, cv2, numpy as np, subprocess
out = sys.argv[1]
cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24',
       '-s', '1920x1080', '-r', '30', '-i', 'pipe:0',
       '-c:v', 'libx264', '-pix_fmt', 'yuv420p', out]
p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
for i in range(60):
    img = np.full((1080, 1920, 3), 245, dtype=np.uint8)
    if i < 30:
        img[0:245, :] = (20, 20, 230)  # bright red browser chrome at top
        cv2.rectangle(img, (296, 285), (1557, 995), (255, 255, 255), -1)
    else:
        img[:, :] = (225, 225, 225)
        cv2.rectangle(img, (671, 377), (1554, 599), (255, 255, 255), -1)
    img[919:1078, 1635:1918] = (200, 120, 40)  # PiP corner
    p.stdin.write(img.tobytes())
p.stdin.close()
assert p.wait() == 0
`, srcMp4]);

    writeFileSync(cfgPath, JSON.stringify({
      video: srcMp4,
      pip: { source: [1635, 919, 1918, 1078], w: 264, h: 149, x: 1630, y: 907, radius: 16 },
      previewTimes: [0.3, 0.7, 1.5, 1.8],
      shots: [
        { id: 'wb_pure', from: 0.0, to: 1.0, fit: 'fill', cut: true, whiteboardBox: [296, 285, 1557, 995], bottomExtra: 24 },
        {
          id: 'input_spot', from: 1.0, to: 2.0, fit: 'fill', cut: true,
          rect: [512, 224, 1712, 899],
          spotlight: { box: [671, 377, 1554, 599], radius: 24, dim: 0.48, in: 0.15, out: 0.15 },
        },
      ],
    }, null, 2));

    execFileSync('python3', [
      SCRIPT, '--config', cfgPath, '--preview', previewJpg, '--out', outMp4,
    ], { stdio: 'pipe' });

    assert.ok(statSync(previewJpg).size > 2000, 'preview contact sheet should be created');

    const probe = JSON.parse(execFileSync('ffprobe', [
      '-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height,nb_frames,pix_fmt', '-of', 'json', outMp4,
    ], { encoding: 'utf8' }));
    const st = probe.streams[0];
    assert.equal(st.width, 1920);
    assert.equal(st.height, 1080);
    assert.equal(Number(st.nb_frames), 60);
    assert.equal(st.pix_fmt, 'yuv420p');

    const check = JSON.parse(execFileSync('python3', ['-c', `
import sys, json, cv2, numpy as np
cap = cv2.VideoCapture(sys.argv[1])
cap.set(cv2.CAP_PROP_POS_FRAMES, 10)  # t=0.33s whiteboard
ok, f_wb = cap.read(); assert ok
# Top 40px must NOT contain red browser chrome (R - B should be tiny on pure white)
top = f_wb[0:40, 200:1700].astype(np.float32)
red_excess = float(np.mean(top[:, :, 2] - top[:, :, 0]))
cap.set(cv2.CAP_PROP_POS_FRAMES, 45)  # t=1.50s spotlight
ok, f_sp = cap.read(); assert ok
inside_lum = float(np.mean(f_sp[320:520, 400:1400]))
outside_lum = float(np.mean(f_sp[40:140, 100:600]))
cap.release()
print(json.dumps({"red_excess": red_excess, "inside_lum": inside_lum, "outside_lum": outside_lum}))
`, outMp4], { encoding: 'utf8' }));

    assert.ok(check.red_excess < 10, `browser chrome leaked into whiteboard top edge: red_excess=${check.red_excess}`);
    assert.ok(check.inside_lum - check.outside_lum > 60, `spotlight dimming insufficient: inside=${check.inside_lum}, outside=${check.outside_lum}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


test('screencast-focus glides spotlight cleanly across adjacent UI elements without bright flash', () => {
  const res = JSON.parse(execFileSync('python3', ['-c', `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('sf', sys.argv[1])
sf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sf)
shots = sf.normalize_shots([
    {
        'id': 'btn_star', 'from': 0.0, 'to': 1.0, 'rect': [0, 0, 1920, 1080], 'cut': True,
        'spotlight': {'box': [1200, 100, 1400, 180], 'radius': 14, 'dim': 0.46, 'in': 0.2, 'out': 0.2},
    },
    {
        'id': 'btn_fork', 'from': 1.0, 'to': 2.0, 'rect': [0, 0, 1920, 1080], 'cut': False,
        'ease': 0.4, 'glide': True,
        'spotlight': {'box': [900, 100, 1100, 180], 'radius': 14, 'dim': 0.46, 'in': 0.2, 'out': 0.2},
    },
])
_, _, _, dim_pre, box_pre, _, _ = sf.resolve_shot_state(shots, 0.98)
_, _, _, dim_mid, box_mid, _, _ = sf.resolve_shot_state(shots, 1.20)
_, _, _, dim_post, box_post, _, _ = sf.resolve_shot_state(shots, 1.50)
_, _, _, dim_end, _, _, _ = sf.resolve_shot_state(shots, 1.98)
print(json.dumps({
    'dim_pre': dim_pre, 'box_pre_x0': box_pre[0],
    'dim_mid': dim_mid, 'box_mid_x0': box_mid[0],
    'dim_post': dim_post, 'box_post_x0': box_post[0],
    'dim_end': dim_end,
}))
`, SCRIPT], { encoding: 'utf8' }));

  assert.ok(res.dim_pre > 0.44, `gliding boundary must keep dim steady before handoff: ${res.dim_pre}`);
  assert.ok(res.dim_mid > 0.44, `gliding midpoint must keep dim steady: ${res.dim_mid}`);
  assert.ok(Math.abs(res.box_mid_x0 - 1050) < 2, `spotlight box should interpolate midpoint smoothly: ${res.box_mid_x0}`);
  assert.ok(Math.abs(res.box_post_x0 - 900) < 1, `spotlight box should settle on target: ${res.box_post_x0}`);
  assert.ok(res.dim_end < 0.2, `last spotlight shot should still fade out cleanly: ${res.dim_end}`);
});


function createSyntheticScreencastAudioLib(rootDir) {
  const libDir = join(rootDir, 'audio-lib');
  const sha256 = (abs) => createHash('sha256').update(readFileSync(abs)).digest('hex');

  const makeWav = (relPath, freq, durSec, amp = 0.25) => {
    const abs = join(libDir, relPath);
    mkdirSync(dirname(abs), { recursive: true });
    execFileSync('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', `sine=frequency=${freq}:sample_rate=48000:duration=${durSec}`,
      '-af', `volume=${amp}`,
      '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
      abs,
    ]);
    return { relPath, sha256: sha256(abs) };
  };

  const bgmBed = makeWav('bgm/upbeat-groove/rhodes-workbench-96bpm/loop-bed-60s.wav', 196, 8, 0.22);
  const bgmFull = makeWav('bgm/upbeat-groove/rhodes-workbench-96bpm/loop-60s.wav', 220, 8, 0.22);

  const sfxIds = Array.from(new Set(Object.values(SCREENCAST_INTERACTION_SFX).map((v) => v.id)));
  const sfxEntries = sfxIds.map((id, idx) => {
    const f = makeWav(`sfx/${id}.wav`, 520 + idx * 55, 0.16, 0.28);
    return {
      id,
      kind: 'sfx',
      path: f.relPath,
      sha256: f.sha256,
      category: id.split('/')[0],
      durationSec: 0.16,
      lufs: -22,
      truePeakDb: -10,
      onsetMs: 0.5,
      defaultMixGainDb: -8,
      license: 'CC0-1.0',
      commercialSafe: true,
    };
  });

  const catalog = {
    schemaVersion: '1.0.0',
    bgm: [
      {
        id: 'upbeat-groove/rhodes-workbench-96bpm',
        kind: 'bgm',
        title: 'Rhodes Workbench',
        path: bgmFull.relPath,
        bedLoopPath: bgmBed.relPath,
        sha256: bgmFull.sha256,
        stemsSha256: { loop60: bgmFull.sha256, loopBed60: bgmBed.sha256 },
        moods: ['upbeat-groove'],
        bpm: 96,
        durationSec: 8,
        lufs: -16,
        license: 'CC0-1.0',
        commercialSafe: true,
      },
    ],
    sfx: sfxEntries,
  };
  writeFileSync(join(libDir, 'catalog.json'), JSON.stringify(catalog, null, 2));
  return libDir;
}


test('planScreencastSfxEvents maps desktop interactions, auto cues, muteRanges, and deduplication', () => {
  const cfg = {
    audio: {
      bgm: 'upbeat-groove/rhodes-workbench-96bpm',
      muteRanges: [{ from: 5.0, to: 8.0 }],
    },
    chapters: [
      { num: '01', title: 'Setup', from: 0.5, to: 4.0 },
      { num: '02', title: 'Muted Demo', from: 6.0, to: 7.5 },
    ],
    shots: [
      { id: 's1', from: 0.0, to: 2.0, spotlight: { box: [100, 100, 400, 300] } },
      { id: 's2', from: 2.0, to: 4.0, glide: true, spotlight: { box: [450, 100, 800, 300] } },
      { id: 's3', from: 4.0, to: 5.0, sfx: false, spotlight: { box: [100, 350, 500, 600] } },
      { id: 's4', from: 5.5, to: 7.5, spotlight: { box: [200, 200, 600, 500] } },
      { id: 's5', from: 8.5, to: 10.0, sfx: { type: 'reveal', at: 8.8 } },
    ],
    interactions: [
      { at: 2.05, type: 'click', reason: 'click-replaces-nearby-glide' },
      { at: 6.2, type: 'pop', reason: 'explicit-survives-muteRange' },
      { at: 9.4, type: 'type' },
    ],
  };

  const { events, errors } = planScreencastSfxEvents(cfg, { duration: 10.0 });
  assert.deepEqual(errors, []);

  // Auto spotlight zoom at 0.0, chapter tick at 0.5
  assert.ok(events.some((e) => e.at === 0 && e.id === 'ui-tech/loupe-zoom'));
  assert.ok(events.some((e) => e.at === 0.5 && e.id === 'emphasis/woodblock-tick'));

  // Explicit click at 2.05 wins over auto spotlight glide at 2.0
  assert.ok(events.some((e) => e.at === 2.05 && e.id === 'ui-tech/mouse-click-clean'));
  assert.ok(!events.some((e) => e.at === 2.0 && e.id === 'paper-desk/paper-slide-in'));

  // s3 has sfx: false -> suppressed
  assert.ok(!events.some((e) => e.at === 4.0));

  // Auto cues inside muteRanges [5.0, 8.0] (s4 spotlight at 5.5, chapter 02 at 6.0) are suppressed
  assert.ok(!events.some((e) => e.at === 5.5));
  assert.ok(!events.some((e) => e.at === 6.0));
  // Explicit interaction inside muteRange survives
  assert.ok(events.some((e) => e.at === 6.2 && e.id === 'ui-tech/ui-pop-warm'));

  // Per-shot explicit sfx & trailing interaction preserved
  assert.ok(events.some((e) => e.at === 8.8 && e.id === 'emphasis/chime-reveal-warm'));
  assert.ok(events.some((e) => e.at === 9.4 && e.id === 'ui-tech/key-typing-burst-1s'));

  // Unknown interaction type yields an error
  const bad = planScreencastSfxEvents({ interactions: [{ at: 1.0, type: 'laser-beam' }] }, { duration: 5 });
  assert.ok(bad.errors.some((e) => e.includes('laser-beam')));

  // Disabled audio produces disabled episode
  const off = buildScreencastEpisode({ audio: false, shots: [{ from: 0, to: 3 }] }, { duration: 3 });
  assert.deepEqual(off.errors, []);
  assert.equal(off.episode.audio, false);
});


test('screencast-focus --audio-mix and --remux-audio mix BGM + UI SFX with muteRanges and -16 LUFS', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-screencast-audio-'));
  try {
    const libDir = createSyntheticScreencastAudioLib(dir);
    const srcMp4 = join(dir, 'src.mp4');
    const cfgPath = join(dir, 'shots.json');
    const mixedMp4 = join(dir, 'mixed.mp4');
    const remuxMp4 = join(dir, 'remux.mp4');
    const previewMp3 = join(dir, 'preview.mp3');
    const reportJson = join(dir, 'mix-report.json');

    // 6s synthetic 1920x1080 15fps screencast with voice tone in 0..2.2s and silence in 2.2..6.0s
    // muteRanges will mute BGM during [2.4, 4.1] so we can verify muted window < unmuted tail [4.5, 5.8]
    execFileSync('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'color=c=0xf5f5f5:s=1920x1080:r=15:d=6',
      '-f', 'lavfi', '-i', 'sine=frequency=210:sample_rate=48000:duration=6',
      '-af', "volume='if(lt(t,2.2),0.22,0.0)':eval=frame",
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k', '-ar', '48000',
      srcMp4,
    ]);

    writeFileSync(cfgPath, JSON.stringify({
      video: srcMp4,
      shots: [
        { id: 'intro', from: 0.0, to: 2.0, fit: 'fill', cut: true, rect: [0, 0, 1920, 1080] },
        {
          id: 'spot', from: 2.0, to: 6.0, fit: 'fill', cut: true, rect: [0, 0, 1920, 1080],
          spotlight: { box: [300, 200, 1500, 800], radius: 20, dim: 0.45, in: 0.15, out: 0.15 },
        },
      ],
      chapters: [{ num: '01', title: 'Demo', from: 0.4, to: 2.0 }],
      interactions: [
        { at: 1.0, type: 'click', reason: 'open-menu' },
        { at: 4.8, type: 'reveal', reason: 'show-result' },
      ],
      audio: {
        libraryDir: libDir,
        bgm: 'upbeat-groove/rhodes-workbench-96bpm',
        bgmEnterAt: 0,
        bgmFadeInSec: 0.1,
        bgmFadeOutSec: 0.1,
        bgmUnderVoiceDb: -16,
        targetLufs: -16,
        truePeakDb: -1.2,
        muteRanges: [{ from: 2.4, to: 4.1, fadeSec: 0.1 }],
      },
    }, null, 2));

    // 1. Validate via CLI --check
    const checkOut = JSON.parse(execFileSync('node', [
      AUDIO_MIX_SCRIPT, 'screencast', cfgPath, '--check',
    ], { encoding: 'utf8' }));
    assert.equal(checkOut.enabled, true);
    assert.equal(checkOut.bgmId, 'upbeat-groove/rhodes-workbench-96bpm');
    assert.ok(checkOut.sfxCount >= 4, `expected >= 4 planned SFX events, got ${checkOut.sfxCount}`);

    // 2. Full render via screencast-focus.py --audio-mix --audio-report
    execFileSync('python3', [
      SCRIPT, '--config', cfgPath, '--out', mixedMp4, '--audio-mix', '--audio-report', reportJson,
    ], { stdio: 'pipe' });

    const probe = JSON.parse(execFileSync('ffprobe', [
      '-v', 'error', '-show_entries', 'stream=codec_type,width,height,sample_rate,channels', '-of', 'json', mixedMp4,
    ], { encoding: 'utf8' }));
    const vStream = probe.streams.find((s) => s.codec_type === 'video');
    const aStream = probe.streams.find((s) => s.codec_type === 'audio');
    assert.equal(vStream.width, 1920);
    assert.equal(vStream.height, 1080);
    assert.equal(Number(aStream.sample_rate), 48000);
    assert.equal(Number(aStream.channels), 2);

    const report = JSON.parse(readFileSync(reportJson, 'utf8'));
    assert.equal(report.bgmId, 'upbeat-groove/rhodes-workbench-96bpm');
    assert.ok(report.stats.integratedLufs > -19 && report.stats.integratedLufs < -13,
      `expected integrated loudness near -16 LUFS, got ${report.stats.integratedLufs}`);

    // Verify muteRange [2.4, 4.1] is much quieter than unmuted BGM tail [4.5, 5.8]
    const mutedWav = join(dir, 'muted.wav');
    const tailWav = join(dir, 'tail.wav');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', '2.7', '-t', '1.1', '-i', mixedMp4, mutedWav]);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', '4.5', '-t', '1.1', '-i', mixedMp4, tailWav]);
    const mutedLufs = measureAudioLoudness(mutedWav).integratedLufs;
    const tailLufs = measureAudioLoudness(tailWav).integratedLufs;
    assert.ok(tailLufs - mutedLufs > 15, `muteRange should silence BGM: muted=${mutedLufs}, tail=${tailLufs}`);

    // 3. Fast remux & audio-only preview via --remux-audio --audio-preview
    execFileSync('python3', [
      SCRIPT, '--config', cfgPath, '--remux-audio', mixedMp4, '--out', remuxMp4, '--audio-preview', previewMp3,
    ], { stdio: 'pipe' });
    assert.ok(statSync(previewMp3).size > 4000, 'audio preview MP3 should be created');
    assert.ok(statSync(remuxMp4).size > 4000, 'remuxed MP4 should be created');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

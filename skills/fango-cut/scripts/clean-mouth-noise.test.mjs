import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(__dirname, 'clean-mouth-noise.py');

function runPy(code, args = []) {
  return execFileSync('python3', ['-c', code, ...args], { encoding: 'utf8' });
}

test('clean-mouth-noise audio-clean removes lip-smack & swallow while preserving speech RMS', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-mouth-clean-'));
  try {
    const inWav = join(dir, 'in.wav');
    const outWav = join(dir, 'out.wav');
    const report = join(dir, 'report.json');
    const qaImg = join(dir, 'qa.jpg');

    runPy(`
import sys, wave, numpy as np
sr = 48000
t = np.arange(int(sr * 3.0), dtype=np.float32) / sr
rng = np.random.default_rng(7)
x = rng.normal(0, 10**(-60/20), size=len(t)).astype(np.float32)
# Voiced harmonic speech bursts (200Hz + 400Hz + 600Hz) at ~-18 dB
for a, b in [(0.2, 0.95), (1.85, 2.65)]:
    m = (t >= a) & (t <= b)
    tm = t[m]
    x[m] += 0.14 * (np.sin(2*np.pi*200*tm) + 0.5*np.sin(2*np.pi*400*tm) + 0.3*np.sin(2*np.pi*600*tm))
# Inject realistic sharp 5.2kHz lip-smack (20ms) and aperiodic low-mid swallow/breath noise (160ms, 100-700Hz) inside pause 1.0..1.8s
from scipy.signal import butter, sosfiltfilt
m_smack = (t >= 1.25) & (t <= 1.27)
x[m_smack] += 0.09 * np.sin(2*np.pi*5200*t[m_smack]) * np.hanning(m_smack.sum())
m_sw = (t >= 1.42) & (t <= 1.58)
raw_sw = rng.normal(0, 1.0, size=m_sw.sum()).astype(np.float32)
sos_sw = butter(4, [100.0, 700.0], btype='band', fs=sr, output='sos')
sw = sosfiltfilt(sos_sw, raw_sw)
sw = sw / (np.max(np.abs(sw)) + 1e-12) * 0.045 * np.hanning(m_sw.sum())
x[m_sw] += sw
st = np.stack([x, x], axis=1)
pcm = (np.clip(st, -1, 1) * 32767).astype(np.int16)
with wave.open(sys.argv[1], 'wb') as wf:
    wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(sr)
    wf.writeframes(pcm.tobytes())
`, [inWav]);

    execFileSync('python3', [
      SCRIPT, '--input', inWav, '--output', outWav,
      '--mode', 'audio-clean', '--report', report, '--qa-img', qaImg,
    ], { stdio: 'pipe' });

    const rep = JSON.parse(readFileSync(report, 'utf8'));
    assert.ok(rep.total_events >= 1, `expected >= 1 cleaned event, got ${rep.total_events}`);
    assert.ok(rep.smack_count >= 1, 'expected smack detection');
    assert.ok(rep.swallow_breath_count >= 1, 'expected swallow/breath detection');
    assert.ok(statSync(qaImg).size > 1000, 'expected non-empty QA spectrogram');

    const metrics = JSON.parse(runPy(`
import sys, json, wave, numpy as np
def load(p):
    with wave.open(p, 'rb') as wf:
        sr = wf.getframerate()
        a = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32).reshape(-1, 2) / 32768.0
    return a.mean(axis=1), sr
a, sr = load(sys.argv[1]); b, _ = load(sys.argv[2])
def rms_db(x): return float(20*np.log10(np.sqrt(np.mean(x**2))+1e-12))
def pk_db(x): return float(20*np.log10(np.max(np.abs(x))+1e-12))
print(json.dumps({
  "same_len": len(a) == len(b),
  "speech_diff_db": abs(rms_db(a[int(0.25*sr):int(0.90*sr)]) - rms_db(b[int(0.25*sr):int(0.90*sr)])),
  "pause_drop_db": pk_db(a[int(1.15*sr):int(1.65*sr)]) - pk_db(b[int(1.15*sr):int(1.65*sr)])
}))
`, [inWav, outWav]));

    assert.equal(metrics.same_len, true, 'audio-clean must keep exact sample length');
    assert.ok(metrics.speech_diff_db < 0.2, `speech altered by ${metrics.speech_diff_db} dB`);
    assert.ok(metrics.pause_drop_db >= 18.0, `pause peak drop too small: ${metrics.pause_drop_db} dB`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('clean-mouth-noise protects quiet Whisper words inside low-energy gaps', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-mouth-guard-'));
  try {
    const inWav = join(dir, 'in.wav');
    const outWav = join(dir, 'out.wav');
    const trPath = join(dir, 'transcript.json');
    const report = join(dir, 'report.json');

    runPy(`
import sys, wave, numpy as np
sr = 48000
t = np.arange(int(sr * 2.5), dtype=np.float32) / sr
rng = np.random.default_rng(11)
x = rng.normal(0, 10**(-60/20), size=len(t)).astype(np.float32)
for a, b in [(0.1, 0.7), (1.8, 2.4)]:
    m = (t >= a) & (t <= b)
    x[m] += 0.14 * np.sin(2*np.pi*220*t[m])
# Quiet whispered word at 1.1..1.4s (-36 dB)
m = (t >= 1.1) & (t <= 1.4)
x[m] += 0.025 * np.sin(2*np.pi*500*t[m])
pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
with wave.open(sys.argv[1], 'wb') as wf:
    wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr)
    wf.writeframes(pcm.tobytes())
`, [inWav]);

    writeFileSync(trPath, JSON.stringify({
      words: [
        { start: 0.1, end: 0.7, word: '前句' },
        { start: 1.1, end: 1.4, word: '对' },
        { start: 1.8, end: 2.4, word: '后句' },
      ],
    }));

    execFileSync('python3', [
      SCRIPT, '--input', inWav, '--output', outWav,
      '--transcript', trPath, '--report', report,
    ], { stdio: 'pipe' });

    const rep = JSON.parse(readFileSync(report, 'utf8'));
    assert.equal(rep.total_events, 0, 'pause containing a real Whisper word midpoint must be skipped');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('clean-mouth-noise breath-cut trims long swallow pauses and keeps A/V sync', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-breath-cut-'));
  try {
    const wav = join(dir, 'a.wav');
    const inMp4 = join(dir, 'in.mp4');
    const outMp4 = join(dir, 'out.mp4');
    const cutMap = join(dir, 'cut_map.json');

    runPy(`
import sys, wave, numpy as np
sr = 48000
t = np.arange(int(sr * 3.0), dtype=np.float32) / sr
rng = np.random.default_rng(19)
x = rng.normal(0, 10**(-60/20), size=len(t)).astype(np.float32)
for a, b in [(0.15, 0.85), (2.15, 2.85)]:
    m = (t >= a) & (t <= b)
    x[m] += 0.14 * np.sin(2*np.pi*210*t[m])
from scipy.signal import butter, sosfiltfilt
m_sw = (t >= 1.35) & (t <= 1.55)
raw_sw = rng.normal(0, 1.0, size=m_sw.sum()).astype(np.float32)
sos_sw = butter(4, [100.0, 700.0], btype='band', fs=sr, output='sos')
sw = sosfiltfilt(sos_sw, raw_sw)
sw = sw / (np.max(np.abs(sw)) + 1e-12) * 0.045 * np.hanning(m_sw.sum())
x[m_sw] += sw
pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
with wave.open(sys.argv[1], 'wb') as wf:
    wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr)
    wf.writeframes(pcm.tobytes())
`, [wav]);

    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=0x223344:s=320x180:r=30:d=3.0',
      '-i', wav,
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest',
      inMp4,
    ]);

    execFileSync('python3', [
      SCRIPT, '--input', inMp4, '--output', outMp4,
      '--mode', 'breath-cut', '--min-cut-sec', '0.45', '--keep-pause-sec', '0.16',
      '--cut-map', cutMap,
    ], { stdio: 'pipe' });

    const cm = JSON.parse(readFileSync(cutMap, 'utf8'));
    assert.equal(cm.segments.length, 2, 'expected 2 kept segments around trimmed long pause');
    assert.ok(cm.dst_duration < cm.src_duration - 0.7, `expected >=0.7s trimmed, got ${cm.src_duration} -> ${cm.dst_duration}`);

    const probe = JSON.parse(execFileSync('ffprobe', [
      '-v', 'error', '-show_entries', 'stream=codec_type,duration', '-of', 'json', outMp4,
    ], { encoding: 'utf8' }));
    const vDur = Number(probe.streams.find(s => s.codec_type === 'video').duration);
    const aDur = Number(probe.streams.find(s => s.codec_type === 'audio').duration);
    assert.ok(vDur < 2.35, `expected trimmed video duration < 2.35s, got ${vDur}`);
    assert.ok(Math.abs(vDur - aDur) < 0.08, `A/V drift too large: v=${vDur}, a=${aDur}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

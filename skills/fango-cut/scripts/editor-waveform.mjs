// Stream the local soundtrack and retain one peak per display bucket.
import { spawn } from 'node:child_process';

export async function waveform(file, duration, { signal } = {}) {
  const rate = 4000;
  const peaks = new Uint8Array(Math.max(1, Math.min(4096, Math.ceil(duration * 80))));
  const samplesPerPeak = Math.max(1, duration * rate / peaks.length);
  const ffmpeg = spawn('ffmpeg', [
    '-nostdin', '-v', 'error', '-i', file, '-map', '0:a:0', '-vn',
    '-t', String(duration), '-ac', '1', '-ar', String(rate), '-f', 's16le', 'pipe:1',
  ], { stdio: ['ignore', 'pipe', 'pipe'], signal });
  let error = '';
  ffmpeg.stderr.setEncoding('utf8').on('data', chunk => { error = (error + chunk).slice(-2048); });
  const finished = new Promise((resolve, reject) => {
    ffmpeg.once('error', reject);
    ffmpeg.once('close', code => code === 0 ? resolve() : reject(new Error(error || '无法读取音轨')));
  });
  let pending = Buffer.alloc(0), n = 0;
  await Promise.all([finished, (async () => {
    for await (const chunk of ffmpeg.stdout) {
      const pcm = pending.length ? Buffer.concat([pending, chunk]) : chunk;
      for (let i = 0; i + 1 < pcm.length; i += 2, n++) {
        const index = Math.min(peaks.length - 1, Math.floor(n / samplesPerPeak));
        const magnitude = Math.min(255, Math.abs(pcm.readInt16LE(i)) >> 7);
        if (magnitude > peaks[index]) peaks[index] = magnitude;
      }
      pending = pcm.subarray(pcm.length - pcm.length % 2);
    }
  })()]);
  return Array.from(peaks);
}

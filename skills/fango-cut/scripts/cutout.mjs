#!/usr/bin/env node
// Native macOS Apple Vision portrait cutout helper (compiles cutout.swift once into ~/.cache/fango-cut/cutout-bin).

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const SWIFT_SRC = join(SCRIPT_DIR, 'cutout.swift');

export function ensureCutoutBinary() {
  const cacheDir = join(process.env.HOME || '/tmp', '.cache', 'fango-cut');
  mkdirSync(cacheDir, { recursive: true });
  const binPath = join(cacheDir, 'cutout-bin');
  const needsBuild =
    !existsSync(binPath) ||
    statSync(SWIFT_SRC).mtimeMs > statSync(binPath).mtimeMs;
  if (needsBuild) {
    execFileSync('swiftc', ['-O', SWIFT_SRC, '-o', binPath], { stdio: 'inherit' });
  }
  return binPath;
}


export function detectFaceBox(inPath) {
  if (process.platform !== 'darwin') return null;
  try {
    const bin = ensureCutoutBinary();
    const out = execFileSync(bin, ['face', resolve(inPath)], {
      stdio: ['ignore', 'pipe', 'ignore'],
      encoding: 'utf8',
    }).trim();
    const parsed = JSON.parse(out);
    return parsed?.found ? parsed : null;
  } catch {
    return null;
  }
}

export function cutoutFrame(inPath, outPath, { quality = 'accurate', width, height } = {}) {
  const bin = ensureCutoutBinary();
  mkdirSync(dirname(resolve(outPath)), { recursive: true });
  const args = ['frame', resolve(inPath), resolve(outPath), quality];
  if (width && height) args.push(String(width), String(height));
  execFileSync(bin, args, { stdio: 'inherit' });
  return resolve(outPath);
}

export async function cutoutClipToMov(videoPath, startSec, endSec, outMov, {
  fps = 30,
  width = 454,
  height = 808,
  quality = 'accurate',
} = {}) {
  const bin = ensureCutoutBinary();
  mkdirSync(dirname(resolve(outMov)), { recursive: true });

  const swiftProc = spawn(bin, [
    'clip',
    resolve(videoPath),
    String(startSec),
    String(endSec),
    String(fps),
    String(width),
    String(height),
    quality,
  ], { stdio: ['ignore', 'pipe', 'inherit'] });

  const ffProc = spawn('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'rawvideo',
    '-pix_fmt', 'rgba',
    '-s', `${width}x${height}`,
    '-r', String(fps),
    '-i', '-',
    '-c:v', 'prores_ks',
    '-profile:v', '4444',
    '-pix_fmt', 'yuva444p10le',
    '-vendor', 'apl0',
    '-an',
    resolve(outMov),
  ], { stdio: ['pipe', 'inherit', 'inherit'] });

  swiftProc.stdout.pipe(ffProc.stdin);

  const [sCode, fCode] = await Promise.all([
    new Promise(r => swiftProc.on('close', r)),
    new Promise(r => ffProc.on('close', r)),
  ]);
  if (sCode !== 0) throw new Error(`cutout clip exited with code ${sCode}`);
  if (fCode !== 0) throw new Error(`ffmpeg prores exited with code ${fCode}`);
  return resolve(outMov);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'frame' && rest.length >= 2) {
    cutoutFrame(rest[0], rest[1], { quality: rest[2] || 'accurate' });
  } else if (cmd === 'clip' && rest.length >= 4) {
    await cutoutClipToMov(rest[0], Number(rest[1]), Number(rest[2]), rest[3], {
      fps: Number(rest[4] || 30),
      width: Number(rest[5] || 454),
      height: Number(rest[6] || 808),
      quality: rest[7] || 'accurate',
    });
  } else {
    console.error('usage:\n  node cutout.mjs frame <in.jpg> <out.png> [accurate|balanced]\n  node cutout.mjs clip <in.mp4> <start> <end> <out.mov> [fps] [w] [h] [balanced]');
    process.exit(1);
  }
}

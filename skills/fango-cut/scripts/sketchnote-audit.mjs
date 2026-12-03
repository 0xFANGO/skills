#!/usr/bin/env node
// Automated mechanical framing, locked-camera, zone-isolation, and PiP-clearance auditor
// for Living Sketchnote HTML/Canvas scenes exposing `window.auditAt(t)`.

import { createRequire } from 'module';
import { existsSync } from 'fs';
import { resolve } from 'path';
import { pathToFileURL } from 'url';

export const DEFAULT_STAGE_BOUNDS = {
  pip: { x0: 1544, y0: 14, x1: 1896, y1: 216 },
  safeHold: { x0: 32, y0: 82, x1: 1536, y1: 906 },
  camPosTol: 0.01,
  camZoomTol: 0.0001,
  bleedAlphaTol: 0.001,
};

export function boxesOverlap(boxArr, rect) {
  const [x0, y0, x1, y1] = boxArr;
  return !(x1 <= rect.x0 || x0 >= rect.x1 || y1 <= rect.y0 || y0 >= rect.y1);
}

/**
 * Pure validator over sampled `{ block, t, state }` entries returned by `window.auditAt(t)`.
 * Enforces all 6 hard framing invariants:
 *   1. CAMERA_DRIFT (vx=vy=vz=0 during hold)
 *   2. NEIGHBOR_BLEED (zero non-active zones with alpha > tol during hold)
 *   3. MISSING_ACTIVE (active zone must be visible during hold)
 *   4. OUT_OF_SAFE_STAGE (active zone screenBox stays inside safeHold)
 *   5. PIP_COLLISION (active zone never overlaps live PiP)
 *   6. POSTER_DRIFT & POSTER_PIP_COLLISION (poster stays locked & content zones clear PiP)
 */
export function auditFramingTimeline(samples, opts = {}) {
  const cfg = { ...DEFAULT_STAGE_BOUNDS, ...opts };
  const violations = [];
  const counts = { total: 0, hold: 0, transition: 0, poster: 0 };
  let prevByBlock = new Map();

  for (const item of samples) {
    const blk = item.block ?? 'default';
    const t = item.t;
    const st = item.state;
    const prev = prevByBlock.get(blk) ?? null;
    counts.total++;

    if (st.mode === 'hold') {
      counts.hold++;
      if (prev && prev.mode === 'hold' && prev.activeZone === st.activeZone) {
        const dx = Math.abs(st.cam.x - prev.cam.x);
        const dy = Math.abs(st.cam.y - prev.cam.y);
        const dz = Math.abs(st.cam.z - prev.cam.z);
        if (dx > cfg.camPosTol || dy > cfg.camPosTol || dz > cfg.camZoomTol) {
          violations.push({
            code: 'CAMERA_DRIFT',
            block: blk,
            t,
            zone: st.activeZone,
            message: `[CAMERA_DRIFT] Block ${blk} t=${t} zone=${st.activeZone}: dx=${dx} dy=${dy} dz=${dz}`,
          });
        }
      }

      const intruders = (st.visibleZones || []).filter(
        z => z.zone !== st.activeZone && z.alpha > cfg.bleedAlphaTol,
      );
      if (intruders.length > 0) {
        violations.push({
          code: 'NEIGHBOR_BLEED',
          block: blk,
          t,
          zone: st.activeZone,
          message: `[NEIGHBOR_BLEED] Block ${blk} t=${t} active=${st.activeZone}: intruders=${JSON.stringify(intruders)}`,
        });
      }

      const act = (st.visibleZones || []).find(z => z.zone === st.activeZone);
      if (!act) {
        violations.push({
          code: 'MISSING_ACTIVE',
          block: blk,
          t,
          zone: st.activeZone,
          message: `[MISSING_ACTIVE] Block ${blk} t=${t} zone=${st.activeZone}`,
        });
      } else {
        const [x0, y0, x1, y1] = act.screenBox;
        const s = cfg.safeHold;
        if (x0 < s.x0 || y0 < s.y0 || x1 > s.x1 || y1 > s.y1) {
          violations.push({
            code: 'OUT_OF_SAFE_STAGE',
            block: blk,
            t,
            zone: st.activeZone,
            message: `[OUT_OF_SAFE_STAGE] Block ${blk} t=${t} zone=${st.activeZone} box=[${x0},${y0},${x1},${y1}] limit=[${s.x0},${s.y0},${s.x1},${s.y1}]`,
          });
        }
        if (boxesOverlap(act.screenBox, cfg.pip)) {
          violations.push({
            code: 'PIP_COLLISION',
            block: blk,
            t,
            zone: st.activeZone,
            message: `[PIP_COLLISION] Block ${blk} t=${t} zone=${st.activeZone} box=[${x0},${y0},${x1},${y1}]`,
          });
        }
      }
    } else if (st.mode === 'transition') {
      counts.transition++;
    } else if (st.mode === 'poster') {
      counts.poster++;
      if (prev && prev.mode === 'poster') {
        const dx = Math.abs(st.cam.x - prev.cam.x);
        const dy = Math.abs(st.cam.y - prev.cam.y);
        const dz = Math.abs(st.cam.z - prev.cam.z);
        if (dx > cfg.camPosTol || dy > cfg.camPosTol || dz > cfg.camZoomTol) {
          violations.push({
            code: 'POSTER_DRIFT',
            block: blk,
            t,
            zone: 'POSTER',
            message: `[POSTER_DRIFT] Block ${blk} t=${t}: dx=${dx} dy=${dy} dz=${dz}`,
          });
        }
      }
      for (const z of st.visibleZones || []) {
        if (z.zone === 'POSTER') continue;
        if (boxesOverlap(z.screenBox, cfg.pip)) {
          violations.push({
            code: 'POSTER_PIP_COLLISION',
            block: blk,
            t,
            zone: z.zone,
            message: `[POSTER_PIP_COLLISION] Block ${blk} t=${t} zone=${z.zone} box=[${z.screenBox.join(',')}]`,
          });
        }
      }
    }

    prevByBlock.set(blk, st);
  }

  return { ok: violations.length === 0, counts, violations };
}

export function parseRangesArg(spec) {
  return spec.split(',').map((chunk, i) => {
    const parts = chunk.trim().split(':');
    if (parts.length === 3) {
      return [parts[0], Number(parts[1]), Number(parts[2])];
    }
    if (parts.length === 2) {
      return [`B${i + 1}`, Number(parts[0]), Number(parts[1])];
    }
    throw new Error(`Invalid range entry: "${chunk}" (expected "NAME:START:END" or "START:END")`);
  });
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ].filter(Boolean);
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return undefined;
}

async function runCli() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log('Usage: node sketchnote-audit.mjs <index.html> --ranges "A:0:140.76,B:246.77:268.20" [--step 0.2]');
    process.exit(0);
  }

  const htmlPath = resolve(args[0]);
  let rangesSpec = '';
  let step = 0.2;
  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--ranges') rangesSpec = args[++i];
    else if (args[i] === '--step') step = Number(args[++i]);
  }
  if (!rangesSpec) {
    console.error('Error: --ranges is required (e.g. --ranges "A:0:140.76")');
    process.exit(2);
  }

  const ranges = parseRangesArg(rangesSpec);
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright-core');
  const executablePath = findChrome();
  const browser = await chromium.launch({ executablePath, headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => {
    console.error('PAGEERROR:', e.message);
    process.exit(1);
  });

  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' });
  await page.waitForFunction(() => window.READY === true, null, { timeout: 20000 });

  const samples = [];
  for (const [block, t0, t1] of ranges) {
    for (let t = t0; t <= t1 + 1e-6; t = +(t + step).toFixed(3)) {
      const state = await page.evaluate(ts => window.auditAt(ts), t);
      samples.push({ block, t, state });
    }
  }
  await browser.close();

  const res = auditFramingTimeline(samples);
  console.log(
    `Audited ${res.counts.total} timestamps (hold=${res.counts.hold}, transition=${res.counts.transition}, poster=${res.counts.poster})`,
  );
  if (!res.ok) {
    console.error(`FOUND ${res.violations.length} VIOLATIONS:`);
    for (const v of res.violations.slice(0, 30)) console.error('  ' + v.message);
    process.exit(1);
  }
  console.log('100% PASS — ZERO camera drift, ZERO neighbor bleed, ZERO safe-stage/PiP collisions!');
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname);
if (isMain) {
  runCli().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { auditFramingTimeline, boxesOverlap, parseRangesArg, DEFAULT_STAGE_BOUNDS } from './sketchnote-audit.mjs';

function makeHoldSample(block, t, activeZone, cam, visibleZones) {
  return {
    block,
    t,
    state: { mode: 'hold', activeZone, cam, visibleZones },
  };
}

describe('sketchnote-audit', () => {
  it('passes cleanly when camera is locked, zone is isolated, and poster clears PiP', () => {
    const cam1 = { x: 640, y: 360, z: 1.12 };
    const posterCam = { x: 1624, y: 1019, z: 0.415 };
    const samples = [
      makeHoldSample('A', 0.0, 'A1', cam1, [{ zone: 'A1', alpha: 1, screenBox: [120, 140, 1480, 860] }]),
      makeHoldSample('A', 0.2, 'A1', cam1, [{ zone: 'A1', alpha: 1, screenBox: [120, 140, 1480, 860] }]),
      { block: 'A', t: 10.6, state: { mode: 'transition', activeZone: 'A2', cam: { x: 1000, y: 360, z: 1.1 }, visibleZones: [] } },
      {
        block: 'A',
        t: 135.2,
        state: {
          mode: 'poster',
          activeZone: 'POSTER',
          cam: posterCam,
          visibleZones: [
            { zone: 'A1', alpha: 1, screenBox: [180, 120, 680, 380] },
            { zone: 'A7', alpha: 1, screenBox: [1050, 480, 1510, 760] },
            { zone: 'POSTER', alpha: 1, screenBox: [160, 100, 1680, 890] },
          ],
        },
      },
      {
        block: 'A',
        t: 135.4,
        state: {
          mode: 'poster',
          activeZone: 'POSTER',
          cam: posterCam,
          visibleZones: [
            { zone: 'A1', alpha: 1, screenBox: [180, 120, 680, 380] },
            { zone: 'A7', alpha: 1, screenBox: [1050, 480, 1510, 760] },
            { zone: 'POSTER', alpha: 1, screenBox: [160, 100, 1680, 890] },
          ],
        },
      },
    ];

    const res = auditFramingTimeline(samples);
    assert.equal(res.ok, true);
    assert.equal(res.violations.length, 0);
    assert.deepEqual(res.counts, { total: 5, hold: 2, transition: 1, poster: 2 });
  });

  it('flags CAMERA_DRIFT when camera pans or zooms while speaking', () => {
    const samples = [
      makeHoldSample('A', 110.0, 'A7', { x: 3270, y: 1360, z: 0.94 }, [{ zone: 'A7', alpha: 1, screenBox: [120, 140, 1480, 840] }]),
      makeHoldSample('A', 110.2, 'A7', { x: 3270, y: 1364, z: 0.92 }, [{ zone: 'A7', alpha: 1, screenBox: [120, 140, 1480, 840] }]),
    ];
    const res = auditFramingTimeline(samples);
    assert.equal(res.ok, false);
    assert.equal(res.violations[0].code, 'CAMERA_DRIFT');
  });

  it('flags NEIGHBOR_BLEED when an unrelated whiteboard zone intrudes during hold', () => {
    const cam = { x: 3270, y: 1360, z: 1.1 };
    const samples = [
      makeHoldSample('A', 120.0, 'A7', cam, [
        { zone: 'A7', alpha: 1, screenBox: [120, 140, 1480, 840] },
        { zone: 'A6', alpha: 1, screenBox: [-200, 140, 320, 840] },
      ]),
    ];
    const res = auditFramingTimeline(samples);
    assert.equal(res.ok, false);
    assert.equal(res.violations[0].code, 'NEIGHBOR_BLEED');
  });

  it('flags OUT_OF_SAFE_STAGE and PIP_COLLISION when active zone hits live PiP or subtitles', () => {
    const cam = { x: 800, y: 400, z: 1.0 };
    const samples = [
      makeHoldSample('B', 250.0, 'B1', cam, [
        { zone: 'B1', alpha: 1, screenBox: [120, 100, 1620, 940] },
      ]),
    ];
    const res = auditFramingTimeline(samples);
    assert.equal(res.ok, false);
    const codes = res.violations.map(v => v.code);
    assert.ok(codes.includes('OUT_OF_SAFE_STAGE'));
    assert.ok(codes.includes('PIP_COLLISION'));
  });

  it('flags POSTER_PIP_COLLISION and POSTER_DRIFT on pull-back summary posters', () => {
    const samples = [
      {
        block: 'D',
        t: 418.0,
        state: {
          mode: 'poster',
          activeZone: 'POSTER',
          cam: { x: 1624, y: 1019, z: 0.435 },
          visibleZones: [{ zone: 'D2', alpha: 1, screenBox: [900, 180, 1590, 480] }],
        },
      },
      {
        block: 'D',
        t: 418.2,
        state: {
          mode: 'poster',
          activeZone: 'POSTER',
          cam: { x: 1628, y: 1019, z: 0.435 },
          visibleZones: [{ zone: 'D2', alpha: 1, screenBox: [900, 230, 1500, 480] }],
        },
      },
    ];
    const res = auditFramingTimeline(samples);
    assert.equal(res.ok, false);
    const codes = res.violations.map(v => v.code);
    assert.ok(codes.includes('POSTER_PIP_COLLISION'));
    assert.ok(codes.includes('POSTER_DRIFT'));
  });

  it('parses block range strings and detects box overlaps accurately', () => {
    assert.deepEqual(parseRangesArg('A:0:140.76,246.77:268.20'), [
      ['A', 0, 140.76],
      ['B2', 246.77, 268.2],
    ]);
    assert.equal(boxesOverlap([100, 100, 1544, 500], DEFAULT_STAGE_BOUNDS.pip), false);
    assert.equal(boxesOverlap([100, 100, 1545, 500], DEFAULT_STAGE_BOUNDS.pip), true);
  });
});

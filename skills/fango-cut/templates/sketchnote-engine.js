// Living Sketchnote + Mechanical Diagram Engine v2
// Enforces:
//   1. Locked-Camera Speaking Invariant (vx=vy=vz=0 during every speaking hold)
//   2. Breath-Gap Whip Pan Transitions (crisp 0.50-0.65s pan strictly between sentences)
//   3. Strict Zone Isolation Focus (zero unrelated whiteboard intrusion during close-ups;
//      all completed zones bloom back together on intentional Pull-Back Posters)
const W = 1920, H = 1080, FPS = 30;
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const TAU = Math.PI * 2;

// ---------- Disciplined Editorial Palette (matches warm cream screencast #F3F0E4) ----------
const PAPER = '#F8F4E8';
const PAPER_CARD = '#FFFDF7';
const DOT = 'rgba(146, 138, 120, 0.38)';
const INK = '#1B212A';
const INK2 = '#59564E';
const INK3 = '#858074';
const GRY = 'rgba(96, 94, 108, 0.12)';
const GRY2 = 'rgba(82, 82, 96, 0.22)';
const GRYD = 'rgba(54, 58, 72, 0.38)';
const YEL = 'rgba(246, 188, 46, 0.72)';
const YELS = 'rgba(246, 188, 46, 0.26)';
const YELD = '#D98E0E';
const YEL_SOLID = '#F4B62A';
const BLU = 'rgba(42, 98, 184, 0.18)';
const BLUM = 'rgba(42, 98, 184, 0.62)';
const BLUD = '#22529A';
const RED = 'rgba(216, 72, 36, 0.18)';
const REDM = 'rgba(216, 72, 36, 0.78)';
const REDD = '#C93E1C';
const GRN = 'rgba(38, 142, 92, 0.18)';
const GRNM = 'rgba(38, 142, 92, 0.70)';
const GRND = '#1B7A4B';

const F_HAND = '"Hannotate SC", "PingFang SC", "Hiragino Sans GB", sans-serif';
const F_CLEAN = '"PingFang SC", "Hiragino Sans GB", sans-serif';
const F_MONO = '"Maple Mono NF CN", "SF Mono", monospace';

// ---------- Deterministic Seeded Randomness + Calm 10fps Boil ----------
let SEED = 1, BOIL = 0;
function rnd() {
  SEED |= 0;
  SEED = (SEED + 0x6D2B79F5) | 0;
  let t = Math.imul(SEED ^ (SEED >>> 15), 1 | SEED);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rr = (a, b) => a + (b - a) * rnd();
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const eio = t => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const eo = t => 1 - Math.pow(1 - clamp(t), 3);
const whipEase = t => { t = clamp(t); return t < 0.5 ? 16 * Math.pow(t, 5) : 1 - Math.pow(-2 * t + 2, 5) / 2; };
const BO = [0, 0.62, -0.52];

// ---------- Geometry Helpers ----------
function resample(pts, step = 4) {
  if (pts.length < 2) return pts.slice();
  const out = [pts[0].slice()];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let k = 1; k <= n; k++) out.push([x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n]);
  }
  return out;
}
function noiseFn(amp) {
  const ks = [
    [amp, rr(0.003, 0.008), rr(0, TAU), rr(0.32, 0.65)],
    [amp * 0.45, rr(0.012, 0.022), rr(0, TAU), rr(0.32, 0.65)],
    [amp * 0.2, rr(0.032, 0.055), rr(0, TAU), rr(0.32, 0.65)],
  ];
  const b = BO[BOIL];
  return s => ks.reduce((a, [A, f, p, d]) => a + A * Math.sin(f * s + p + d * b), 0);
}
function jitter(pts, amp = 1.2) {
  const P = resample(pts, 4), n = noiseFn(amp), out = [];
  let s = 0;
  for (let i = 0; i < P.length; i++) {
    if (i) s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const L = Math.hypot(tx, ty) || 1;
    tx /= L; ty /= L;
    const d = n(s);
    out.push([P[i][0] - ty * d, P[i][1] + tx * d]);
  }
  return out;
}
const line = (x1, y1, x2, y2) => [[x1, y1], [x2, y2]];
function ell(cx, cy, rx, ry, a0 = 0, a1 = TAU, n = 72, rot = 0) {
  const p = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * i / n, x = rx * Math.cos(a), y = ry * Math.sin(a);
    p.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return p;
}
function rrect(x, y, w, h, r = 18) {
  r = Math.min(r, w / 2, h / 2);
  const p = [];
  const arc = (cx, cy, a0) => {
    for (let i = 0; i <= 7; i++) {
      const a = a0 + (Math.PI / 2) * i / 7;
      p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  };
  arc(x + w - r, y + r, -Math.PI / 2);
  arc(x + w - r, y + h - r, 0);
  arc(x + r, y + h - r, Math.PI / 2);
  arc(x + r, y + r, Math.PI);
  return p;
}
function diamond(cx, cy, rx, ry) {
  return [[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]];
}
function bez(p0, p1, p2, p3, n = 44) {
  const o = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    o.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return o;
}
function quad(p0, p1, p2, n = 36) {
  const o = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    o.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
  return o;
}
const shift = (pts, dx, dy) => pts.map(([x, y]) => [x + dx, y + dy]);
function pathOf(pts, close = true) {
  const p = new Path2D();
  if (!pts.length) return p;
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
  if (close) p.closePath();
  return p;
}
function bbox(pts) {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (const [x, y] of pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return [a, b, c, d];
}
function ptOnPath(pts, u) {
  u = clamp(u);
  const idx = u * (pts.length - 1);
  const i = Math.floor(idx), f = idx - i;
  const a = pts[i], b = pts[Math.min(pts.length - 1, i + 1)];
  return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
}
function tangentOnPath(pts, u) {
  const a = ptOnPath(pts, clamp(u - 0.015)), b = ptOnPath(pts, clamp(u + 0.015));
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

// ---------- Core Drawing Primitives (respects parent ctx.globalAlpha for clean Zone Isolation!) ----------
function inkDraw(pts, o = {}, prog = 1) {
  if (prog <= 0.001) return;
  let { w = 2.8, amp = 1.25, passes = 2, col = INK, closed = false, alpha = 1, dash = null } = o;
  let base;
  if (closed) {
    base = resample(pts.concat([pts[0]]), 4);
    const st = Math.floor(rr(0, Math.max(1, base.length - 2)));
    base = base.slice(st).concat(base.slice(1, st + 1));
    base = base.concat(base.slice(1, 2 + Math.floor(base.length * rr(0.015, 0.035))));
  } else {
    base = resample(pts, 4);
  }
  ctx.save();
  const baseA = ctx.globalAlpha;
  ctx.strokeStyle = col;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let p = 0; p < passes; p++) {
    const P = jitter(base, amp * (p ? 1.35 : 1));
    const n = Math.max(2, Math.floor(P.length * clamp(prog)));
    const wn = noiseFn(0.18);
    ctx.globalAlpha = baseA * alpha * (p ? 0.44 : 0.94);
    let s = 0;
    for (let i = 0; i < n - 1; i += 6) {
      let on = true;
      if (dash) on = (s % (dash[0] + dash[1])) < dash[0];
      const end = Math.min(n - 1, i + 6);
      for (let j = i + 1; j <= end; j++) s += Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]);
      if (!on) continue;
      ctx.beginPath();
      ctx.moveTo(P[i][0], P[i][1]);
      for (let j = i + 1; j <= end; j++) ctx.lineTo(P[j][0], P[j][1]);
      ctx.lineWidth = w * (p ? 0.62 : 1) * (1 + wn(i * 4));
      ctx.stroke();
    }
  }
  ctx.restore();
}

function markerDraw(clips, o = {}, prog = 1) {
  if (prog <= 0.001) return;
  const { col = GRY, w = 18, ang = -0.52, gap = 0.64, amp = 1.6, edge = false, op = 'multiply', alpha = 1 } = o;
  const region = jitter(clips[0].concat([clips[0][0]]), amp);
  const [x0, y0, x1, y1] = bbox(region);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const R = Math.hypot(x1 - x0, y1 - y0) / 2 + w;
  const strokes = [];
  for (let o2 = -R; o2 < R; o2 += w * gap * rr(0.88, 1.12)) {
    strokes.push([o2, w * rr(0.92, 1.06), rr(-3, 3), rr(-5, 5), rr(-5, 5), rr(-2, 2)]);
  }
  ctx.save();
  const baseA = ctx.globalAlpha;
  ctx.globalAlpha = baseA * alpha;
  ctx.clip(pathOf(region));
  if (clips.length > 1) {
    const p = pathOf(region);
    for (let i = 1; i < clips.length; i++) p.addPath(pathOf(clips[i]));
    ctx.clip(p, 'evenodd');
  }
  ctx.globalCompositeOperation = op;
  ctx.strokeStyle = col;
  ctx.lineCap = 'round';
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  const stop = -R + 2 * R * clamp(prog);
  for (const [o2, lw, bow, a, b, c] of strokes) {
    if (o2 >= stop) break;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(-R + a, o2);
    ctx.quadraticCurveTo(0, o2 + bow, R + b, o2 + c);
    ctx.stroke();
  }
  ctx.restore();
  if (edge && prog >= 0.99) {
    ctx.save();
    const bA = ctx.globalAlpha;
    ctx.clip(pathOf(region));
    ctx.globalCompositeOperation = op;
    ctx.strokeStyle = col;
    ctx.globalAlpha = bA * 0.35 * alpha;
    ctx.lineWidth = 3.5;
    ctx.stroke(pathOf(region));
    ctx.restore();
  }
}

function mstrokeDraw(pts, o = {}, prog = 1) {
  if (prog <= 0.001) return;
  const { col = YEL, w = 10, amp = 1.0, op = 'multiply', alpha = 1 } = o;
  const P = jitter(pts, amp);
  const n = Math.max(2, Math.ceil(P.length * clamp(prog)));
  ctx.save();
  ctx.globalCompositeOperation = op;
  ctx.globalAlpha = ctx.globalAlpha * alpha;
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(pathOf(P.slice(0, n), false));
  ctx.restore();
}

function drawSketchText(s, x, y, size, o = {}, prog = 1) {
  if (prog <= 0.001) return;
  const {
    font = F_HAND,
    weight = 700,
    col = INK,
    align = 'left',
    baseline = 'alphabetic',
    rot = 0,
    hi = null,
    hiPad = 10,
    hiH = 0.44,
    alpha = 1,
  } = o;
  ctx.save();
  const baseA = ctx.globalAlpha;
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textBaseline = baseline;
  const tw = ctx.measureText(s).width;
  const xStart = align === 'center' ? -tw / 2 : align === 'right' ? -tw : 0;

  if (hi) {
    const hp = eo(clamp(prog * 1.15));
    const hy = baseline === 'middle' ? size * 0.08 : -size * 0.24;
    const hpts = [[xStart - hiPad, hy], [xStart + tw + hiPad, hy - 1.5]];
    mstrokeDraw(hpts, { col: hi, w: size * hiH, amp: 1.1 }, hp);
  }

  const p = eo(clamp(prog));
  const revealX = xStart - 12 + (tw + 36) * p;
  ctx.beginPath();
  const topY = baseline === 'middle' ? -size * 0.85 : -size * 1.15;
  const botY = baseline === 'middle' ? size * 0.85 : size * 0.45;
  ctx.moveTo(xStart - 20, topY);
  ctx.lineTo(revealX + 12, topY);
  ctx.lineTo(revealX - 10, botY);
  ctx.lineTo(xStart - 20, botY);
  ctx.closePath();
  ctx.clip();

  ctx.globalAlpha = baseA * alpha * clamp(prog * 2.5);
  ctx.fillStyle = col;
  ctx.textAlign = 'left';
  ctx.fillText(s, xStart, 0);
  ctx.restore();
}

// ---------- Locked-Shot Schedule Camera + Strict Zone Isolation ----------
// Each shot in `shots`:
//   {
//     zone: 'A1' | 'A2' | ... | 'POSTER',
//     hold: [tStart, tEnd],    // camera is 100% LOCKED DEAD-STILL during [tStart, tEnd]
//     box: [x, y, w, h],       // world bounding box of this zone (used for auto-framing & audit!)
//     sx?: 835, sy?: 500,      // target screen center (avoids top-left pill, top-right PiP, bottom subs)
//     z?: number,              // optional explicit zoom; if omitted, auto-computed to fit Golden Stage!
//     ease?: 'whip' | 'eio',   // transition ease arriving into this shot (default 'whip' for pans, 'eio' for POSTER)
//   }
function computeShotCam(shot) {
  const [bx, by, bw, bh] = shot.box;
  const cx = bx + bw / 2;
  const cy = by + bh / 2;
  const isPoster = shot.zone === 'POSTER';
  // Golden Stage (non-poster): x in [52, 1516] (width 1464, center 784), y in [94, 892] (height 798, center 493)
  // Poster Stage: x in [48, 1872] (center 930), y in [92, 892] (center 492) — top-right corner of poster stays airy for PiP!
  const sx = shot.sx ?? (isPoster ? 928 : 806);
  const sy = shot.sy ?? (isPoster ? 496 : 496);
  let z = shot.z;
  if (!z) {
    const maxW = isPoster ? 1740 : 1410;
    const maxH = isPoster ? 785 : 760;
    z = Math.min(maxW / bw, maxH / bh);
    if (!isPoster) z = clamp(z, 0.96, 1.24);
  }
  const kx = cx + (W / 2 - sx) / z;
  const ky = cy + (H / 2 - sy) / z;
  return { x: kx, y: ky, z, cx, cy, sx, sy };
}

function createPage(shots, opts = {}) {
  const EL = [];
  let BSEED = opts.seed || 1000;
  let currentZone = shots[0]?.zone || 'DEFAULT';
  const resolvedShots = shots.map(s => ({ ...s, cam: computeShotCam(s) }));

  function setZone(z) { currentZone = z; }

  // Strict Zone Isolation Alpha:
  // - Inside any non-POSTER locked hold [tStart, tEnd]: ONLY active zone has alpha=1, ALL other zones have alpha=0!
  // - During transition pan [prev.hold[1], next.hold[0]]:
  //     * If next is POSTER: ALL completed zones smoothly bloom 0 -> 1 over the pull-back!
  //     * Otherwise: prev zone fades 1 -> 0 over the pan, next zone is 1, unrelated zones stay 0!
  // - Inside POSTER hold: ALL zones (including POSTER frame/masthead & bridges) have alpha=1!
  function zoneAlpha(zoneId, t) {
    // Check if inside a locked hold
    for (let i = 0; i < resolvedShots.length; i++) {
      const sh = resolvedShots[i];
      if (t >= sh.hold[0] && t <= sh.hold[1]) {
        if (sh.zone === 'POSTER') return 1;
        return zoneId === sh.zone ? 1 : 0;
      }
      // Check if inside transition gap (sh.hold[1], next.hold[0])
      if (i < resolvedShots.length - 1) {
        const nx = resolvedShots[i + 1];
        if (t > sh.hold[1] && t < nx.hold[0]) {
          const u = clamp((t - sh.hold[1]) / Math.max(0.001, nx.hold[0] - sh.hold[1]));
          if (nx.zone === 'POSTER') {
            if (zoneId === sh.zone) return 1;
            return eio(u); // all prior zones + poster masthead bloom cleanly into the whole-page poster!
          }
          if (zoneId === nx.zone) return eio(clamp(u * 1.4));
          if (zoneId === sh.zone) return 1 - eio(u);
          return 0;
        }
      }
    }
    // Before first hold or after last hold
    const first = resolvedShots[0], last = resolvedShots[resolvedShots.length - 1];
    if (t < first.hold[0]) return zoneId === first.zone ? 1 : 0;
    if (last.zone === 'POSTER') return 1;
    return zoneId === last.zone ? 1 : 0;
  }

  // 100% Locked Camera during every hold; crisp whip/eio transition strictly inside gaps!
  function cam(t) {
    const first = resolvedShots[0], last = resolvedShots[resolvedShots.length - 1];
    if (t <= first.hold[1]) return { x: first.cam.x, y: first.cam.y, z: first.cam.z };
    if (t >= last.hold[0]) return { x: last.cam.x, y: last.cam.y, z: last.cam.z };
    for (let i = 0; i < resolvedShots.length; i++) {
      const sh = resolvedShots[i];
      if (t >= sh.hold[0] && t <= sh.hold[1]) {
        return { x: sh.cam.x, y: sh.cam.y, z: sh.cam.z };
      }
      if (i < resolvedShots.length - 1) {
        const nx = resolvedShots[i + 1];
        if (t > sh.hold[1] && t < nx.hold[0]) {
          const rawU = clamp((t - sh.hold[1]) / Math.max(0.001, nx.hold[0] - sh.hold[1]));
          const easeKind = nx.ease || (nx.zone === 'POSTER' ? 'eio' : 'whip');
          const u = easeKind === 'whip' ? whipEase(rawU) : eio(rawU);
          const a = sh.cam, b = nx.cam;
          const z = Math.exp(lerp(Math.log(a.z), Math.log(b.z), u));
          const wa = 1 / a.z, wb = 1 / b.z;
          const k = Math.abs(wa - wb) < 1e-6 ? u : (1 / z - wa) / (wb - wa);
          const kk = Math.abs(Math.log(a.z / b.z)) > 0.35 ? k : u;
          return { x: lerp(a.x, b.x, kk), y: lerp(a.y, b.y, kk), z };
        }
      }
    }
    return { x: last.cam.x, y: last.cam.y, z: last.cam.z };
  }

  // Introspection for automated framing audit
  function audit(t) {
    const c = cam(t);
    const toScreen = (wx, wy) => [(wx - c.x) * c.z + W / 2, (wy - c.y) * c.z + H / 2];
    let mode = 'transition', activeZone = null;
    for (const sh of resolvedShots) {
      if (t >= sh.hold[0] && t <= sh.hold[1]) {
        mode = sh.zone === 'POSTER' ? 'poster' : 'hold';
        activeZone = sh.zone;
        break;
      }
    }
    const visibleZones = [];
    for (const sh of resolvedShots) {
      if (sh.zone === 'POSTER') continue;
      const a = zoneAlpha(sh.zone, t);
      if (a <= 0.001) continue;
      const [bx, by, bw, bh] = sh.box;
      const [x0, y0] = toScreen(bx, by);
      const [x1, y1] = toScreen(bx + bw, by + bh);
      visibleZones.push({ zone: sh.zone, alpha: +a.toFixed(3), screenBox: [+x0.toFixed(1), +y0.toFixed(1), +x1.toFixed(1), +y1.toFixed(1)] });
    }
    return { t: +t.toFixed(3), mode, activeZone, cam: { x: +c.x.toFixed(2), y: +c.y.toFixed(2), z: +c.z.toFixed(4) }, visibleZones };
  }

  function addEl(t0, d, draw, zoneOverride = null) {
    EL.push({ t0, d: Math.max(d, 1 / FPS), draw, zone: zoneOverride || currentZone, seed: (BSEED += 7919) });
    return t0 + d;
  }
  function addLive(t0, draw, zoneOverride = null) {
    EL.push({ t0, d: 1, live: true, draw, zone: zoneOverride || currentZone, seed: (BSEED += 7919) });
    return t0;
  }

  const INK_ = (pts, o, t0, d = 0.28) => addEl(t0, d, p => inkDraw(pts, o, p));
  const MRK = (clips, o, t0, d = 0.22) => addEl(t0, d, p => markerDraw(clips, o, p));
  const MST = (pts, o, t0, d = 0.20) => addEl(t0, d, p => mstrokeDraw(pts, o, p));
  const FILL = (pts, col, t0, d = 0.08) => addEl(t0, d, p => {
    ctx.save();
    ctx.globalAlpha = ctx.globalAlpha * eo(p);
    ctx.fillStyle = col;
    ctx.fill(pathOf(pts));
    ctx.restore();
  });
  const TXT = (s, x, y, size, o, t0, d = 0.35) => addEl(t0, d, p => drawSketchText(s, x, y, size, o, p));

  function card(x, y, w, h, t0, o = {}) {
    const { r = 20, fill = PAPER_CARD, tint = null, border = INK, bw = 2.8, d = 0.30, shadow = true, dash = null, amp = 1.2 } = o;
    const p = rrect(x, y, w, h, r);
    if (shadow) MRK([shift(p, 7, 8), p], { col: GRY2, w: 14, ang: -0.5 }, t0 + d * 0.55, 0.16);
    if (fill) FILL(p, fill, t0, 0.14);
    if (tint) MRK([p], { col: tint, w: 26, ang: -0.42 }, t0 + d * 0.35, 0.24);
    INK_(p, { closed: true, w: bw, col: border, amp, dash }, t0, d);
    return t0 + d;
  }

  function pill(cx, cy, w, h, label, size, t0, o = {}) {
    const { fill = PAPER_CARD, tint = YELS, col = INK, border = INK, font = F_HAND, d = 0.25 } = o;
    const p = rrect(cx - w / 2, cy - h / 2, w, h, h / 2);
    if (fill) FILL(p, fill, t0, 0.1);
    if (tint) MRK([p], { col: tint, w: Math.max(14, h * 0.55), ang: -0.25 }, t0 + 0.08, 0.18);
    INK_(p, { closed: true, w: 2.3, col: border, amp: 0.9 }, t0, d);
    if (label) TXT(label, cx, cy, size, { font, col, align: 'center', baseline: 'middle', weight: 700 }, t0 + d * 0.45, 0.25);
    return t0 + d;
  }

  function ribbon(cx, cy, w, h, label, size, t0, o = {}) {
    if (!Number.isFinite(size) || !Number.isFinite(t0)) {
      throw new Error(`ribbon invalid args (expected cx, cy, w, h, label, size, t0, o): size=${size}, t0=${t0}`);
    }
    const { fill = YEL, arc = 3, col = INK, d = 0.32, font = F_HAND } = o;
    const dy = h * 0.30, tl = h * 0.72;
    for (const sd of [-1, 1]) {
      const xe = cx + sd * w / 2;
      const tp = [
        [xe - sd * h * 0.34, cy - h / 2 + dy],
        [xe + sd * tl, cy - h / 2 + dy],
        [xe + sd * (tl - h * 0.30), cy + dy],
        [xe + sd * tl, cy + h / 2 + dy],
        [xe - sd * h * 0.34, cy + h / 2 + dy],
      ];
      FILL(tp, PAPER_CARD, t0 + d * 0.45, 0.08);
      MRK([tp], { col: GRY2, w: 12, ang: 0.8 }, t0 + d * 0.6, d * 0.3);
      INK_(tp, { closed: true, w: 2.4, amp: 0.8 }, t0 + d * 0.45, d * 0.32);
      const fold = [[xe, cy + h / 2 - 2], [xe, cy + h / 2 + dy], [xe - sd * h * 0.34, cy + h / 2 + dy]];
      MRK([fold], { col: GRYD, w: 7 }, t0 + d * 0.72, d * 0.2);
    }
    const body = [], N = 36;
    for (let i = 0; i <= N; i++) { const u = i / N; body.push([cx - w / 2 + w * u, cy - h / 2 - arc * Math.sin(Math.PI * u)]); }
    for (let i = N; i >= 0; i--) { const u = i / N; body.push([cx - w / 2 + w * u, cy + h / 2 - arc * Math.sin(Math.PI * u)]); }
    FILL(body, PAPER_CARD, t0, 0.1);
    if (fill) MRK([body], { col: fill, w: 22 }, t0 + d * 0.45, d * 0.42);
    INK_(body, { closed: true, w: 3.0, amp: 1.0 }, t0, d * 0.55);
    if (label) TXT(label, cx, cy - arc * 0.5, size, { font, col, align: 'center', baseline: 'middle', weight: 700 }, t0 + d * 0.55, 0.35);
    return t0 + d + 0.2;
  }

  function arrowHead(x, y, ang, s, o, t0, d = 0.08) {
    const pts = [
      [x + Math.cos(ang + 2.58) * s, y + Math.sin(ang + 2.58) * s],
      [x, y],
      [x + Math.cos(ang - 2.58) * s, y + Math.sin(ang - 2.58) * s],
    ];
    return INK_(pts, { w: 2.8, amp: 0.45, passes: 1, ...o }, t0, d);
  }

  function inkArrow(pts, o = {}, t0, d = 0.28) {
    const P = resample(pts, 4);
    const e = INK_(P, o, t0, d);
    const a = P[P.length - 1], b = P[Math.max(0, P.length - 5)];
    arrowHead(a[0], a[1], Math.atan2(a[1] - b[1], a[0] - b[0]), o.head || 13, { w: o.w || 2.8, col: o.col || INK }, e - 0.04, 0.08);
    return e + 0.04;
  }

  function fatArrow(x1, y, x2, t0, o = {}) {
    const h = o.h || 24, hh = o.hh || 32, hl = o.hl || 32, d = o.d || 0.26, col = o.fill || YEL;
    const dir = x2 >= x1 ? 1 : -1;
    const p = [
      [x1, y - h / 2],
      [x2 - dir * hl, y - h / 2],
      [x2 - dir * hl, y - hh],
      [x2, y],
      [x2 - dir * hl, y + hh],
      [x2 - dir * hl, y + h / 2],
      [x1, y + h / 2],
    ];
    MRK([shift(p, 4, 5), p], { col: GRY2, w: 10 }, t0 + d * 0.7, 0.1);
    FILL(p, PAPER_CARD, t0, 0.08);
    MRK([p], { col, w: 16 }, t0 + d * 0.45, d * 0.45);
    INK_(p, { closed: true, w: 2.6, amp: 0.85 }, t0, d * 0.65);
    return t0 + d;
  }

  function sparks(cx, cy, r1, r2, angs, t0, o = {}) {
    const col = o.col || YELD, w = o.w || 5, d = o.d || 0.16;
    angs.forEach((a, i) => {
      MST(line(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, cx + Math.cos(a) * r2, cy + Math.sin(a) * r2),
        { w, col }, t0 + i * 0.02, d);
    });
    return t0 + d;
  }

  function GEAR(cx, cy, r, teeth, t0, o = {}) {
    const { col = INK, fill = BLU, speed = 0.42, dir = 1 } = o;
    addLive(t0, (t, age) => {
      const p = eo(clamp(age / 0.45));
      if (p <= 0.01) return;
      const rot = age * speed * dir;
      const pts = [];
      const rIn = r * 0.78, rOut = r;
      for (let i = 0; i < teeth; i++) {
        const a0 = rot + (i / teeth) * TAU;
        const step = TAU / teeth;
        pts.push([cx + Math.cos(a0) * rIn, cy + Math.sin(a0) * rIn]);
        pts.push([cx + Math.cos(a0 + step * 0.18) * rOut, cy + Math.sin(a0 + step * 0.18) * rOut]);
        pts.push([cx + Math.cos(a0 + step * 0.46) * rOut, cy + Math.sin(a0 + step * 0.46) * rOut]);
        pts.push([cx + Math.cos(a0 + step * 0.64) * rIn, cy + Math.sin(a0 + step * 0.64) * rIn]);
      }
      ctx.save();
      ctx.globalAlpha = ctx.globalAlpha * p;
      ctx.fillStyle = PAPER_CARD;
      ctx.fill(pathOf(pts));
      if (fill) {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = fill;
        ctx.fill(pathOf(pts));
        ctx.restore();
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.stroke(pathOf(pts));
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.30, 0, TAU);
      ctx.fillStyle = PAPER_CARD;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.11, 0, TAU);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.restore();
    });
  }

  function FLOW(pts, t0, o = {}) {
    const { col = BLUD, halo = BLU, r = 6.5, speed = 0.36, count = 2, tEnd = 1e9, label = null } = o;
    const P = resample(pts, 4);
    addLive(t0, (t, age) => {
      if (t > tEnd) return;
      const fadeIn = eo(clamp(age / 0.35));
      const fadeOut = tEnd < 1e8 ? clamp((tEnd - t) / 0.35) : 1;
      const alpha = fadeIn * fadeOut;
      if (alpha <= 0.01) return;
      const baseA = ctx.globalAlpha;
      for (let i = 0; i < count; i++) {
        const u = (age * speed + i / count) % 1;
        const [px, py] = ptOnPath(P, u);
        const ang = tangentOnPath(P, u);
        const edgeFade = Math.min(clamp(u / 0.12), clamp((1 - u) / 0.12));
        ctx.save();
        ctx.globalAlpha = baseA * alpha * edgeFade;
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(px, py, r * 2.1, 0, TAU);
        ctx.fill();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(-r * 1.35, -r * 0.72, r * 2.7, r * 1.44, r * 0.72);
        ctx.fill();
        ctx.fillStyle = '#FFFDF8';
        ctx.beginPath();
        ctx.arc(r * 0.45, 0, r * 0.28, 0, TAU);
        ctx.fill();
        ctx.restore();
        if (label && i === 0) {
          ctx.save();
          ctx.globalAlpha = baseA * alpha * edgeFade * 0.9;
          ctx.font = `600 15px ${F_MONO}`;
          ctx.fillStyle = col;
          ctx.textAlign = 'center';
          ctx.fillText(label, px, py - r * 1.8);
          ctx.restore();
        }
      }
    });
  }

  function KEYCAP(cx, cy, w, h, label, t0, pressAt) {
    addLive(t0, (t, age) => {
      const p = eo(clamp(age / 0.35));
      if (p <= 0.01) return;
      let dep = 0;
      if (t >= pressAt) {
        const dt = t - pressAt;
        if (dt < 0.14) dep = eo(dt / 0.14);
        else if (dt < 0.42) dep = 1 - eo((dt - 0.14) / 0.28);
      }
      const depth = lerp(14, 3, dep);
      const yOff = dep * 10;
      ctx.save();
      ctx.globalAlpha = ctx.globalAlpha * p;
      const basePts = rrect(cx - w / 2 + 4, cy - h / 2 + 16, w, h, 14);
      ctx.fillStyle = GRY2;
      ctx.fill(pathOf(basePts));
      const skirt = rrect(cx - w / 2, cy - h / 2 + depth, w, h, 14);
      ctx.fillStyle = '#D9D2C0';
      ctx.fill(pathOf(skirt));
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.stroke(pathOf(skirt));
      const top = rrect(cx - w / 2, cy - h / 2 + yOff, w, h, 14);
      ctx.fillStyle = dep > 0.25 ? '#FCE6A4' : PAPER_CARD;
      ctx.fill(pathOf(top));
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.stroke(pathOf(top));
      ctx.font = `700 26px ${F_MONO}`;
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy + yOff + 1);
      if (t >= pressAt && t < pressAt + 0.65) {
        const sp = clamp((t - pressAt) / 0.45);
        const sa = 1 - sp;
        ctx.strokeStyle = YELD;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.globalAlpha = ctx.globalAlpha * sa * 0.95;
        const angs = [-2.5, -1.9, -1.25, -0.6, 0.3, 2.8];
        for (const a of angs) {
          const r1 = Math.max(w, h) * 0.56 + sp * 10;
          const r2 = r1 + 16 * (1 - sp * 0.5);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
          ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
          ctx.stroke();
        }
      }
      ctx.restore();
    });
  }

  function COUNTER(x, y, prefix, fromVal, toVal, suffix, size, t0, d = 1.1, o = {}) {
    if (!Number.isFinite(t0) || !Number.isFinite(d)) {
      throw new Error(`COUNTER invalid timing (expected prefix, fromVal, toVal, suffix, size, t0, d): t0=${t0}, d=${d}`);
    }
    const { col = INK, align = 'left', hi = null, font = F_MONO } = o;
    addLive(t0, (t, age) => {
      const p = eo(clamp(age / d));
      const val = Math.round(lerp(fromVal, toVal, p));
      const str = `${prefix}${val.toLocaleString('en-US')}${suffix}`;
      drawSketchText(str, x, y, size, { font, weight: 700, col, align, hi, hiH: 0.46 }, clamp(age / 0.25));
    });
  }

  function CHECKMARK(cx, cy, size, t0, d = 0.28, col = GRND) {
    let dur = d, strokeCol = col, strokeW = 4.5;
    if (d && typeof d === 'object') {
      dur = d.d ?? 0.28;
      strokeCol = d.col ?? GRND;
      strokeW = d.w ?? 4.5;
    }
    if (!Number.isFinite(t0) || !Number.isFinite(dur)) throw new Error(`CHECKMARK invalid timing: t0=${t0}, d=${dur}`);
    const pts = [
      [cx - size * 0.48, cy + size * 0.02],
      [cx - size * 0.12, cy + size * 0.42],
      [cx + size * 0.56, cy - size * 0.42],
    ];
    INK_(pts, { w: strokeW, col: strokeCol, amp: 0.65, passes: 2 }, t0, dur);
    return t0 + dur;
  }

  function STRIKEX(cx, cy, r, t0, d = 0.30) {
    let dur = d, strokeCol = REDM, strokeW = 10;
    if (d && typeof d === 'object') {
      dur = d.d ?? 0.30;
      strokeCol = d.col ?? REDM;
      strokeW = d.w ?? 10;
    }
    if (!Number.isFinite(t0) || !Number.isFinite(dur)) throw new Error(`STRIKEX invalid timing: t0=${t0}, d=${dur}`);
    MST([[cx - r, cy - r * 0.72], [cx + r, cy + r * 0.72]], { col: strokeCol, w: strokeW, amp: 1.4 }, t0, dur * 0.55);
    MST([[cx + r, cy - r * 0.72], [cx - r, cy + r * 0.72]], { col: strokeCol, w: strokeW, amp: 1.4 }, t0 + dur * 0.42, dur * 0.55);
    return t0 + dur;
  }

  function WATERLINE(x1, x2, y, t0, o = {}) {
    const { col = BLUD, amp = 7, freq = 0.018 } = o;
    addLive(t0, (t, age) => {
      const p = eo(clamp(age / 0.55));
      if (p <= 0.01) return;
      const xEnd = lerp(x1, x2, p);
      ctx.save();
      const baseA = ctx.globalAlpha;
      ctx.beginPath();
      ctx.moveTo(x1, y + Math.sin(x1 * freq + age * 2.2) * amp);
      for (let x = x1; x <= xEnd; x += 12) {
        ctx.lineTo(x, y + Math.sin(x * freq + age * 2.2) * amp);
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.beginPath();
      for (let x = x1; x <= xEnd; x += 14) {
        const wy = y + 9 + Math.sin(x * freq * 1.15 - age * 1.8 + 1.2) * (amp * 0.55);
        if (x === x1) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
      }
      ctx.strokeStyle = BLUM;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = baseA * 0.55;
      ctx.stroke();
      ctx.restore();
    });
  }

  function REACT_ATOM(cx, cy, r, t0, strikeAt) {
    addLive(t0, (t, age) => {
      const p = eo(clamp(age / 0.4));
      if (p <= 0.01) return;
      const dimmed = t >= strikeAt ? lerp(1, 0.38, eo(clamp((t - strikeAt) / 0.35))) : 1;
      const spin = age * (t >= strikeAt ? 0.12 : 0.65);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalAlpha = ctx.globalAlpha * p * dimmed;
      ctx.strokeStyle = '#3A88B8';
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate(spin + (i * Math.PI) / 3);
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.38, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#3A88B8';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.16, 0, TAU);
      ctx.fill();
      ctx.restore();
    });
  }

  function BROWSER(x, y, w, h, queryText, t0, typeAt, typeDur = 1.6) {
    card(x, y, w, h, t0, { r: 14, fill: PAPER_CARD, bw: 2.6, d: 0.30 });
    INK_(line(x + 4, y + 32, x + w - 4, y + 32), { w: 2.0, amp: 0.7 }, t0 + 0.18, 0.16);
    [0, 1, 2].forEach(i => {
      INK_(ell(x + 22 + i * 16, y + 16, 4.2, 4.2, 0, TAU, 14), { closed: true, w: 1.8, amp: 0.2, passes: 1 }, t0 + 0.22 + i * 0.04, 0.06);
    });
    const sx = x + 22, sy = y + 50, sw = w - 44, sh = 42;
    INK_(rrect(sx, sy, sw, sh, 20), { closed: true, w: 2.2, col: BLUD, amp: 0.7 }, t0 + 0.28, 0.22);
    INK_(ell(sx + 22, sy + 20, 7.5, 7.5, 0, TAU, 18), { closed: true, w: 2.1, col: BLUD, amp: 0.3, passes: 1 }, t0 + 0.42, 0.1);
    INK_(line(sx + 27, sy + 26, sx + 34, sy + 33), { w: 2.3, col: BLUD, amp: 0.2, passes: 1 }, t0 + 0.46, 0.08);
    addLive(typeAt, (t, age) => {
      const nChars = Math.floor(clamp(age / typeDur) * queryText.length);
      const shown = queryText.slice(0, nChars);
      ctx.save();
      ctx.font = `600 20px ${F_HAND}`;
      ctx.fillStyle = INK;
      ctx.textBaseline = 'middle';
      ctx.fillText(shown, sx + 44, sy + 22);
      const tw = ctx.measureText(shown).width;
      if (age < typeDur + 1.2 && Math.floor(age * 3.2) % 2 === 0) {
        ctx.fillStyle = BLUD;
        ctx.fillRect(sx + 46 + tw, sy + 10, 2.5, 22);
      }
      ctx.restore();
    });
  }

  function iconTerminal(cx, cy, s, t0) {
    const p = rrect(cx - s, cy - s * 0.76, s * 2, s * 1.52, 8);
    FILL(p, '#222A36', t0, 0.14);
    INK_(p, { closed: true, w: 2.3, col: INK, amp: 0.7 }, t0, 0.22);
    INK_([[cx - s * 0.55, cy - s * 0.25], [cx - s * 0.20, cy + s * 0.02], [cx - s * 0.55, cy + s * 0.28]],
      { w: 2.8, col: YEL_SOLID, amp: 0.3, passes: 1 }, t0 + 0.14, 0.12);
    INK_(line(cx - s * 0.06, cy + s * 0.28, cx + s * 0.45, cy + s * 0.28),
      { w: 2.8, col: '#F8F4E8', amp: 0.3, passes: 1 }, t0 + 0.22, 0.10);
  }

  function iconChat(cx, cy, s, t0) {
    const p = rrect(cx - s, cy - s * 0.72, s * 2, s * 1.25, 10);
    FILL(p, PAPER_CARD, t0, 0.1);
    MRK([p], { col: YELS, w: 16 }, t0 + 0.1, 0.15);
    INK_(p, { closed: true, w: 2.3, col: INK, amp: 0.7 }, t0, 0.22);
    INK_(line(cx - s * 0.58, cy - s * 0.22, cx + s * 0.55, cy - s * 0.22), { w: 2.1, col: INK2, amp: 0.4, passes: 1 }, t0 + 0.18, 0.1);
    INK_(line(cx - s * 0.58, cy + s * 0.12, cx + s * 0.25, cy + s * 0.12), { w: 2.1, col: INK2, amp: 0.4, passes: 1 }, t0 + 0.24, 0.1);
  }

  function iconGlobe(cx, cy, r, t0, col = BLUD) {
    INK_(ell(cx, cy, r, r, 0, TAU, 32), { closed: true, w: 2.4, col, amp: 0.65 }, t0, 0.22);
    INK_(ell(cx, cy, r * 0.48, r, 0, TAU, 24), { closed: true, w: 1.7, col, amp: 0.5, passes: 1 }, t0 + 0.12, 0.16);
    INK_(line(cx - r * 0.95, cy, cx + r * 0.95, cy), { w: 1.7, col, amp: 0.4, passes: 1 }, t0 + 0.18, 0.12);
    INK_(quad([cx - r * 0.82, cy - r * 0.44], [cx, cy - r * 0.28], [cx + r * 0.82, cy - r * 0.44], 16), { w: 1.5, col, amp: 0.3, passes: 1 }, t0 + 0.22, 0.1);
    INK_(quad([cx - r * 0.82, cy + r * 0.44], [cx, cy + r * 0.28], [cx + r * 0.82, cy + r * 0.44], 16), { w: 1.5, col, amp: 0.3, passes: 1 }, t0 + 0.24, 0.1);
  }

  function iconCalc(cx, cy, s, t0) {
    const p = rrect(cx - s * 0.78, cy - s, s * 1.56, s * 2, 7);
    FILL(p, PAPER_CARD, t0, 0.1);
    INK_(p, { closed: true, w: 2.2, col: INK, amp: 0.6 }, t0, 0.2);
    const scr = rrect(cx - s * 0.52, cy - s * 0.72, s * 1.04, s * 0.44, 3);
    MRK([scr], { col: GRY2, w: 10 }, t0 + 0.14, 0.1);
    INK_(scr, { closed: true, w: 1.6, col: INK, amp: 0.3, passes: 1 }, t0 + 0.12, 0.12);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const bx = cx - s * 0.42 + c * s * 0.42, by = cy + s * 0.08 + r * s * 0.44;
        INK_(ell(bx, by, 3.6, 3.6, 0, TAU, 10), { closed: true, w: 2.0, col: INK2, amp: 0.2, passes: 1 }, t0 + 0.20 + (r * 3 + c) * 0.02, 0.05);
      }
    }
  }

  function iconBulb(cx, cy, r, t0) {
    MRK([ell(cx, cy - r * 0.1, r * 0.95, r * 0.95, 0, TAU, 24)], { col: YEL, w: 18 }, t0 + 0.1, 0.2);
    INK_(ell(cx, cy - r * 0.15, r * 0.78, r * 0.82, -Math.PI * 1.25, Math.PI * 0.25, 26), { w: 2.4, col: INK, amp: 0.6 }, t0, 0.22);
    INK_(line(cx - r * 0.38, cy + r * 0.66, cx + r * 0.38, cy + r * 0.66), { w: 2.4, col: INK, amp: 0.3, passes: 1 }, t0 + 0.18, 0.08);
    INK_(line(cx - r * 0.28, cy + r * 0.88, cx + r * 0.28, cy + r * 0.88), { w: 2.4, col: INK, amp: 0.3, passes: 1 }, t0 + 0.22, 0.08);
    sparks(cx, cy - r * 0.15, r * 1.05, r * 1.42, [-2.4, -1.57, -0.74, 0, Math.PI], t0 + 0.22, { w: 3.6 });
  }

  function iconCalendar(cx, cy, w, h, monthStr, dayStr, t0, o = {}) {
    const { headCol = BLUD, tint = null, badgeCol = INK } = o;
    const x = cx - w / 2, y = cy - h / 2;
    card(x, y, w, h, t0, { r: 12, fill: PAPER_CARD, tint, bw: 2.5, d: 0.26 });
    const hdr = rrect(x + 2, y + 2, w - 4, 34, 10);
    FILL(hdr, headCol, t0 + 0.12, 0.12);
    TXT(monthStr, cx, y + 19, 18, { font: F_HAND, col: '#FFFDF8', align: 'center', baseline: 'middle', weight: 700 }, t0 + 0.18, 0.18);
    TXT(dayStr, cx, cy + 18, 42, { font: F_MONO, col: badgeCol, align: 'center', baseline: 'middle', weight: 700 }, t0 + 0.24, 0.22);
  }

  return {
    EL, shots: resolvedShots, cam, zoneAlpha, setZone, audit,
    addEl, addLive, INK_, MRK, MST, FILL, TXT,
    card, pill, ribbon, arrowHead, inkArrow, fatArrow, sparks,
    GEAR, FLOW, KEYCAP, COUNTER, CHECKMARK, STRIKEX, WATERLINE, REACT_ATOM, BROWSER,
    iconTerminal, iconChat, iconGlobe, iconCalc, iconBulb, iconCalendar,
  };
}

// ---------- Paper Grain + Dot Grid ----------
let GRAIN = null;
function makeGrain() {
  GRAIN = document.createElement('canvas');
  GRAIN.width = 640; GRAIN.height = 640;
  const g = GRAIN.getContext('2d');
  SEED = 42;
  for (let i = 0; i < 6500; i++) {
    g.fillStyle = `rgba(98, 86, 66, ${rr(0.012, 0.038)})`;
    g.fillRect(rr(0, 640), rr(0, 640), rr(0.8, 2.2), rr(0.8, 2.2));
  }
}
function drawPaper(c) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  ctx.setTransform(c.z, 0, 0, c.z, W / 2 - c.x * c.z, H / 2 - c.y * c.z);
  const x0 = c.x - W / 2 / c.z, x1 = c.x + W / 2 / c.z;
  const y0 = c.y - H / 2 / c.z, y1 = c.y + H / 2 / c.z;
  if (GRAIN) {
    const ts = 640;
    for (let gy = Math.floor(y0 / ts) * ts; gy < y1; gy += ts) {
      for (let gx = Math.floor(x0 / ts) * ts; gx < x1; gx += ts) {
        ctx.drawImage(GRAIN, gx, gy, ts, ts);
      }
    }
  }
  ctx.fillStyle = DOT;
  const st = 32;
  const rDot = clamp(1.35 / Math.sqrt(c.z), 1.0, 2.1);
  for (let y = Math.floor(y0 / st) * st; y < y1 + st; y += st) {
    for (let x = Math.floor(x0 / st) * st; x < x1 + st; x += st) {
      ctx.beginPath();
      ctx.arc(x, y, rDot, 0, TAU);
      ctx.fill();
    }
  }
}

// ---------- Screen-Space HUD: Top-Left Chapter Pill + Exact ep20-landscape-ink Subtitles ----------
const CHAPTERS = [
  { s: 0.0,    e: 35.4,   num: '01 / 机制引入', title: '按下回车后，Agent 背后发生了什么？' },
  { s: 35.4,   e: 73.1,   num: '02 / 核心概念', title: 'ReAct 循环 = Reasoning + Acting（想·做·看）' },
  { s: 73.1,   e: 140.8,  num: '02 / 案例拆解', title: '用 20 万欧元换算看懂 ReAct 决策闭环' },
  { s: 246.7,  e: 268.3,  num: '04 / 边界分工', title: '模型决定调用什么 · Harness 真正执行工具' },
  { s: 319.1,  e: 328.7,  num: '05 / 自我纠错', title: '12月1日过期 → Step 3 重查 12月2日实时汇率' },
  { s: 343.7,  e: 375.1,  num: '06 / 底层全景', title: '1 个 Turn ≠ 1 次调用 · 前台与后台的两层世界' },
  { s: 375.1,  e: 422.6,  num: '06 / 核心总结', title: '真实工程 ReAct 闭环 · 带走 3 步实战自测' },
];

function drawChapterPill(t) {
  const ch = CHAPTERS.find(c => t >= c.s && t < c.e);
  if (!ch) return;
  const fadeIn = eo(clamp((t - ch.s) / 0.35));
  const fadeOut = clamp((ch.e - t) / 0.25);
  const a = fadeIn * fadeOut;
  if (a <= 0.01) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = a;
  const x = 42, y = 24, h = 50;
  ctx.font = `700 20px ${F_CLEAN}`;
  const numW = ctx.measureText(ch.num).width + 26;
  ctx.font = `700 21px ${F_CLEAN}`;
  const titleW = ctx.measureText(ch.title).width;
  const totalW = numW + titleW + 38;
  ctx.fillStyle = 'rgba(27, 33, 42, 0.08)';
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 4, totalW, h, 12);
  ctx.fill();
  ctx.fillStyle = '#FFFDF8';
  ctx.beginPath();
  ctx.roundRect(x, y, totalW, h, 12);
  ctx.fill();
  ctx.strokeStyle = '#1C2430';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#2A5CAA';
  ctx.beginPath();
  ctx.roundRect(x + 8, y + 8, numW, h - 16, 8);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 18px ${F_CLEAN}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch.num, x + 8 + numW / 2, y + h / 2 + 1);
  ctx.fillStyle = '#1A2433';
  ctx.font = `700 21px ${F_CLEAN}`;
  ctx.textAlign = 'left';
  ctx.fillText(ch.title, x + 8 + numW + 14, y + h / 2 + 1);
  ctx.restore();
}

function tokenizeSub(text) {
  const tokens = [];
  const re = /([A-Za-z0-9_.\-/:+]+)|([^A-Za-z0-9_.\-/:+]+)/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    tokens.push({ str: m[0], mono: !!m[1] });
  }
  return tokens;
}
function drawSubtitles(t) {
  const subs = window.SUBS;
  if (!subs) return;
  const cue = subs.find(c => t >= c.s && t < c.e);
  if (!cue || !cue.t) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const baseSize = Math.round(W * 0.021 * 10) / 10;
  const monoSize = Math.round(baseSize * 0.94 * 10) / 10;
  const strokeW = W * 0.0036 * 2;
  const y = Math.round(H * 0.925);
  const tokens = tokenizeSub(cue.t);
  let totalW = 0;
  const measured = tokens.map(tok => {
    const f = tok.mono ? `700 ${monoSize}px ${F_MONO}` : `700 ${baseSize}px ${F_CLEAN}`;
    ctx.font = f;
    const w = ctx.measureText(tok.str).width;
    totalW += w;
    return { ...tok, f, w };
  });
  let curX = (W - totalW) / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const m of measured) {
    ctx.font = m.f;
    ctx.save();
    ctx.shadowColor = 'rgba(255, 253, 248, 0.94)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 2;
    ctx.strokeStyle = 'rgba(255, 253, 248, 0.96)';
    ctx.lineWidth = strokeW;
    ctx.strokeText(m.str, curX, y);
    ctx.restore();
    curX += m.w;
  }
  curX = (W - totalW) / 2;
  for (const m of measured) {
    ctx.font = m.f;
    ctx.fillStyle = '#1A2433';
    ctx.fillText(m.str, curX, y);
    curX += m.w;
  }
  ctx.restore();
}

function drawVignette() {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const g = ctx.createRadialGradient(W * 0.5, H * 0.48, H * 0.42, W * 0.5, H * 0.5, W * 0.68);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(108, 92, 64, 0.055)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function drawQaOverlay() {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.strokeStyle = 'rgba(220, 40, 40, 0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.strokeRect(1552, 22, 336, 186);
  ctx.fillStyle = 'rgba(220, 40, 40, 0.12)';
  ctx.fillRect(1552, 22, 336, 186);
  ctx.font = `700 18px ${F_MONO}`;
  ctx.fillStyle = 'rgba(200, 30, 30, 0.9)';
  ctx.textAlign = 'center';
  ctx.fillText('LIVE PIP (1552,22 336x186)', 1552 + 168, 22 + 96);
  ctx.strokeStyle = 'rgba(40, 110, 220, 0.45)';
  ctx.beginPath(); ctx.moveTo(0, 895); ctx.lineTo(W, 895); ctx.stroke();
  ctx.restore();
}

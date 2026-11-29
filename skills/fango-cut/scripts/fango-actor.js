// fango-actor-v2.js — High-likeness, style-agnostic Fango IP + Ergou + Pixel Fango
// Grounded directly in fango-approved.png, expressions-mouthless.png, and ergou-face.jpg:
// - 100% MOUTHLESS continuous smooth lower face (NEVER any mouth/lips/O-mouth)
// - Oversized translucent crystal-ivory square glasses (~88% face width, gold bridge, lens glint)
// - Bold solid vertical oval black eyes sitting slightly inward inside oversized lenses
// - All 6 approved mouthless expressions: determined | skeptical | surprised | happy | deadpan | angry
// - Lush flowing curved hair locks (left side + sweeping right starburst + center diagonal forelock)
// - Style-agnostic: 'soft-3d' | 'cel' | 'flat' | 'crayon' | 'paper' | 'bw' | 'silhouette' | 'crt'

export function drawFangoHead(ctx, x, y, s = 1, opts = {}) {
  const {
    expr = 'determined',
    style = 'soft-3d',
    facing = 0,
    t = 0,
    blink = false,
    tilt = 0,
    silColor = '#1E120C',
    crtColor = '#4AF67E',
  } = opts;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const isSil = style === 'silhouette';
  const isBW = style === 'bw';
  const isCRT = style === 'crt';
  const isOutline = style === 'cel' || style === 'bw' || style === 'crayon';

  const ink = isSil ? silColor : isCRT ? crtColor : '#201D24';
  const hairBase = isSil ? silColor : isCRT ? '#091B10' : isBW ? '#1C1B1A' : '#262834';
  const hairHigh = isSil ? silColor : isCRT ? crtColor : isBW ? '#3F3D39' : '#3C4154';
  const skinBase = isSil ? silColor : isCRT ? '#0C2415' : isBW ? '#F4EFE4' : '#FAD7B4';
  const skinShade = isSil ? silColor : isCRT ? '#091B10' : isBW ? '#DCD5C6' : '#E7AE84';
  const rimCol = isSil ? 'rgba(255,216,120,0.92)' : isCRT ? crtColor : isBW ? '#FFFFFF' : '#FCF5E5';
  const bridgeCol = isSil ? 'rgba(255,216,120,0.95)' : isCRT ? crtColor : isBW ? '#8A8478' : '#D9AF52';

  const shiftX = facing * 7;

  // === 1. BACK & SIDE VOLUMINOUS SWEPT HAIR ===
  ctx.save();
  ctx.fillStyle = hairBase;
  ctx.beginPath();
  // Bottom left cheek/neck lock
  ctx.moveTo(-48, 12);
  ctx.quadraticCurveTo(-59, 0, -56, -15);
  // Prominent left-pointing flared lock (signature width from fango-approved.png)
  ctx.quadraticCurveTo(-76, -24, -71, -40);
  ctx.quadraticCurveTo(-60, -40, -51, -36);
  // Upper-left sculpted spike
  ctx.quadraticCurveTo(-62, -56, -48, -68);
  ctx.quadraticCurveTo(-36, -64, -30, -56);
  // Top-left sweeping lock
  ctx.quadraticCurveTo(-36, -80, -14, -90);
  ctx.quadraticCurveTo(-8, -77, -6, -68);
  // Hero central-right tall sweeping crest
  ctx.quadraticCurveTo(4, -96, 36, -104);
  ctx.quadraticCurveTo(32, -84, 24, -72);
  // Secondary high right plume
  ctx.quadraticCurveTo(48, -86, 68, -76);
  ctx.quadraticCurveTo(56, -62, 46, -54);
  // Wide right-side swept lock
  ctx.quadraticCurveTo(72, -56, 74, -38);
  ctx.quadraticCurveTo(62, -34, 54, -30);
  // Lower right lock framing ear
  ctx.quadraticCurveTo(68, -18, 56, -2);
  ctx.quadraticCurveTo(50, 8, 45, 13);
  ctx.closePath();
  ctx.fill();
  if (isOutline || isCRT) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = isCRT ? 2.4 : 3.0;
    ctx.stroke();
  }

  // Soft painterly highlights on hair locks
  if (!isSil && style !== 'flat' && !isCRT) {
    ctx.strokeStyle = hairHigh;
    ctx.lineWidth = 4.8;
    ctx.beginPath();
    ctx.moveTo(-24, -56); ctx.quadraticCurveTo(-2, -80, 26, -90);
    ctx.moveTo(-48, -32); ctx.quadraticCurveTo(-40, -52, -20, -60);
    ctx.moveTo(16, -56); ctx.quadraticCurveTo(40, -68, 58, -62);
    ctx.moveTo(26, -38); ctx.quadraticCurveTo(48, -44, 62, -38);
    ctx.stroke();
  }
  ctx.restore();

  // === 2. EARS ===
  const drawEar = (ex, side) => {
    ctx.save();
    ctx.fillStyle = skinBase;
    ctx.beginPath();
    ctx.ellipse(ex, 8, 12.5, 14, side * -0.14, 0, Math.PI * 2);
    ctx.fill();
    if (isOutline || isCRT) {
      ctx.strokeStyle = ink; ctx.lineWidth = isCRT ? 2.2 : 2.8; ctx.stroke();
    }
    if (!isSil && !isCRT) {
      ctx.fillStyle = skinShade;
      ctx.beginPath();
      ctx.ellipse(ex - side * 2, 9, 5.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
  if (facing <= 0.5) drawEar(-47 + shiftX * 0.18, -1);
  if (facing >= -0.5) drawEar(47 + shiftX * 0.18, 1);

  // === 3. SMOOTH CHIBI FACE (100% MOUTHLESS!) ===
  ctx.save();
  if (!isSil && !isCRT && style === 'soft-3d') {
    const fg = ctx.createRadialGradient(-8 + shiftX, -10, 8, 0, 6, 56);
    fg.addColorStop(0, '#FFE4C7');
    fg.addColorStop(0.72, skinBase);
    fg.addColorStop(1, skinShade);
    ctx.fillStyle = fg;
  } else {
    ctx.fillStyle = skinBase;
  }
  ctx.beginPath();
  ctx.moveTo(-45, -14);
  ctx.quadraticCurveTo(-47, 25, -22, 34);
  ctx.quadraticCurveTo(0, 39, 22, 34);
  ctx.quadraticCurveTo(47, 25, 45, -14);
  ctx.quadraticCurveTo(44, -40, 0, -40);
  ctx.quadraticCurveTo(-44, -40, -45, -14);
  ctx.closePath();
  ctx.fill();
  if (isOutline || isCRT) {
    ctx.strokeStyle = ink; ctx.lineWidth = isCRT ? 2.4 : 3.0; ctx.stroke();
  }
  if (!isSil && !isBW && !isCRT) {
    ctx.fillStyle = 'rgba(238, 128, 102, 0.15)';
    ctx.beginPath(); ctx.ellipse(-29 + shiftX, 19, 9, 4.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(29 + shiftX, 19, 9, 4.8, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // === 4. FOREHEAD BANGS + SIGNATURE DIAGONAL FORELOCK ===
  ctx.save();
  ctx.fillStyle = hairBase;
  ctx.beginPath();
  ctx.moveTo(-46, -12);
  ctx.quadraticCurveTo(-44, -44, 0, -49);
  ctx.quadraticCurveTo(44, -44, 46, -12);
  ctx.quadraticCurveTo(38, -28, 22, -33);
  // Signature center-right bang dipping diagonally down-left onto forehead
  ctx.quadraticCurveTo(8, -23, -8, -14);
  ctx.quadraticCurveTo(-10, -27, -2, -35);
  ctx.quadraticCurveTo(-24, -31, -35, -20);
  ctx.closePath();
  ctx.fill();
  if (isOutline || isCRT) {
    ctx.strokeStyle = ink; ctx.lineWidth = isCRT ? 2.0 : 2.5; ctx.stroke();
  }
  ctx.restore();

  // === 5. EYES + EYEBROWS (Exact 6 mouthless expressions from expressions-mouthless.png!) ===
  // Notice in fango-approved.png: eyes sit slightly INWARD toward the nose bridge inside oversized lenses!
  const lensLx = -22.5 + shiftX;
  const lensRx = 22.5 + shiftX;
  const eyeLx = -16.5 + shiftX;
  const eyeRx = 16.5 + shiftX;
  const ey = 5;

  if (!isSil) {
    const eyeCol = isCRT ? crtColor : '#15151C';
    const drawOvalEye = (ex, eyeY, radX = 7.6, radY = 13.0, halfLid = false) => {
      if (blink) {
        ctx.strokeStyle = eyeCol; ctx.lineWidth = 4.2;
        ctx.beginPath(); ctx.moveTo(ex - 9, eyeY + 1); ctx.lineTo(ex + 9, eyeY + 1); ctx.stroke();
        return;
      }
      ctx.save();
      if (halfLid) {
        ctx.beginPath();
        ctx.rect(ex - 14, eyeY - 2.5, 28, 22);
        ctx.clip();
      }
      ctx.fillStyle = eyeCol;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, radX, radY, 0, 0, Math.PI * 2);
      ctx.fill();
      if (isBW) {
        ctx.fillStyle = '#F7F3EA';
        ctx.beginPath(); ctx.moveTo(ex, eyeY); ctx.arc(ex, eyeY, 5.5, -0.7, 0.25); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      if (halfLid) {
        ctx.strokeStyle = isCRT ? crtColor : '#15151C';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(ex - 9.5, eyeY - 2.5); ctx.lineTo(ex + 9.5, eyeY - 2.5); ctx.stroke();
      }
    };

    if (expr === 'happy') {
      ctx.strokeStyle = eyeCol; ctx.lineWidth = 5.6;
      for (const ex of [eyeLx, eyeRx]) {
        ctx.beginPath();
        ctx.arc(ex, ey + 6, 10.2, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      }
    } else if (expr === 'deadpan') {
      drawOvalEye(eyeLx, ey + 1, 8.0, 12.2, true);
      drawOvalEye(eyeRx, ey + 1, 8.0, 12.2, true);
    } else if (expr === 'surprised') {
      drawOvalEye(eyeLx, ey, 8.4, 14.2, false);
      drawOvalEye(eyeRx, ey, 8.4, 14.2, false);
    } else {
      drawOvalEye(eyeLx, ey, 7.8, 13.0, false);
      drawOvalEye(eyeRx, ey, 7.8, 13.0, false);
    }

    // Eyebrows (bold, clean, unmistakable emotion!)
    ctx.strokeStyle = isCRT ? crtColor : '#181922';
    ctx.lineWidth = 5.4;
    if (expr === 'determined') {
      ctx.beginPath();
      ctx.moveTo(eyeLx - 11, -17); ctx.lineTo(eyeLx + 10, -11.5);
      ctx.moveTo(eyeRx - 10, -11.5); ctx.lineTo(eyeRx + 11, -17);
      ctx.stroke();
    } else if (expr === 'skeptical') {
      ctx.beginPath();
      ctx.moveTo(eyeLx - 11, -14.5); ctx.lineTo(eyeLx + 10, -12.5);
      ctx.moveTo(eyeRx - 9, -16); ctx.quadraticCurveTo(eyeRx + 1, -24.5, eyeRx + 11, -17);
      ctx.stroke();
    } else if (expr === 'surprised') {
      ctx.beginPath();
      ctx.moveTo(eyeLx - 10, -19.5); ctx.quadraticCurveTo(eyeLx, -25, eyeLx + 10, -19.5);
      ctx.moveTo(eyeRx - 10, -19.5); ctx.quadraticCurveTo(eyeRx, -25, eyeRx + 10, -19.5);
      ctx.stroke();
    } else if (expr === 'happy') {
      ctx.beginPath();
      ctx.moveTo(eyeLx - 10, -16.5); ctx.quadraticCurveTo(eyeLx, -22.5, eyeLx + 10, -16.5);
      ctx.moveTo(eyeRx - 10, -16.5); ctx.quadraticCurveTo(eyeRx, -22.5, eyeRx + 10, -16.5);
      ctx.stroke();
    } else if (expr === 'deadpan') {
      ctx.lineWidth = 5.6;
      ctx.beginPath();
      ctx.moveTo(eyeLx - 10, -12.5); ctx.lineTo(eyeLx + 10, -12.5);
      ctx.moveTo(eyeRx - 10, -12.5); ctx.lineTo(eyeRx + 10, -12.5);
      ctx.stroke();
    } else if (expr === 'angry') {
      ctx.lineWidth = 6.0;
      ctx.beginPath();
      ctx.moveTo(eyeLx - 12, -18.5); ctx.lineTo(eyeLx + 10, -8.5);
      ctx.moveTo(eyeRx - 10, -8.5); ctx.lineTo(eyeRx + 12, -18.5);
      ctx.stroke();
    }
  }

  // === 6. SIGNATURE OVERSIZED TRANSLUCENT CRYSTAL SQUARE GLASSES ===
  const lw = 41, lh = 35, lr = 3.5;
  const drawLens = (cx) => {
    const gx = cx - lw / 2, gy = ey - lh / 2 - 0.5;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(gx, gy, lw, lh, lr);
    ctx.fillStyle = isSil ? 'rgba(255,220,130,0.16)'
      : isCRT ? 'rgba(74,246,126,0.12)'
      : 'rgba(255,253,247,0.20)';
    ctx.fill();
    if (!isSil && !isCRT) {
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.beginPath();
      ctx.moveTo(gx + 6, gy); ctx.lineTo(gx + 15, gy);
      ctx.lineTo(gx + 2, gy + lh); ctx.lineTo(gx - 5, gy + lh);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Subtle soft bevel shadow under translucent rim so it pops cleanly on skin
    if (!isSil && !isCRT) {
      ctx.strokeStyle = 'rgba(116, 78, 46, 0.30)';
      ctx.lineWidth = 5.4;
      ctx.beginPath(); ctx.roundRect(gx, gy + 1.4, lw, lh, lr); ctx.stroke();
    }
    // Crisp translucent crystal-ivory frame
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.roundRect(gx, gy, lw, lh, lr); ctx.stroke();
  };

  drawLens(lensLx);
  drawLens(lensRx);

  // Delicate gold nose bridge & temples
  ctx.strokeStyle = bridgeCol;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(lensLx + lw / 2, ey - 1); ctx.lineTo(lensRx - lw / 2, ey - 1);
  ctx.moveTo(lensLx - lw / 2, ey - 5); ctx.lineTo(-47 + shiftX * 0.18, ey - 2);
  ctx.moveTo(lensRx + lw / 2, ey - 5); ctx.lineTo(47 + shiftX * 0.18, ey - 2);
  ctx.stroke();

  ctx.restore();
}

export function drawFangoV2(ctx, x, y, s = 1, opts = {}) {
  const {
    pose = 'idle',       // idle | walk | point | coffee | think | press | push | cheer
    expr = 'determined', // determined | skeptical | surprised | happy | deadpan | angry
    style = 'soft-3d',
    facing = 0,
    t = 0,
    blink = false,
    outfit = 'orange',   // orange | dark | studio | swiss | teal
    silColor = '#1E120C',
    crtColor = '#4AF67E',
  } = opts;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const isSil = style === 'silhouette';
  const isBW = style === 'bw';
  const isCRT = style === 'crt';
  const isOutline = style === 'cel' || style === 'bw' || style === 'crayon';
  const ink = isSil ? silColor : isCRT ? crtColor : '#201D24';

  const jacket = isSil ? silColor : isCRT ? '#0C2415' : isBW ? '#54504A'
    : outfit === 'dark' ? '#252936'
    : outfit === 'studio' ? '#233A63'
    : outfit === 'swiss' ? '#D62828'
    : outfit === 'teal' ? '#1E7F74'
    : '#EA5622';
  const jacketShade = isSil ? silColor : isCRT ? '#091B10' : isBW ? '#3D3A36'
    : outfit === 'dark' ? '#191C26'
    : outfit === 'studio' ? '#182947'
    : outfit === 'swiss' ? '#A81C1C'
    : outfit === 'teal' ? '#145A52'
    : '#C84014';
  const tee = isSil ? silColor : isCRT ? '#091B10' : isBW ? '#F4EFE4' : '#FAF4E6';
  const pants = isSil ? silColor : isCRT ? '#0C2415' : isBW ? '#A8A296' : '#CDC6BA';
  const shoe = isSil ? silColor : isCRT ? '#091B10' : isBW ? '#23211E' : '#23283B';
  const skin = isSil ? silColor : isCRT ? '#0C2415' : isBW ? '#F4EFE4' : '#FAD7B4';

  const bob = pose === 'walk' ? Math.abs(Math.sin(t * 10)) * -5
    : pose === 'cheer' ? Math.abs(Math.sin(t * 7)) * -6
    : Math.sin(t * 3.2) * 1.6;

  if (!isSil && !isCRT) {
    ctx.fillStyle = 'rgba(26, 22, 18, 0.16)';
    ctx.beginPath(); ctx.ellipse(0, 94, 36, 7.5, 0, 0, Math.PI * 2); ctx.fill();
  }

  ctx.translate(0, bob);

  // === LEGS (Baggy cuffed light-gray sweatpants + navy-orange sneakers) ===
  const stride = pose === 'walk' ? Math.sin(t * 10) * 0.35 : 0;
  const drawLeg = (hx, ang) => {
    ctx.save();
    ctx.translate(hx, 44);
    ctx.rotate(ang);
    ctx.fillStyle = pants;
    ctx.beginPath();
    ctx.moveTo(-13, 0); ctx.lineTo(13, 0);
    ctx.lineTo(15, 29); ctx.quadraticCurveTo(14, 35, 10, 35);
    ctx.lineTo(-10, 35); ctx.quadraticCurveTo(-14, 35, -15, 29);
    ctx.closePath(); ctx.fill();
    if (isOutline || isCRT) { ctx.strokeStyle = ink; ctx.lineWidth = 2.6; ctx.stroke(); }

    // Chunky sneaker
    ctx.fillStyle = shoe;
    ctx.beginPath(); ctx.roundRect(-14, 31, 31, 15, [8, 10, 5, 5]); ctx.fill();
    if (isOutline || isCRT) { ctx.stroke(); }
    if (!isSil && !isCRT) {
      ctx.fillStyle = '#FAF7F0';
      ctx.fillRect(-12, 42, 27, 4);
      ctx.fillStyle = isBW ? '#E0D9CC' : '#EA5622';
      ctx.fillRect(-2, 34, 11, 3);
      ctx.fillRect(0, 38, 11, 3);
    }
    ctx.restore();
  };
  drawLeg(-15, -stride);
  drawLeg(15, stride);

  // === TORSO (Puffy bomber jacket + white inner tee) ===
  ctx.fillStyle = tee;
  ctx.beginPath(); ctx.roundRect(-16, 2, 32, 46, 10); ctx.fill();
  ctx.fillStyle = jacket;
  ctx.beginPath(); ctx.roundRect(-31, 2, 23, 46, 10); ctx.fill();
  ctx.beginPath(); ctx.roundRect(8, 2, 23, 46, 10); ctx.fill();
  if (!isSil && !isCRT) {
    ctx.fillStyle = jacketShade;
    ctx.fillRect(-31, 41, 21, 6);
    ctx.fillRect(10, 41, 21, 6);
    // Crisp dark zipper edges
    ctx.strokeStyle = '#2A2322'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-8.5, 4); ctx.lineTo(-8.5, 46);
    ctx.moveTo(8.5, 4); ctx.lineTo(8.5, 46);
    ctx.stroke();
  }
  if (isOutline || isCRT) {
    ctx.strokeStyle = ink; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.roundRect(-31, 2, 23, 46, 10); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(8, 2, 23, 46, 10); ctx.stroke();
  }

  // === ARMS ===
  const drawArm = (sx, sy, ex, ey) => {
    if (isOutline || isCRT) {
      ctx.strokeStyle = ink; ctx.lineWidth = 20;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    }
    ctx.strokeStyle = jacket; ctx.lineWidth = 15;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(ex, ey, 7.6, 0, Math.PI * 2); ctx.fill();
    if (isOutline || isCRT) {
      ctx.strokeStyle = ink; ctx.lineWidth = 2.4; ctx.stroke();
    }
  };

  if (pose === 'point') {
    drawArm(-25, 14, -31, 34);
    drawArm(25, 14, 46, -12 + Math.sin(t * 6) * 2.5);
  } else if (pose === 'cheer') {
    drawArm(-25, 14, -42, -16 + Math.sin(t * 8) * 3);
    drawArm(25, 14, 42, -16 - Math.sin(t * 8) * 3);
  } else if (pose === 'push') {
    drawArm(-24, 14, 24, 14);
    drawArm(24, 14, 48, 12);
  } else if (pose === 'coffee') {
    drawArm(-25, 14, -31, 34);
    drawArm(25, 14, 39, 22);
    if (!isSil && !isCRT) {
      ctx.save(); ctx.translate(46, 18);
      ctx.fillStyle = 'rgba(246,243,237,0.88)';
      ctx.beginPath(); ctx.moveTo(-9, -13); ctx.lineTo(9, -13); ctx.lineTo(7, 13); ctx.lineTo(-7, 13); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3C2415';
      ctx.beginPath(); ctx.moveTo(-7.5, -5); ctx.lineTo(7.5, -5); ctx.lineTo(6, 11); ctx.lineTo(-6, 11); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#D4CFC6'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.strokeStyle = '#222'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(2, -19); ctx.lineTo(0, 7); ctx.stroke();
      ctx.restore();
    }
  } else if (pose === 'press') {
    drawArm(-25, 14, -14, 34);
    drawArm(25, 14, 38, 36 + Math.sin(t * 16) * 3.5);
  } else if (pose === 'think') {
    drawArm(-25, 14, -27, 34);
    drawArm(25, 14, 11, -2);
  } else if (pose === 'walk') {
    drawArm(-25, 14, -29 + stride * 24, 34);
    drawArm(25, 14, 29 - stride * 24, 34);
  } else {
    // Signature hands-in-pockets cool idle!
    if (isOutline || isCRT) {
      ctx.strokeStyle = ink; ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.moveTo(-25, 12); ctx.quadraticCurveTo(-37, 26, -23, 38);
      ctx.moveTo(25, 12); ctx.quadraticCurveTo(37, 26, 23, 38);
      ctx.stroke();
    }
    ctx.strokeStyle = jacket; ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(-25, 12); ctx.quadraticCurveTo(-37, 26, -23, 38);
    ctx.moveTo(25, 12); ctx.quadraticCurveTo(37, 26, 23, 38);
    ctx.stroke();
  }

  // === BIG EXPRESSIVE HEAD ===
  const tilt = pose === 'think' ? -0.07 : pose === 'push' ? 0.08 : Math.sin(t * 2.2) * 0.022;
  drawFangoHead(ctx, 0, -34, 1.0, { expr, style, facing, t, blink, tilt, silColor, crtColor });

  ctx.restore();
}

// === ERGOU (Chubby white & silver-tabby cat from ergou-face.jpg!) ===
// Short proper cat paws, round white body, silver-gray tabby cap with M-stripes, olive-green eyes, pink nose, ringed tail!
export function drawErgou(ctx, x, y, s = 1, opts = {}) {
  const { pose = 'sit', t = 0, style = 'soft-3d', facing = 1 } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * facing, s);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  const isOutline = style === 'cel' || style === 'crayon' || style === 'bw';
  const ink = '#2A2524';
  const wag = Math.sin(t * 4.5) * 0.25;

  // Ground shadow
  ctx.fillStyle = 'rgba(30,24,18,0.14)';
  ctx.beginPath(); ctx.ellipse(0, 32, 30, 6, 0, 0, Math.PI * 2); ctx.fill();

  // Fluffy ringed tabby tail
  ctx.save();
  ctx.translate(-22, 16);
  ctx.rotate(-0.5 + wag);
  ctx.strokeStyle = '#7E828A'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-18, -10, -14, -28); ctx.stroke();
  ctx.strokeStyle = '#383B42'; ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-10, -8); ctx.lineTo(-4, -3);
  ctx.moveTo(-15, -17); ctx.lineTo(-9, -14);
  ctx.moveTo(-16, -25); ctx.lineTo(-10, -23);
  ctx.stroke();
  ctx.restore();

  // Chubby round white loaf body
  ctx.fillStyle = '#F9F7F3';
  ctx.beginPath(); ctx.ellipse(0, 12, 26, 22, 0, 0, Math.PI * 2); ctx.fill();
  if (isOutline) { ctx.strokeStyle = ink; ctx.lineWidth = 2.6; ctx.stroke(); }
  // Silver-gray saddle patch on back
  ctx.fillStyle = '#B5B8BE';
  ctx.beginPath(); ctx.ellipse(-10, 6, 13, 11, -0.3, 0, Math.PI * 2); ctx.fill();

  // Short round cat paws
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.ellipse(-11, 29, 8.5, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  if (isOutline) { ctx.strokeStyle = ink; ctx.lineWidth = 2.2; ctx.stroke(); }
  if (pose === 'paw') {
    ctx.save();
    ctx.translate(16, 12 + Math.sin(t * 7) * 3);
    ctx.rotate(-0.5);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.ellipse(0, 0, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
    if (isOutline) ctx.stroke();
    // Cute pink paw pad
    ctx.fillStyle = '#F09CA8';
    ctx.beginPath(); ctx.arc(2, 0, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else {
    ctx.beginPath(); ctx.ellipse(11, 29, 8.5, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    if (isOutline) { ctx.strokeStyle = ink; ctx.lineWidth = 2.2; ctx.stroke(); }
  }

  // Round fluffy head
  ctx.translate(4, -14 + Math.sin(t * 3) * 1.2);
  // Ears
  const drawCatEar = (ex, tiltA) => {
    ctx.save(); ctx.translate(ex, -16); ctx.rotate(tiltA);
    ctx.fillStyle = '#A8ACB4';
    ctx.beginPath(); ctx.moveTo(-9, 6); ctx.lineTo(0, -13); ctx.lineTo(9, 6); ctx.closePath(); ctx.fill();
    if (isOutline) { ctx.strokeStyle = ink; ctx.lineWidth = 2.4; ctx.stroke(); }
    ctx.fillStyle = '#E5C9CC';
    ctx.beginPath(); ctx.moveTo(-4.5, 4); ctx.lineTo(0, -6); ctx.lineTo(4.5, 4); ctx.closePath(); ctx.fill();
    ctx.restore();
  };
  drawCatEar(-14, -0.25);
  drawCatEar(14, 0.25);

  // White chubby cheeks & head base
  ctx.fillStyle = '#FCFBF8';
  ctx.beginPath(); ctx.ellipse(0, 0, 23, 20, 0, 0, Math.PI * 2); ctx.fill();
  if (isOutline) { ctx.strokeStyle = ink; ctx.lineWidth = 2.6; ctx.stroke(); }

  // Silver-gray tabby forehead cap (clipped cleanly to head)
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, 0, 22.5, 19.5, 0, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#B8BCC4';
  ctx.beginPath();
  ctx.moveTo(-24, -22); ctx.lineTo(24, -22); ctx.lineTo(24, -4);
  ctx.quadraticCurveTo(10, -10, 4, -3);
  ctx.quadraticCurveTo(-2, -12, -10, -5);
  ctx.quadraticCurveTo(-18, -10, -24, -4);
  ctx.closePath(); ctx.fill();
  // Tabby forehead stripes
  ctx.strokeStyle = '#5B5F68'; ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-6, -18); ctx.lineTo(-4, -9);
  ctx.moveTo(0, -19); ctx.lineTo(0, -10);
  ctx.moveTo(6, -18); ctx.lineTo(4, -9);
  ctx.stroke();
  ctx.restore();

  // Signature big round olive-green cat eyes
  for (const ex of [-9, 9]) {
    ctx.fillStyle = '#232620';
    ctx.beginPath(); ctx.arc(ex, 0, 5.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8FA368';
    ctx.beginPath(); ctx.arc(ex, 0, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#141612';
    ctx.beginPath(); ctx.arc(ex, 0, 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(ex - 1.5, -1.6, 1.3, 0, Math.PI * 2); ctx.fill();
  }

  // Cute pink triangular nose
  ctx.fillStyle = '#E88A98';
  ctx.beginPath(); ctx.moveTo(-3.2, 5.5); ctx.lineTo(3.2, 5.5); ctx.lineTo(0, 8.8); ctx.closePath(); ctx.fill();
  // Tiny subtle whiskers
  ctx.strokeStyle = 'rgba(130,126,120,0.45)'; ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-14, 6); ctx.lineTo(-27, 4); ctx.moveTo(-14, 9); ctx.lineTo(-27, 10);
  ctx.moveTo(14, 6); ctx.lineTo(27, 4); ctx.moveTo(14, 9); ctx.lineTo(27, 10);
  ctx.stroke();

  ctx.restore();
}

// === NATIVE 16-BIT PIXEL ART FANGO (for Cat 09 Games — crisp pixel grid!) ===
// Drawn on integer pixel grid (1 logical unit = 1 pixel on 320x180 buffer)
// Features unmistakable big translucent ivory square glasses, mouthless smooth face, lush dark swept hair, orange bomber!
export function drawPixelFangoSprite(ctx, px, py, expr = 'determined', frame = 0) {
  const x = Math.round(px), y = Math.round(py);
  const p = (dx, dy, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x + dx, y + dy, w, h); };

  const bob = frame % 2 === 1 ? -1 : 0;
  // Shadow
  p(-8, 17, 16, 3, 'rgba(0,0,0,0.35)');

  // Sneakers + baggy gray pants
  p(-7, 15, 6, 3, '#23283B'); p(1, 15, 6, 3, '#23283B');
  p(-7, 17, 6, 1, '#FAF7F0'); p(1, 17, 6, 1, '#FAF7F0');
  p(-6, 10, 5, 5, '#C8C2B8'); p(1, 10, 5, 5, '#C8C2B8');

  // Orange bomber + white inner tee
  p(-8, 2 + bob, 16, 8, '#EA5622');
  p(-3, 2 + bob, 6, 8, '#FAF4E6');
  p(-9, 3 + bob, 2, 6, '#C84014'); p(7, 3 + bob, 2, 6, '#C84014');

  // Lush swept dark hair silhouette (big chibi head!)
  p(-12, -16 + bob, 24, 14, '#242736');
  p(-14, -14 + bob, 3, 7, '#242736');
  p(11, -15 + bob, 4, 8, '#242736');
  p(-9, -19 + bob, 8, 4, '#242736');
  p(-1, -21 + bob, 11, 5, '#242736');
  p(7, -22 + bob, 6, 4, '#242736');
  // Hair highlight pixels
  p(-6, -17 + bob, 4, 1, '#444A64');
  p(2, -19 + bob, 5, 1, '#444A64');

  // Ears + smooth mouthless skin face
  p(-12, -7 + bob, 2, 4, '#FAD7B4'); p(10, -7 + bob, 2, 4, '#FAD7B4');
  p(-10, -11 + bob, 20, 12, '#FAD7B4');
  p(-8, 1 + bob, 16, 1, '#E7AE84'); // smooth chin, ZERO mouth!
  // Diagonal bangs dipping onto forehead
  p(-10, -12 + bob, 20, 2, '#242736');
  p(-2, -10 + bob, 4, 2, '#242736');

  // Eyes + eyebrows inside oversized crystal square glasses
  if (expr === 'happy') {
    p(-6, -6 + bob, 3, 1, '#14141A'); p(-7, -5 + bob, 1, 1, '#14141A'); p(-3, -5 + bob, 1, 1, '#14141A');
    p(3, -6 + bob, 3, 1, '#14141A'); p(2, -5 + bob, 1, 1, '#14141A'); p(6, -5 + bob, 1, 1, '#14141A');
  } else if (expr === 'deadpan') {
    p(-7, -8 + bob, 5, 1, '#14141A'); p(2, -8 + bob, 5, 1, '#14141A');
    p(-6, -5 + bob, 3, 2, '#14141A'); p(3, -5 + bob, 3, 2, '#14141A');
  } else {
    p(-7, -9 + bob, 4, 1, '#14141A'); p(3, -9 + bob, 4, 1, '#14141A');
    p(-5, -7 + bob, 2, 4, '#14141A'); p(3, -7 + bob, 2, 4, '#14141A');
  }

  // Oversized translucent crystal-ivory square glasses + gold bridge
  const rim = '#FCF5E5';
  // Left square lens rim (-10..-2, y: -8..-2)
  p(-10, -8 + bob, 9, 1, rim); p(-10, -2 + bob, 9, 1, rim);
  p(-10, -8 + bob, 1, 7, rim); p(-2, -8 + bob, 1, 7, rim);
  // Right square lens rim (1..9, y: -8..-2)
  p(1, -8 + bob, 9, 1, rim); p(1, -2 + bob, 9, 1, rim);
  p(1, -8 + bob, 1, 7, rim); p(9, -8 + bob, 1, 7, rim);
  // Gold bridge
  p(-1, -6 + bob, 2, 1, '#E0B450');
}

// Larger 36x36 crisp pixel RPG HUD portrait of Fango (100% mouthless, crystal square glasses!)
export function drawPixelFangoPortrait(ctx, ox, oy, expr = 'determined') {
  const x = Math.round(ox), y = Math.round(oy);
  const p = (dx, dy, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x + dx, y + dy, w, h); };

  // Portrait frame bg
  p(0, 0, 36, 36, '#1E2540');
  // Jacket collar at bottom
  p(7, 30, 22, 6, '#EA5622');
  p(13, 30, 10, 6, '#FAF4E6');

  // Hair volume
  p(5, 6, 26, 17, '#222534');
  p(2, 10, 4, 9, '#222534'); p(30, 9, 4, 10, '#222534');
  p(7, 3, 12, 4, '#222534'); p(16, 1, 13, 6, '#222534');
  p(10, 5, 5, 1, '#444B66'); p(20, 4, 7, 1, '#444B66');

  // Ears + wide smooth mouthless face
  p(4, 18, 3, 6, '#FAD7B4'); p(29, 18, 3, 6, '#FAD7B4');
  p(7, 12, 22, 16, '#FAD7B4');
  p(9, 28, 18, 2, '#E7AE84'); // smooth chin, ZERO mouth!
  // Forehead diagonal bangs
  p(7, 11, 22, 3, '#222534');
  p(15, 13, 5, 2, '#222534'); p(14, 15, 3, 1, '#222534');

  // Eyes + brows
  if (expr === 'happy') {
    p(10, 15, 5, 1, '#14141A'); p(21, 15, 5, 1, '#14141A');
    p(11, 20, 3, 1, '#14141A'); p(10, 21, 1, 2, '#14141A'); p(14, 21, 1, 2, '#14141A');
    p(22, 20, 3, 1, '#14141A'); p(21, 21, 1, 2, '#14141A'); p(25, 21, 1, 2, '#14141A');
  } else if (expr === 'deadpan') {
    p(10, 16, 6, 2, '#14141A'); p(20, 16, 6, 2, '#14141A');
    p(11, 20, 4, 3, '#14141A'); p(21, 20, 4, 3, '#14141A');
  } else if (expr === 'surprised') {
    p(10, 14, 5, 1, '#14141A'); p(21, 14, 5, 1, '#14141A');
    p(12, 18, 3, 6, '#14141A'); p(21, 18, 3, 6, '#14141A');
  } else {
    // determined \ /
    p(10, 15, 3, 1, '#14141A'); p(13, 16, 3, 1, '#14141A');
    p(23, 15, 3, 1, '#14141A'); p(20, 16, 3, 1, '#14141A');
    p(12, 18, 3, 5, '#14141A'); p(21, 18, 3, 5, '#14141A');
  }

  // Oversized translucent crystal square glasses
  const rim = '#FCF5E5';
  // Lens subtle sheen
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(8, 17, 8, 7); ctx.fillRect(20, 17, 8, 7);
  // Left frame (7..16, 16..24)
  p(7, 16, 10, 1, rim); p(7, 24, 10, 1, rim);
  p(7, 16, 1, 9, rim); p(16, 16, 1, 9, rim);
  // Right frame (19..28, 16..24)
  p(19, 16, 10, 1, rim); p(19, 24, 10, 1, rim);
  p(19, 16, 1, 9, rim); p(28, 16, 1, 9, rim);
  // Gold bridge + temples
  p(17, 20, 2, 1, '#E0B450');
  p(5, 19, 2, 1, '#E0B450'); p(29, 19, 2, 1, '#E0B450');
}

// === CLEAN STYLE-MATCHED AGENT BOT HELPER ===
export function drawAgentBot(ctx, x, y, s = 1, opts = {}) {
  const { color = '#3B82F6', state = 'ok', label = '', t = 0, style = 'cel' } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  const isOutline = style === 'cel' || style === 'crayon' || style === 'bw';
  const shake = state === 'overload' ? Math.sin(t * 48) * 3.5 : 0;
  ctx.translate(shake, state === 'ok' ? Math.sin(t * 4) * 2 : 0);

  // Antenna
  ctx.strokeStyle = '#334155'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(0, -40); ctx.stroke();
  ctx.fillStyle = state === 'overload' ? '#EF4444' : state === 'done' ? '#10B981' : color;
  ctx.beginPath(); ctx.arc(0, -43, 5.5, 0, Math.PI * 2); ctx.fill();

  // Rounded screen body
  ctx.fillStyle = state === 'overload' ? '#FEE2E2' : '#FFFFFF';
  ctx.beginPath(); ctx.roundRect(-30, -28, 60, 52, 14); ctx.fill();
  ctx.strokeStyle = state === 'overload' ? '#DC2626' : isOutline ? '#1E293B' : color;
  ctx.lineWidth = 3.5; ctx.stroke();

  // Colored cap bar
  ctx.fillStyle = state === 'overload' ? '#EF4444' : color;
  ctx.beginPath(); ctx.roundRect(-24, -22, 48, 10, 5); ctx.fill();

  // Visor screen
  ctx.fillStyle = '#0F172A';
  ctx.beginPath(); ctx.roundRect(-22, -7, 44, 24, 7); ctx.fill();

  // Visor eyes
  if (state === 'overload') {
    ctx.strokeStyle = '#F87171'; ctx.lineWidth = 3;
    for (const ex of [-10, 10]) {
      ctx.beginPath();
      ctx.moveTo(ex - 4, 1); ctx.lineTo(ex + 4, 9);
      ctx.moveTo(ex + 4, 1); ctx.lineTo(ex - 4, 9);
      ctx.stroke();
    }
  } else if (state === 'done') {
    ctx.strokeStyle = '#34D399'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-9, 5); ctx.lineTo(-2, 11); ctx.lineTo(10, -1); ctx.stroke();
  } else {
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath(); ctx.arc(-10, 5, 4.2, 0, Math.PI * 2); ctx.arc(10, 5, 4.2, 0, Math.PI * 2); ctx.fill();
  }

  if (label) {
    ctx.fillStyle = '#475569';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, 42);
  }
  ctx.restore();
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { openingReview, requireOpeningApproval } from './opening-qa.mjs';

import { loadTheme, validateEpisode, scenePeakTime, checkEpisode, buildEpisodeProject, buildContactSheet, renderEpisode, resolveSceneAssets, isHorizontalOrientation, needsDepthCutout, buildRedactionFilterParts, resolveSplitStageGeometry, interpolateClipCrop, buildPortraitClipFilterParts, detectCameraPipEdgeBleed, resolveVideoEncodeArgs } from './compose.mjs';

const opening = {
  titlePlate: { episode: 'EP05', title: '怎样退回改动前的版本？' },
  keyPoints: [{ text: '改前备份项目文件夹' }, { text: '改崩直接换回旧版' }],
  card: { theme: 'framed-ip', template: 'floatVisual', from: 0, to: 3, faceCoverSec: 1.5 },
};
const firstScene = { id: 'opening', from: 0, to: 6, mode: 'speaker' };

test('opening takeaway card is optional, and when present allows 1-3 short verb-led outcomes synced with sentence 2', () => {
  function errors(o, scene = firstScene, title = 'EP05 · 怎样退回改动前的版本？') {
    const sc = o === undefined ? { ...scene } : { ...scene, opening: o };
    return validateEpisode({ title, scenes: [sc] }).errors.join('\n');
  }
  // Omitted opening or titlePlate-only (no card) both pass
  assert.equal(errors(undefined), '');
  assert.equal(errors({ titlePlate: opening.titlePlate }), '');

  // 1, 2, or 3 concise outcomes pass
  assert.equal(errors({ ...opening, keyPoints: [{ text: '改前备份项目文件夹' }] }), '');
  assert.equal(errors(opening), '');
  assert.equal(errors({ ...opening, keyPoints: [...opening.keyPoints, { text: '恢复后重跑一遍验证' }] }), '');

  // Sentence-2 timing past 3s within scenes[0] passes
  assert.equal(errors({ ...opening, card: { ...opening.card, from: 2.2, to: 5.6 } }), '');

  // Title plate validation when opening is present
  for (const titlePlate of [null, { title: opening.titlePlate.title }, { episode: 'EP05', title: '怎样退回' },
      { episode: 'EP06', title: opening.titlePlate.title }]) {
    assert.match(errors({ ...opening, titlePlate }), /titlePlate/);
  }
  assert.equal(errors(opening, firstScene, opening.titlePlate.title), '');

  // Partial or invalid card / keyPoints fail
  assert.match(errors({ titlePlate: opening.titlePlate, keyPoints: opening.keyPoints }), /card/);
  assert.match(errors({ titlePlate: opening.titlePlate, card: opening.card }), /keyPoints/);
  assert.match(errors(opening, { ...firstScene, from: 1 }), /scenes\[0\].from/);
  for (const keyPoints of [
    [],
    [{ text: '一' }, { text: '二' }, { text: '三' }, { text: '四' }],
    [null, {}],
    [opening.keyPoints[0], opening.keyPoints[0]],
    [{ text: '让 AI 改之前先把整个项目文件夹完整复制一份放到旁边备用' }],
  ]) {
    assert.match(errors({ ...opening, keyPoints }), /keyPoints/);
  }
  for (const change of [{ template: 'gridNote' }, { theme: 'nonexistent-theme' }, { from: 2, to: 1 }, { from: 2, to: 6.5 }, { faceCoverSec: 2.1 }]) {
    assert.match(errors({ ...opening, card: { ...opening.card, ...change } }), /card/);
  }
  assert.match(errors(opening, { ...firstScene, mode: 'broll-full', template: 'gridNote' }), /card/);
  assert.match(errors({ titlePlate: opening.titlePlate }, { ...firstScene, mode: 'broll-full', template: 'gridNote' }), /titlePlate/);
  assert.match(errors(opening, { ...firstScene, to: 1 }), /card/);
  assert.match(errors({ ...opening, card: { ...opening.card, precomposed: true } }), /episode.video/);
  for (const faceCoverSec of [0, 1, 2]) {
    assert.equal(errors({ ...opening, card: { ...opening.card, faceCoverSec } }), '');
  }
});

test('Studio opens older opening cards while editorial checks flag their long text', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hyperframes-archive-'));
  try {
    const path = join(dir, 'episode.json');
    const longCard = { ...opening, keyPoints: [{ text: '让整个项目先回到上一次可以正常运行的状态' }] };
    writeFileSync(path, JSON.stringify({ title: opening.titlePlate.title, scenes: [{ ...firstScene, opening: longCard }] }));
    const { projectDir } = await buildEpisodeProject(path);
    assert.ok(existsSync(join(projectDir, 'index.html')));
    assert.match((await checkEpisode(path)).errors.join(' '), /keyPoints/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('pure speaker opening without takeaway card passes check, contact sheet, and full render', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'opening-omitted-'));
  try {
    execFileSync('ffmpeg', [
      '-v', 'error',
      '-f', 'lavfi', '-i', 'color=c=black:s=108x192:r=10:d=2',
      '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono:d=2',
      '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
      join(dir, 'talk.mp4'),
    ]);
    const epPath = join(dir, 'episode.json');
    const ep = {
      title: '纯口播开场测试',
      theme: 'framed-ip',
      frameChrome: false,
      video: 'talk.mp4',
      fps: 10,
      scenes: [{ id: 'S01', from: 0, to: 2, mode: 'speaker' }],
      transcript: 'transcript.json',
    };
    writeFileSync(join(dir, 'transcript.json'), JSON.stringify({ words: [
      { text: '别让AI自己瞎改回退。', start: 0, end: 1.0 },
      { text: '常改代码的人学会备份就能兜底。', start: 1.0, end: 2.0 },
    ] }));
    writeFileSync(epPath, JSON.stringify(ep));

    const chk = await checkEpisode(epPath);
    assert.equal(chk.ok, true);
    assert.deepEqual(chk.errors, []);
    assert.deepEqual(chk.qaIssues, []);

    const sheet = await buildContactSheet(epPath, join(dir, 'sheet.jpg'));
    assert.equal(existsSync(sheet.outPath), true);

    const outMp4 = join(dir, 'final.mp4');
    const rendered = await renderEpisode(epPath, outMp4);
    assert.equal(existsSync(rendered.outPath), true);
    const alpha = join(dir, '.cache-render', 'broll_alpha.mov');
    const alphaAt = t => execFileSync('ffmpeg', [
      '-v', 'error', '-ss', String(t), '-i', alpha, '-frames:v', '1',
      '-vf', 'alphaextract,scale=8:8', '-pix_fmt', 'gray', '-f', 'rawvideo', '-',
    ]);
    assert.ok(alphaAt(1).every(v => v < 3), 'the pure speaker has a transparent overlay');
    const audio = execFileSync('ffprobe', [
      '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name',
      '-of', 'csv=p=0', rendered.outPath,
    ], { encoding: 'utf8' });
    assert.equal(audio.trim(), 'aac');
    assert.ok(existsSync(rendered.srtPath));

    ep.scenes[0].to = 0.5;
    ep.scenes.push({ id: 'S02', from: 0.5, to: 2, mode: 'broll-full', template: 'gridNote', title: '检查', rows: ['第一步'] });
    delete ep.transcript;
    writeFileSync(epPath, JSON.stringify(ep));
    const changed = await renderEpisode(epPath, outMp4, { reuseBroll: true });
    assert.equal(changed.reused, false, 'an edited scene invalidates the previous alpha layer');
    assert.ok(alphaAt(0.3).every(v => v < 3));
    assert.ok(alphaAt(1.2).every(v => v > 245), 'the full-frame card becomes opaque on the timeline');

  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('sentence-2 takeaway card after 3s renders cleanly and captures an extra opening-card.png review frame', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'opening-sentence2-'));
  try {
    const cli = fileURLToPath(new URL('./compose.mjs', import.meta.url));
    const run = (...args) => execFileSync(process.execPath, [cli, 'episode.json', ...args], { cwd: dir, encoding: 'utf8' });
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=108x192:r=10:d=6', join(dir, 'talk.mp4')]);
    const sentence2Opening = {
      titlePlate: opening.titlePlate,
      keyPoints: [
        { text: '改前备份项目文件夹' },
        { text: '改崩一键退回旧版' },
        { text: '守住可运行底线' },
      ],
      card: { theme: 'framed-ip', template: 'floatVisual', from: 3.2, to: 5.6, faceCoverSec: 1.2 },
    };
    const ep = {
      title: opening.titlePlate.title,
      theme: 'framed-ip',
      frameChrome: false,
      video: 'talk.mp4',
      scenes: [{ ...firstScene, to: 6, opening: sentence2Opening }],
    };
    const epPath = join(dir, 'episode.json');
    writeFileSync(epPath, JSON.stringify(ep));

    const chk = await checkEpisode(epPath);
    assert.equal(chk.ok, true);
    assert.deepEqual(chk.qaIssues, []);

    run('--opening-frames');
    const review = JSON.parse(run('--opening-review'));
    assert.equal(review.frames.length, 3);
    assert.ok(review.frames[2].endsWith('opening-card.png'));
    assert.deepEqual(review.keyPoints, sentence2Opening.keyPoints.map(p => p.text));

    // At 1s: titlePlate visible at top-left, takeaway card NOT yet visible
    const f1 = execFileSync('ffmpeg', ['-v', 'error', '-i', review.frames[0], '-vf', 'scale=10:20', '-pix_fmt', 'gray', '-f', 'rawvideo', '-']);
    assert.ok(f1[1 * 10 + 2] > 85);
    assert.ok(f1[10 * 10 + 5] < 20);

    // At card midpoint (4.4s): titlePlate has left, takeaway card IS visible above framed-ip subtitle zone (y=0.58)
    const fCard = execFileSync('ffmpeg', ['-v', 'error', '-i', review.frames[2], '-vf', 'scale=10:20', '-pix_fmt', 'gray', '-f', 'rawvideo', '-']);
    assert.ok(fCard[1 * 10 + 2] < 20);
    assert.ok(fCard[10 * 10 + 5] > 140);
    assert.ok(fCard[12 * 10 + 5] < 20);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('CLI captures composite preview frames before author approval and leaves the film unrendered', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'opening-cli-'));
  try {
    const cli = fileURLToPath(new URL('./compose.mjs', import.meta.url));
    const run = (...args) => execFileSync(process.execPath, [cli, 'episode.json', ...args], { cwd: dir, encoding: 'utf8' });
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=108x192:r=10:d=3', join(dir, 'talk.mp4')]);
    const ep = { title: opening.titlePlate.title, theme: 'framed-ip', frameChrome: false, video: 'talk.mp4', scenes: [{ ...firstScene, to: 3, opening }] };
    writeFileSync(join(dir, 'episode.json'), JSON.stringify(ep));
    run('--opening-frames');
    const review = JSON.parse(run('--opening-review'));
    assert.deepEqual(review.titlePlate, opening.titlePlate);
    assert.ok(review.authorChecks.some(line => line.includes('开场切题句')));
    assert.deepEqual(review.keyPoints, opening.keyPoints.map(point => point.text));
    for (const path of review.frames) {
      // The left title plate and lower points card must both be visible above the subtitle area.
      const frame = execFileSync('ffmpeg', ['-v', 'error', '-i', path, '-vf', 'scale=10:20', '-pix_fmt', 'gray', '-f', 'rawvideo', '-']);
      assert.ok(frame[1 * 10 + 2] > 85);
      assert.ok(frame[10 * 10 + 5] > 140);
      assert.ok(frame[12 * 10 + 5] < 20);
    }
    for (const skipCheck of [false, true]) {
      await assert.rejects(renderEpisode(join(dir, 'episode.json'), join(dir, 'final.mp4'), { skipCheck }), /开场待作者确认/);
    }
    for (const approval of [{ approved: true }, { approved: false, reviewId: review.reviewId, authorReply: '改一版' }]) {
      assert.throws(() => requireOpeningApproval({ ...ep, openingApproval: approval }, dir), /待作者确认/);
    }
    ep.openingApproval = { approved: true, reviewId: review.reviewId, authorReply: '测试用确认' };
    assert.doesNotThrow(() => requireOpeningApproval(ep, dir));
    ep.scenes[0].opening = { ...opening, keyPoints: [...opening.keyPoints].reverse() };
    assert.throws(() => openingReview(ep, dir), /重新运行 --opening-frames/);
    writeFileSync(join(dir, 'episode.json'), JSON.stringify(ep));
    run('--opening-frames');
    assert.throws(() => requireOpeningApproval(ep, dir), /待作者确认/);
    assert.equal(existsSync(join(dir, 'final.mp4')), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the episode title stays visible after the opening card leaves', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'opening-title-'));
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=108x192:r=10:d=3', join(dir, 'talk.mp4')]);
    const ep = { title: opening.titlePlate.title, theme: 'framed-ip', frameChrome: false, video: 'talk.mp4', scenes: [
      { ...firstScene, to: 1.5, opening: { ...opening, card: { ...opening.card, to: 1.5, faceCoverSec: 0 } } },
      { id: 'next', from: 1.5, to: 3, mode: 'speaker' },
    ] };
    const path = join(dir, 'episode.json');
    writeFileSync(path, JSON.stringify(ep));
    await buildContactSheet(path);
    const pixels = execFileSync('ffmpeg', ['-v', 'error', '-i', join(dir, 'opening-3s.png'), '-vf', 'scale=10:20', '-pix_fmt', 'gray', '-f', 'rawvideo', '-']);
    assert.ok(pixels[1 * 10 + 2] > 85);
    assert.ok(pixels[10 * 10 + 5] < 20);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('review rejects missing or unbound screenshots while invalid opening card still blocks contact sheet', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'opening-review-'));
  try {
    const path = join(dir, 'episode.json');
    const ep = { title: opening.titlePlate.title, scenes: [{ ...firstScene, opening }] };
    writeFileSync(path, JSON.stringify(ep));
    assert.throws(() => openingReview(ep, dir), /第 1 秒/);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=', 'base64');
    writeFileSync(join(dir, 'opening-1s.png'), png);
    assert.throws(() => openingReview(ep, dir), /第 3 秒/);
    writeFileSync(join(dir, 'opening-3s.png'), png);
    assert.throws(() => openingReview(ep, dir), /重新运行 --opening-frames/);
    writeFileSync(path, JSON.stringify({ title: opening.titlePlate.title, scenes: [{ ...firstScene, opening: { titlePlate: opening.titlePlate, keyPoints: [] } }] }));
    await assert.rejects(buildContactSheet(path, join(dir, 'sheet.jpg')), /keyPoints/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

import {
  resolveOrientation,
  resolveThemeLayout,
  resolveFocusGeometry,
  resolveCameraPip,
  buildLandscapeFilterParts,
} from './compose.mjs';

test('resolveOrientation and resolveThemeLayout unify portrait and landscape inside framed-ip', () => {
  assert.equal(resolveOrientation({}), 'portrait');
  assert.equal(resolveOrientation({ aspect: '9:16' }), 'portrait');
  assert.equal(resolveOrientation({ orientation: 'landscape' }), 'landscape');
  assert.equal(resolveOrientation({ aspect: '16:9' }), 'landscape');
  assert.equal(resolveOrientation({ orientation: 'square' }), null);

  const pack = loadTheme('framed-ip');
  const pt = resolveThemeLayout(pack.theme, 'portrait');
  const ls = resolveThemeLayout(pack.theme, 'landscape');
  assert.deepEqual(pt.canvas, { width: 1080, height: 1920, fps: 30 });
  assert.deepEqual(ls.canvas, { width: 1920, height: 1080, fps: 30 });
  assert.equal(ls.layout.cameraPip.w, 336);
  assert.equal(ls.layout.minFontSize, 14);
});

test('resolveFocusGeometry auto-fits cropped screencast and maps source-space redactions & spotlight to 1920x1080', () => {
  const pack = loadTheme('framed-ip');
  const { canvas, layout } = resolveThemeLayout(pack.theme, 'landscape');
  const geo = resolveFocusGeometry({
    id: 'S01',
    mode: 'screen-focus',
    focus: { crop: [580, 445, 1680, 987], bg: '#FFFFFF' },
    redactions: [{ rect: [728, 528, 798, 42], label: '本机路径已脱敏' }],
    spotlight: { rect: [700, 620, 1200, 600], pad: 4 },
    slip: { kicker: '聚焦裁剪', title: '裁掉多余边栏', desc: '只留核心表格' },
  }, { srcW: 3024, srcH: 1964, outW: canvas.width, outH: canvas.height, layout, hasCameraPip: true });

  assert.equal(geo.hasCrop, true);
  assert.ok(geo.dest.x + geo.dest.w <= layout.cameraPip.x, 'focused screen stays strictly left of top-right cameraPip');
  assert.ok(geo.dest.y + geo.dest.h <= Math.round(canvas.height * layout.subtitleBox[1]), 'focused screen stays above bottom subtitle');
  assert.equal(geo.redactions.length, 1);
  assert.ok(geo.redactions[0].x > geo.dest.x && geo.redactions[0].y > geo.dest.y);
  assert.equal(geo.redactions[0].label, '本机路径已脱敏');
  assert.ok(geo.spotlight && geo.spotlight.w > 500 && geo.spotlight.h > 200);

  const camPip = resolveCameraPip({ cameraPip: { source: [2316, 122, 627, 347] } }, {
    srcW: 3024, srcH: 1964, outW: canvas.width, outH: canvas.height, layout,
  });
  assert.deepEqual(camPip.source, { x: 2316, y: 122, w: 627, h: 347 });
  assert.equal(camPip.dest.x, 1552);
});

test('classic-inset reserves space for a measured webcam only in landscape', () => {
  const { theme } = loadTheme('framed-ip');
  const cameraPip = { preset: 'classic-inset', source: [1440, 80, 448, 252] };
  const ep = { cameraPip };
  const resolve = (o, e) => resolveThemeLayout(theme, o, e).layout;
  const layout = resolve('landscape', ep);
  const geometry = { srcW: 1920, srcH: 1080, outW: 1920, outH: 1080, layout };
  const { dest } = resolveCameraPip(ep, geometry);
  assert.equal(dest.w, 422);
  assert.equal(dest.h, 238);
  assert.ok(dest.x + dest.w <= 1920 && dest.y >= 170);
  const scene = { focus: { crop: [0, 360, 1600, 620] } };
  const notes = resolveFocusGeometry(scene, { ...geometry, hasCameraPip: true });
  assert.ok(notes.dest.x + notes.dest.w < dest.x);
  assert.ok(resolveFocusGeometry(scene, geometry).dest.w > notes.dest.w);
  assert.equal(resolve('landscape', { cameraPip: { preset: 'classic-inset' } }).cameraPip.w, 336);
  assert.deepEqual(resolve('standard', ep), resolve('standard', {}));
  assert.deepEqual(resolve('portrait', ep), resolve('portrait', {}));
  const custom = { cameraPip: { ...cameraPip, dest: [1360, 180, 480, 270] } };
  assert.equal(resolve('landscape', custom).cameraPip.x, 1360);
  assert.equal(resolve('landscape', {}).cameraPip.w, 336);
});

test('validateEpisode validates landscape orientation, screen-focus mode, and cameraPip', () => {
  const bad = validateEpisode({
    orientation: 'weird',
    cameraPip: { source: [0, 0, -10, 100] },
    scenes: [{ id: 'S1', from: 0, to: 5, mode: 'screen-focus', focus: { crop: [0, 0, 0, 100] } }],
  });
  assert.ok(bad.errors.some(e => /orientation/.test(e)));
  assert.ok(bad.errors.some(e => /cameraPip\.source/.test(e)));
  assert.ok(bad.errors.some(e => /focus\.crop/.test(e)));

  const ok = validateEpisode({ title: opening.titlePlate.title,
    orientation: 'landscape',
    cameraPip: { source: [2316, 122, 627, 347] },
    scenes: [
      { id: 'S1', from: 0, to: 10, mode: 'screen-focus', opening, focus: { crop: [580, 445, 1680, 987] } },
      { id: 'S2', from: 10, to: 16, mode: 'broll-full', template: 'stepCards', title: '三步接入', steps: [{ title: '第一步' }] },
    ],
  });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.stats.orientation, 'landscape');
  assert.equal(ok.stats.screenFocusSec, 10);
  assert.equal(ok.stats.brollFullSec, 6);
});

test('buildLandscapeFilterParts builds zoom, boxblur redaction, matte fit, and cameraPip enable graph', () => {
  const pack = loadTheme('framed-ip');
  const { canvas, layout } = resolveThemeLayout(pack.theme, 'landscape');
  const ep = {
    orientation: 'landscape',
    cameraPip: { source: [2316, 122, 627, 347] },
    scenes: [
      { id: 'S1', from: 0, to: 4, mode: 'screen-focus', focus: { crop: [580, 445, 1680, 987], zoomInSec: 0.35 }, redactions: [{ rect: [728, 528, 798, 42] }] },
      { id: 'S2', from: 4, to: 8, mode: 'broll-full', template: 'stepCards' },
      { id: 'S3', from: 8, to: 10, mode: 'speaker', keepPip: false },
    ],
  };
  const camPip = resolveCameraPip(ep, { srcW: 3024, srcH: 1964, outW: 1920, outH: 1080, layout });
  const geo1 = resolveFocusGeometry(ep.scenes[0], { srcW: 3024, srcH: 1964, outW: 1920, outH: 1080, layout, hasCameraPip: true });
  const { baseParts, pipEnable } = buildLandscapeFilterParts({
    episode: ep,
    dur: 10,
    fps: 30,
    srcW: 3024,
    srcH: 1964,
    outW: 1920,
    outH: 1080,
    layout,
    palette: pack.theme.palette,
    focusGeometries: { S1: geo1 },
    camPip,
  });
  const joined = baseParts.join(';');
  assert.match(joined, /eval=frame/);
  assert.match(joined, /gblur=/);
  assert.match(joined, /color=c=0xF3C856/);
  assert.match(joined, /concat=n=3/);
  const windows = [...pipEnable.matchAll(/between\(t,([^,]+),([^)]+)\)/g)];
  const visible = frame => windows.some(([, a, b]) => frame / 30 >= Number(a) && frame / 30 <= Number(b));
  assert.deepEqual([0, 119, 120, 239, 240, 299].map(visible), [true, true, true, true, false, false]);
});

import {
  resolveDefaultThemeId,
  computePortraitReframe,
  resolveBeautyMode,
  buildPortraitBeautyFilter,
  buildAudioComfortFilter,
  measureAudioLoudness,
  buildPortraitFilterParts,
  resolvePortraitBackgroundConfig,
  buildPortraitBgGradeFilter,
  ensureBgAtmospherePng,
  resolvePortraitScenePlacement,
  shouldProbePortraitFace,
} from './compose.mjs';
import { ensureHannotateFonts, isValidStandaloneSfnt, computeSfntChecksum } from './fonts.mjs';
import { readFileSync } from 'node:fs';

test('framed-ip is the new default portrait theme with Hannotate preset, 10 palettes (Y1-Y8 + B1 + F4), and cold-open flow', () => {
  assert.equal(resolveDefaultThemeId({}, 'portrait'), 'framed-ip');
  assert.equal(resolveDefaultThemeId({}, 'landscape'), 'framed-ip');
  assert.equal(resolveDefaultThemeId({}, 'standard'), 'framed-ip');
  assert.equal(resolveDefaultThemeId({ scenes: [{ opening: { titlePlate: { title: 'x' } } }] }, 'portrait'), 'framed-ip');
  assert.equal(resolveDefaultThemeId({ theme: 'custom-theme' }, 'portrait'), 'custom-theme');

  const pack = loadTheme();
  assert.equal(pack.theme.id, 'framed-ip');
  assert.equal(pack.theme.subtitlePreset, 'h1-hannotate-soft');
  const paletteKeys = Object.keys(pack.theme.palettes);
  assert.equal(paletteKeys.length, 10);
  assert.ok(paletteKeys.includes('warm-butter'));
  assert.ok(paletteKeys.includes('mustard-cobalt'));
  assert.ok(paletteKeys.includes('ice-blue'));
  assert.ok(paletteKeys.includes('washed-denim'));
  assert.ok(paletteKeys.includes('risograph-cobalt'));
  assert.equal(resolveBeautyMode({}, pack), 'natural');
  assert.equal(resolveBeautyMode({ beauty: 'off' }, pack), 'off');
  assert.match(buildPortraitBeautyFilter('natural', 't0', 1080), /bilateral=sigmaS=16/);
  assert.match(buildAudioComfortFilter({}, pack), /highpass=f=75/);
});

test('computePortraitReframe centers off-axis speaker and crops excess ceiling headroom', () => {
  const faceBox = { x: 0.20, y: 0.275, w: 0.43, h: 0.243 };
  const crop = computePortraitReframe({
    srcW: 1080,
    srcH: 1920,
    targetW: 996,
    targetH: 1596,
    faceBox,
  });
  assert.ok(crop.y > 140, 'crops overhead ceiling clutter');
  assert.ok(crop.w < 1080 && crop.h < 1920, 'applies gentle portrait zoom');
  assert.equal(crop.w % 2, 0);
  assert.equal(crop.h % 2, 0);

  const circle = computePortraitReframe({
    srcW: 1080,
    srcH: 1920,
    targetW: 600,
    targetH: 600,
    faceBox,
    mode: 'circleAvatar',
  });
  assert.equal(circle.w, circle.h, 'circleAvatar crop is 1:1 square');

  const fallback = computePortraitReframe({
    srcW: 1080,
    srcH: 1920,
    targetW: 996,
    targetH: 1596,
    faceBox: null,
  });
  assert.ok(fallback.w > 0 && fallback.h > 0);
});

test('a manual speaker crop keeps real proportions when removing a split-screen image changes the layout', () => {
  const shared = { srcW: 1080, srcH: 1920, explicitCrop: [0, 290, 1080, 946], autoReframe: false };
  for (const [targetW, targetH, mode] of [[912, 614, 'splitStage'], [912, 1188, 'framed']]) {
    const crop = computePortraitReframe({ ...shared, targetW, targetH, mode });
    assert.ok(crop.x >= 0 && crop.x + crop.w <= 1080);
    assert.ok(crop.y >= 290 && crop.y + crop.h <= 1236);
    assert.ok(Math.abs(crop.w - crop.h * targetW / targetH) < 2, 'independent axis scaling must stay within pixel rounding');
  }
  const matching = computePortraitReframe({ ...shared, targetW: 540, targetH: 473 });
  assert.deepEqual(matching, { x: 0, y: 290, w: 1080, h: 946 });
  const normalized = computePortraitReframe({ ...shared, explicitCrop: [0, 290 / 1920, 1, 946 / 1920], targetW: 912, targetH: 614, mode: 'splitStage' });
  assert.deepEqual(normalized, computePortraitReframe({ ...shared, targetW: 912, targetH: 614, mode: 'splitStage' }));
});

test('buildPortraitFilterParts generates per-scene geometry for all 8 portrait editing techniques', () => {
  const pack = loadTheme('framed-ip');
  const { layout } = resolveThemeLayout(pack.theme, 'portrait');
  const ep = {
    title: '新手先别急着搭 AI 团队',
    palette: 'Y2',
    scenes: [
      { id: 'S1', from: 0, to: 2, mode: 'speaker' },
      { id: 'S2', from: 2, to: 4, mode: 'speaker', template: 'circleAvatar', arcText: '上下文焦虑', bottomText: '彻底消失' },
      { id: 'S3', from: 4, to: 6, mode: 'speaker', template: 'framePullback', title: '这一点最重要' },
      { id: 'S4', from: 6, to: 8, mode: 'speaker', template: 'tiltAside', bottomText: '先测旧功能' },
      { id: 'S5', from: 8, to: 10, mode: 'speaker', template: 'frostedBeat', num: '01.', title: '先做主页面' },
      { id: 'S6', from: 10, to: 12, mode: 'speaker', template: 'splitStage', title: '目录对比', rows: ['单窗口专注一件事'] },
      { id: 'S7', from: 12, to: 14, mode: 'speaker', template: 'splitWipe', title: '调色前后' },
      { id: 'S8', from: 14, to: 16, mode: 'speaker', template: 'irisSignoff' },
    ],
  };
  const { baseParts } = buildPortraitFilterParts({
    episode: ep,
    themePack: pack,
    dur: 16,
    fps: 30,
    srcW: 1080,
    srcH: 1920,
    outW: 1080,
    outH: 1920,
    layout,
  });
  const joined = baseParts.join(';');
  assert.match(joined, /rotate=/, 'tiltAside uses rotated portrait window');
  assert.match(joined, /gblur=/, 'frostedBeat applies optical blur');
  assert.match(joined, /concat=n=8:v=1:a=0\[v0\]/);
});

test('checkEpisode passes DOM QA across all 8 palettes and all 8 editing tricks in framed-ip', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-framed-ip-qa-'));
  try {
    const pngBuf = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=',
      'base64'
    );
    writeFileSync(join(dir, 'shot.png'), pngBuf);
    for (const code of ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Y7', 'Y8']) {
      const ep = {
        title: '新手先别急着搭 AI 团队',
        palette: code,
        scenes: [
          { id: 'S01', from: 0, to: 3, mode: 'speaker' },
          { id: 'S02', from: 3, to: 6, mode: 'speaker', template: 'circleAvatar', arcText: '上下文焦虑', bottomText: '彻底消失' },
          { id: 'S03', from: 6, to: 9, mode: 'speaker', template: 'cornerChars', chars: '必须收藏' },
          { id: 'S04', from: 9, to: 12, mode: 'speaker', template: 'framePullback', topText: '这一点最重要', bottomText: '先测旧功能' },
          { id: 'S05', from: 12, to: 15, mode: 'speaker', template: 'tiltAside', bottomText: '隐藏小技巧' },
          { id: 'S06', from: 15, to: 17, mode: 'speaker', template: 'frostedBeat', num: '01.', title: '先做主页面' },
          { id: 'S07', from: 17, to: 20, mode: 'speaker', template: 'splitStage', title: '实机截图', badge: '实测', image: './shot.png', caption: '上半屏摆证据，下半屏讲人话' },
          { id: 'S08', from: 20, to: 23, mode: 'speaker', template: 'splitWipe', title: '优化前后', beforeText: '头顶空旷灰暗', afterText: '黄金比例清透' },
          { id: 'S09', from: 23, to: 26, mode: 'broll-full', template: 'gridNote', title: '三条底线', rows: ['先跑通一件事', { text: '留好回退存档', highlight: true }] },
          { id: 'S10', from: 26, to: 29, mode: 'speaker', template: 'irisSignoff', handle: '@creator', cta: '下期见' },
        ],
      };
      const epPath = join(dir, `ep-${code}.json`);
      writeFileSync(epPath, JSON.stringify(ep));
      const res = await checkEpisode(epPath);
      assert.deepEqual(res.errors, [], `${code} errors: ${JSON.stringify(res.errors)}`);
      assert.deepEqual(res.qaIssues, [], `${code} qaIssues: ${JSON.stringify(res.qaIssues)}`);
      assert.equal(res.ok, true);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('default cold-open framed-ip episode renders contact sheet and final mp4 without openingApproval gate', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'framed-ip-render-'));
  try {
    execFileSync('ffmpeg', [
      '-v', 'error',
      '-f', 'lavfi', '-i', 'color=c=0x7A6252:s=216x384:r=10:d=2',
      '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono:d=2',
      '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
      join(dir, 'talk.mp4'),
    ]);
    writeFileSync(join(dir, 'transcript.json'), JSON.stringify({
      words: [
        { text: '先把主页面的样子做出来。', start: 0.1, end: 1.0 },
        { text: '别急着搭团队。', start: 1.1, end: 1.9 },
      ],
    }));
    const epPath = join(dir, 'episode.json');
    writeFileSync(epPath, JSON.stringify({
      title: '新手先别急着搭 AI 团队',
      video: 'talk.mp4',
      fps: 10,
      transcript: 'transcript.json',
      scenes: [
        { id: 'S01', from: 0, to: 1.2, mode: 'speaker' },
        { id: 'S02', from: 1.2, to: 2.0, mode: 'speaker', template: 'circleAvatar', arcText: '上下文焦虑', bottomText: '彻底消失' },
      ],
    }));

    const sheet = await buildContactSheet(epPath, join(dir, 'sheet.jpg'));
    assert.equal(existsSync(sheet.outPath), true);

    const rendered = await renderEpisode(epPath, join(dir, 'final.mp4'));
    assert.equal(existsSync(rendered.outPath), true);
    assert.equal(existsSync(rendered.srtPath), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('resolveSceneAssets resolves and validates beforeImage and afterImage for splitWipe', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-splitwipe-assets-'));
  try {
    const pngBuf = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=',
      'base64'
    );
    writeFileSync(join(dir, 'before.png'), pngBuf);
    const missingRes = resolveSceneAssets({
      scenes: [{ id: 'S08', from: 0, to: 3, mode: 'speaker', template: 'splitWipe', beforeImage: './before.png', afterImage: './missing-after.png' }],
    }, dir);
    assert.equal(missingRes.missing.length, 1);
    assert.match(missingRes.missing[0], /S08: image not found "\.\/missing-after\.png"/);
    assert.match(missingRes.episode.scenes[0].beforeImage, /^data:image\/png;base64,/);

    writeFileSync(join(dir, 'after.png'), pngBuf);
    const okRes = resolveSceneAssets({
      scenes: [{ id: 'S08', from: 0, to: 3, mode: 'speaker', template: 'splitWipe', beforeImage: './before.png', afterImage: './after.png' }],
    }, dir);
    assert.deepEqual(okRes.missing, []);
    assert.match(okRes.episode.scenes[0].afterImage, /^data:image\/png;base64,/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('buildAudioComfortFilter targets -16 LUFS two-pass linear loudnorm and degrades safely on digital silence', () => {
  const pack = loadTheme('framed-ip');
  assert.equal(buildAudioComfortFilter({ audioComfort: 'off' }, pack), null);
  assert.match(buildAudioComfortFilter({}, pack), /loudnorm=I=-16:TP=-1\.5:LRA=11/);
  assert.equal(buildAudioComfortFilter({}, pack, { silent: true }), 'highpass=f=75');
  const linear = buildAudioComfortFilter({}, pack, {
    silent: false,
    inputI: -22.4,
    inputTP: -3.1,
    inputLRA: 6.8,
    inputThresh: -33.0,
    targetOffset: 0.4,
  });
  assert.match(linear, /loudnorm=I=-16:TP=-1\.5:LRA=11:measured_I=-22\.40:measured_TP=-3\.10:measured_LRA=6\.80:measured_thresh=-33\.00:offset=0\.40:linear=true/);
});

test('live splitWipe filter animates boundary in sync with DOM computeSplitWipeRatio and Hannotate SFNT checksum is valid', () => {
  const pack = loadTheme('framed-ip');
  const { layout } = resolveThemeLayout(pack.theme, 'portrait');
  const { baseParts } = buildPortraitFilterParts({
    episode: { title: 'x', scenes: [{ id: 'W1', from: 0, to: 3, mode: 'speaker', template: 'splitWipe', title: '调色对比' }] },
    themePack: pack,
    dur: 3,
    fps: 30,
    srcW: 1080,
    srcH: 1920,
    outW: 1080,
    outH: 1920,
    layout,
  });
  assert.match(baseParts.join(';'), /blend=all_expr='if\(lt\(X,W\*\(if\(lt\(\(T\/3\.0000\),0\.35\)/);

  const dir = mkdtempSync(join(tmpdir(), 'fango-hannotate-sfnt-'));
  try {
    const fonts = ensureHannotateFonts(dir);
    if (fonts) {
      for (const fp of [fonts.regular, fonts.bold]) {
        const buf = readFileSync(fp);
        assert.equal(isValidStandaloneSfnt(buf), true, `${fp} passes standalone SFNT validation`);
        assert.equal(computeSfntChecksum(buf, 0, buf.length), 0xB1B0AFBA, `${fp} matches OpenType 0xB1B0AFBA magic`);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('renderEpisode normalizes real voiced audio toward -14 LUFS mixed / -16 LUFS --dry-audio', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'framed-ip-loudnorm-'));
  try {
    execFileSync('ffmpeg', [
      '-v', 'error',
      '-f', 'lavfi', '-i', 'color=c=0x7A6252:s=216x384:r=10:d=3',
      '-f', 'lavfi', '-i', 'sine=frequency=220:sample_rate=44100:duration=3,volume=0.06',
      '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
      join(dir, 'talk.mp4'),
    ]);
    const statsBefore = measureAudioLoudness(join(dir, 'talk.mp4'), 3, dir);
    assert.ok(statsBefore && !statsBefore.silent && statsBefore.inputI < -20, `expected quiet input, got ${JSON.stringify(statsBefore)}`);

    const epPath = join(dir, 'episode.json');
    writeFileSync(epPath, JSON.stringify({
      title: '响度实测',
      video: 'talk.mp4',
      fps: 10,
      scenes: [{ id: 'S01', from: 0, to: 3.0, mode: 'speaker' }],
    }));
    const outMp4 = join(dir, 'final.mp4');
    const res = await renderEpisode(epPath, outMp4);
    const statsAfter = measureAudioLoudness(outMp4, 3);
    assert.ok(statsAfter && !statsAfter.silent, `expected audible output, got ${JSON.stringify(statsAfter)}`);
    const targetLufs = res.audio?.mode === 'mixed' ? -14 : -16;
    assert.ok(Math.abs(statsAfter.inputI - targetLufs) < 2.0, `expected ~ ${targetLufs} LUFS, got ${statsAfter.inputI} LUFS`);

    const dryMp4 = join(dir, 'final-dry.mp4');
    await renderEpisode(epPath, dryMp4, { dryAudio: true });
    const dryStats = measureAudioLoudness(dryMp4, 3);
    assert.ok(dryStats && !dryStats.silent && Math.abs(dryStats.inputI - (-16)) < 2.2, `expected ~ -16 LUFS dry, got ${dryStats?.inputI} LUFS`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('framed-ip upgrades background bokeh lighting, studio glow PNG, and ceiling-free portrait framing', () => {
  const pack = loadTheme('framed-ip');
  const { layout } = resolveThemeLayout(pack.theme, 'portrait');
  assert.equal(pack.theme.backgroundBokeh, true);
  assert.equal(pack.theme.backgroundStyle, 'studio-warm');

  const bgCfg = resolvePortraitBackgroundConfig({}, { mode: 'speaker' }, pack);
  assert.equal(bgCfg.enabled, true);
  assert.equal(bgCfg.style, 'studio-warm');
  const bgOff = resolvePortraitBackgroundConfig({ backgroundBokeh: false }, { mode: 'speaker' }, pack);
  assert.equal(bgOff.enabled, false);
  assert.equal(shouldProbePortraitFace({ autoReframe: false, scenes: [{ mode: 'speaker', autoReframe: true }] }, pack), true);
  assert.equal(shouldProbePortraitFace({ autoReframe: false, scenes: [{ mode: 'speaker' }] }, pack), false);
  const fipAdv = buildPortraitFilterParts({
    episode: { theme: 'framed-ip', beauty: 'off', backgroundBokeh: false, autoReframe: false, scenes: [{ id: 'S1', from: 0, to: 3, mode: 'speaker', autoReframe: true }] },
    themePack: pack, dur: 3, fps: 10, srcW: 1080, srcH: 1920, outW: 1080, outH: 1920,
    layout,
    faceBox: { x: 0.1, y: 0.2, w: 0.35, h: 0.25 },
  });
  assert.ok(fipAdv.baseParts.some(p => p.includes('trim=start=0.0000:end=3.0000')), 'scene.autoReframe must bypass fast crop fallback');

  assert.match(buildPortraitBgGradeFilter('studio-warm', 996), /gblur=sigma=6.*colorbalance=/);
  assert.match(buildPortraitBgGradeFilter('tech-warm', 996, 'natural'), /gblur=sigma=6.*colorbalance=/);
  assert.match(buildPortraitBgGradeFilter('studio-warm', 996, 'heavy'), /gblur=sigma=22.*colorbalance=/);

  const faceBox = { x: 0.28969, y: 0.29917, w: 0.43631, h: 0.24543 };
  const framed = computePortraitReframe({ srcW: 1080, srcH: 1920, targetW: 912, targetH: 1188, faceBox, mode: 'framed' });
  const circle = computePortraitReframe({ srcW: 1080, srcH: 1920, targetW: 600, targetH: 600, faceBox, mode: 'circleAvatar' });
  assert.ok(framed.y >= 340, `framed crop y (${framed.y}) must crop above-head ceiling fixtures`);
  assert.ok(circle.y >= 370, `circleAvatar crop y (${circle.y}) must crop above-head ceiling fixtures`);

  for (const tpl of ['circleAvatar', 'cornerChars', 'framePullback', 'tiltAside']) {
    const place = resolvePortraitScenePlacement({ template: tpl }, { episode: {}, themePack: pack, srcW: 1080, srcH: 1920, outW: 1080, outH: 1920, layout, faceBox });
    assert.equal(place.allowBokeh, true, `${tpl} should allow background bokeh`);
  }
  const frosted = resolvePortraitScenePlacement({ template: 'frostedBeat' }, { episode: {}, themePack: pack, srcW: 1080, srcH: 1920, outW: 1080, outH: 1920, layout, faceBox });
  assert.equal(frosted.allowBokeh, false);

  const dir = mkdtempSync(join(tmpdir(), 'bg-atm-test-'));
  try {
    const png1 = ensureBgAtmospherePng(dir, 128, 192, 'studio-warm');
    const buf = readFileSync(png1);
    assert.equal(buf.slice(0, 4).toString('hex'), '89504e47', 'valid PNG signature');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


test('framed-ip cornerChars preserves English acronyms intact instead of splitting letters across corners', async () => {
  const fip = loadTheme('framed-ip');
  const { renderSceneHtml } = await import('../themes/framed-ip/scenes.js');
  const html = renderSceneHtml(
    { id: 'S01', from: 0, to: 3, mode: 'speaker', template: 'cornerChars', title: '单AI稳了' },
    1.5,
    { theme: fip.theme, canvas: { width: 1080, height: 1920 }, layout: fip.theme.layout, episode: { title: 'Test', theme: 'framed-ip', scenes: [{ id: 'S01', from: 0, to: 3 }] } },
  );
  assert.match(html, />AI</);
  assert.doesNotMatch(html, />A</);
});


test('framed-ip cornerNote renders clean corner pill without leaving real-room window', async () => {
  const fip = loadTheme('framed-ip');
  const { renderSceneHtml } = await import('../themes/framed-ip/scenes.js');
  const html = renderSceneHtml(
    { id: 'S01', from: 0, to: 4, mode: 'speaker', template: 'cornerNote', badge: '原则 1', notes: ['放台电脑', '留点余地'] },
    1.5,
    { theme: fip.theme, canvas: { width: 1080, height: 1920 }, layout: fip.theme.layout, episode: { title: 'Test', theme: 'framed-ip', scenes: [{ id: 'S01', from: 0, to: 4 }] } },
  );
  assert.match(html, /fip-corner-note/);
  assert.match(html, /原则 1/);
  assert.match(html, /放台电脑/);
});

test('framed-ip portrait layout preserves full-screen phone safe margins and keeps footer above platform overlays', () => {
  const pack = loadTheme('framed-ip');
  const { layout } = resolveThemeLayout(pack.theme, 'portrait');
  const win = layout.framedWindow;
  assert.ok(win.x >= 84 && (1080 - (win.x + win.w)) >= 84, `outer horizontal frame margins must be >= 84px: ${JSON.stringify(win)}`);
  assert.ok(win.y >= 120, `top margin must clear phone status bar: y=${win.y}`);
  assert.ok(win.y + win.h <= 1360, `window bottom (${win.y + win.h}) must leave room for footer above platform bottom bar`);

  const splitLower = layout.splitStage.lower;
  assert.equal(splitLower.x, win.x);
  assert.equal(splitLower.w, win.w);
  assert.equal(splitLower.y + splitLower.h, win.y + win.h);

  const subTopPx = Math.round(1920 * layout.subtitleBox[1]);
  const subBottomPx = Math.round(1920 * layout.subtitleBox[3]);
  assert.ok(subTopPx >= win.y && subBottomPx <= win.y + win.h + 24, `subtitleBox (${subTopPx}-${subBottomPx}) must sit inside framedWindow`);

  const css = pack.themeCss;
  const footerBlock = css.match(/\.fip-footer\s*\{[^}]+\}/)?.[0] || '';
  const footerTop = Number(footerBlock.match(/top:\s*(\d+)px/)?.[1]);
  const footerHeight = Number(footerBlock.match(/height:\s*(\d+)px/)?.[1]);
  assert.ok(footerTop >= win.y + win.h, `footer top (${footerTop}) must sit below window bottom (${win.y + win.h})`);
  assert.ok(footerTop + footerHeight <= 1540, `footer bottom (${footerTop + footerHeight}) must stay above bottom 380px platform caption zone`);

  const cornerBlock = css.match(/\.fip-corner-note\s*\{[^}]+\}/)?.[0] || '';
  const cornerLeft = Number(cornerBlock.match(/left:\s*(\d+)px/)?.[1]);
  const cornerTop = Number(cornerBlock.match(/top:\s*(\d+)px/)?.[1]);
  assert.ok(cornerLeft >= 136 && cornerTop >= 156 && cornerTop <= 184, `cornerNote (${cornerLeft},${cornerTop}) must clear status bar and back button while staying above eye line`);

  const footerPadX = Number(footerBlock.match(/padding:\s*\d+px\s+(\d+)px/)?.[1] || 0);
  const titleBlock = css.match(/\.fip-cover-title\s*\{[^}]+\}/)?.[0] || '';
  const titlePadX = Number(titleBlock.match(/padding:\s*0\s+(\d+)px/)?.[1] || 0);
  const trackInset = win.x + footerPadX;
  const titleInset = trackInset + titlePadX;
  assert.ok(trackInset >= 97, `progress track horizontal inset (${trackInset}px) must clear 19.5:9 cover crop (97px)`);
  assert.ok(titleInset >= 108, `cover title horizontal inset (${titleInset}px) must clear 20:9 cover crop (108px)`);
});

test('framed-ip live splitWipe honors beauty: off without injecting bilateral smoothing', () => {
  const pack = loadTheme('framed-ip');
  const { layout } = resolveThemeLayout(pack.theme, 'portrait');
  const { baseParts } = buildPortraitFilterParts({
    episode: { title: 'No Beauty Wipe', beauty: 'off', scenes: [{ id: 'W1', from: 0, to: 3, mode: 'speaker', template: 'splitWipe', title: '对比' }] },
    themePack: pack,
    dur: 3, fps: 30, srcW: 1080, srcH: 1920, outW: 1080, outH: 1920, layout,
  });
  const joined = baseParts.join(';');
  assert.doesNotMatch(joined, /bilateral=/, 'liveWipe must not apply bilateral beauty filter when beauty is off');
  assert.match(joined, /blend=all_expr=/);
});

test('framed-ip splitStage keeps full face inside lower window and landscape mode suppresses portrait frame chrome', async () => {
  const pack = loadTheme('framed-ip');
  const { layout } = resolveThemeLayout(pack.theme, 'portrait');
  const lower = layout.splitStage.lower;
  const bigFace = { x: 0.3, y: 0.3, w: 0.4, h: 0.3 };
  const crop = computePortraitReframe({
    srcW: 1080, srcH: 1920, targetW: lower.w, targetH: lower.h,
    faceBox: bigFace, mode: 'splitStage',
  });
  const faceBottomPx = (bigFace.y + bigFace.h) * 1920;
  assert.ok(crop.y + crop.h >= faceBottomPx, `splitStage crop bottom (${crop.y + crop.h}) must not clip face bottom (${faceBottomPx})`);
  assert.ok(crop.y <= bigFace.y * 1920, `splitStage crop top (${crop.y}) must keep face top (${bigFace.y * 1920}) visible`);

  const oversizedFace = { x: 0.3, y: 0.3, w: 0.4, h: 0.4 };
  const overCrop = computePortraitReframe({
    srcW: 1080, srcH: 1920, targetW: lower.w, targetH: lower.h,
    faceBox: oversizedFace, mode: 'splitStage',
  });
  const faceMidY = (oversizedFace.y + oversizedFace.h / 2) * 1920;
  const cropMidY = overCrop.y + overCrop.h / 2;
  assert.ok(Math.abs(cropMidY - faceMidY) <= 2, `oversized face crop center (${cropMidY}) should align with face center (${faceMidY})`);

  const { renderFrameChromeHtml } = await import('../themes/framed-ip/scenes.js');
  assert.equal(renderFrameChromeHtml({ id: 'S1', from: 0, to: 3, mode: 'speaker' }, 1, { orientation: 'landscape', theme: pack.theme }), '');
});


test('4:3 standard orientation resolves 1440x1080 canvas, horizontal layout, and suppresses portrait frame chrome', async () => {
  const pack = loadTheme('framed-ip');
  assert.equal(resolveOrientation({ orientation: '4:3' }), 'standard');
  assert.equal(resolveOrientation({ aspect: 'standard' }), 'standard');
  assert.equal(resolveOrientation({ aspect: '4x3' }), 'standard');
  assert.equal(isHorizontalOrientation('standard'), true);
  assert.equal(isHorizontalOrientation('landscape'), true);
  assert.equal(isHorizontalOrientation('portrait'), false);

  const { orientation, canvas, layout } = resolveThemeLayout(pack.theme, 'standard');
  assert.equal(orientation, 'standard');
  assert.deepEqual(canvas, { width: 1440, height: 1080, fps: 30 });
  assert.ok(layout.cameraPip.x + layout.cameraPip.w <= 1440, '4:3 cameraPip must fit inside 1440px width');

  const val = validateEpisode({
    title: '4:3 Tutorial',
    orientation: '4:3',
    scenes: [{ id: 'S01', from: 0, to: 4, mode: 'speaker' }],
  });
  assert.deepEqual(val.errors, []);
  assert.equal(val.stats.orientation, 'standard');

  const { renderFrameChromeHtml } = await import('../themes/framed-ip/scenes.js');
  assert.equal(renderFrameChromeHtml({ id: 'S01', from: 0, to: 4, mode: 'speaker' }, 1, { orientation: 'standard', theme: pack.theme }), '');
});

test('risograph-cobalt (B1 / scheme-b) palette resolves unified print tokens', async () => {
  const pack = loadTheme('framed-ip');
  const { resolvePalette, renderSceneHtml } = await import('../themes/framed-ip/scenes.js');
  for (const key of ['risograph-cobalt', 'B1', 'b1', 'scheme-b']) {
    const pal = resolvePalette(key, pack.theme);
    assert.equal(pal.code, 'B1');
    assert.equal(pal.bg, '#254C82');
    assert.equal(pal.cardBg, '#FBF5E8');
    assert.equal(pal.highlight, '#F4B333');
    assert.equal(pal.accent, '#EA541E');
    assert.equal(pal.ink, '#18202C');
  }
});

test('needsDepthCutout, scenePeakTime, and resolveSceneAssets handle chatMockup and depthKeywords', () => {
  assert.equal(needsDepthCutout({ mode: 'speaker', template: 'depthKeywords' }), true);
  assert.equal(needsDepthCutout({ mode: 'speaker', depthLayer: 'behind-speaker' }), true);
  assert.equal(needsDepthCutout({ mode: 'speaker', template: 'depthKeywords', depthCutout: false }), false);
  assert.equal(needsDepthCutout({ mode: 'broll-full', template: 'depthKeywords' }), false);
  assert.equal(needsDepthCutout({ mode: 'speaker', template: 'cornerNote' }), false);

  const depthPeak = scenePeakTime({
    from: 0, to: 6, mode: 'speaker', template: 'depthKeywords',
    keywords: [{ text: '设计', at: 0.4, litAt: 1.0 }, { text: '上线', at: 1.5, litAt: 3.4 }],
  });
  assert.ok(depthPeak >= 3.6 && depthPeak <= 5.7, `depthKeywords peak (${depthPeak}) should capture latest litAt`);

  const chatPeak = scenePeakTime({
    from: 10, to: 16, mode: 'broll-full', template: 'chatMockup', variant: 'artifact',
    artifact: { title: 'PRD', sections: [{ heading: '目标', focusAt: 12.8 }] },
  });
  assert.ok(chatPeak >= 13.0 && chatPeak <= 15.7, `chatMockup peak (${chatPeak}) should capture active section`);

  const dir = mkdtempSync(join(tmpdir(), 'preview-assets-'));
  try {
    const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=', 'base64');
    writeFileSync(join(dir, 'before.png'), pngBytes);
    writeFileSync(join(dir, 'after.png'), pngBytes);
    const { episode, missing } = resolveSceneAssets({
      scenes: [{
        id: 'W1', from: 0, to: 4, mode: 'broll-full', template: 'chatMockup', variant: 'workbench',
        preview: { image: 'before.png', afterImage: 'after.png', switchAt: 2.0 },
      }],
    }, dir, null);
    assert.deepEqual(missing, []);
    assert.match(episode.scenes[0].preview.image, /^data:image\/png;base64,/);
    assert.match(episode.scenes[0].preview.afterImage, /^data:image\/png;base64,/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('chatMockup and depthKeywords render clean HTML and pass __qaAudit across 16:9, 4:3, and 9:16', async () => {
  const pack = loadTheme('framed-ip');
  const { renderSceneHtml } = await import('../themes/framed-ip/scenes.js');

  const promptBefore = renderSceneHtml({
    id: 'C1', from: 0, to: 5, mode: 'broll-full', template: 'chatMockup', variant: 'prompt',
    prompt: '帮我做一个极简个人网站，先出 PRD 再写页面。',
    highlights: [{ text: '先出 PRD', at: 1.5 }],
  }, 0.8, { orientation: 'landscape', canvas: { width: 1920, height: 1080 }, theme: pack.theme, episode: { palette: 'B1' } });
  const promptAfter = renderSceneHtml({
    id: 'C1', from: 0, to: 5, mode: 'broll-full', template: 'chatMockup', variant: 'prompt',
    prompt: '帮我做一个极简个人网站，先出 PRD 再写页面。',
    highlights: [{ text: '先出 PRD', at: 1.5 }],
  }, 2.4, { orientation: 'landscape', canvas: { width: 1920, height: 1080 }, theme: pack.theme, episode: { palette: 'B1' } });
  assert.match(promptBefore, /--hl-p:0\.000/);
  assert.match(promptAfter, /--hl-p:1\.000/);

  const dkBefore = renderSceneHtml({
    id: 'D1', from: 0, to: 5, mode: 'speaker', template: 'depthKeywords',
    kicker: '三步工作流',
    keywords: [{ text: '设计', side: 'left', at: 0.2, litAt: 2.0 }, { text: '上线', side: 'right', at: 0.6, litAt: 3.2 }],
  }, 1.2, { orientation: 'standard', canvas: { width: 1440, height: 1080 }, theme: pack.theme, episode: { palette: 'B1' } });
  const dkLit = renderSceneHtml({
    id: 'D1', from: 0, to: 5, mode: 'speaker', template: 'depthKeywords',
    kicker: '三步工作流',
    keywords: [{ text: '设计', side: 'left', at: 0.2, litAt: 2.0 }, { text: '上线', side: 'right', at: 0.6, litAt: 3.2 }],
  }, 2.4, { orientation: 'standard', canvas: { width: 1440, height: 1080 }, theme: pack.theme, episode: { palette: 'B1' } });
  assert.doesNotMatch(dkBefore, /fip-dk-word is-lit/);
  assert.match(dkLit, /fip-dk-word is-lit/);

  const { lightModeAtTime } = await import('./subtitles.mjs');
  assert.equal(lightModeAtTime([{ from: 0, to: 4, mode: 'broll-full', template: 'chatMockup', variant: 'prompt' }], 2), true);
  assert.equal(lightModeAtTime([{ from: 0, to: 4, mode: 'broll-full', template: 'chatMockup', variant: 'workbench' }], 2), false);
  assert.equal(lightModeAtTime([{ from: 0, to: 4, mode: 'broll-full', template: 'chatMockup', variant: 'prompt', backdrop: 'blueprint' }], 2), false);

  const scenes = [
    {
      id: 'S01', from: 0, to: 4, mode: 'speaker', template: 'depthKeywords',
      kicker: '核心流程',
      keywords: [
        { text: '需求', side: 'left', at: 0.2, litAt: 0.8, litUntil: 2.2 },
        { text: '上线', side: 'right', at: 0.6, litAt: 2.2 },
      ],
    },
    {
      id: 'S02', from: 4, to: 8, mode: 'broll-full', template: 'chatMockup', variant: 'prompt',
      appLabel: 'AI PROMPT', dateLabel: 'Today', stepBadge: '01 · 意图',
      prompt: '帮我规划一个个人主页：顶部介绍定位，中间放代表作品，底部留联系方式。',
      highlights: [{ text: '顶部介绍定位', at: 4.8 }, { text: '代表作品', at: 5.8 }],
      replyStatus: '已拆解结构', reply: '先生成单页 PRD 文档，确认信息层级后再写代码。', replyAt: 6.2,
    },
    {
      id: 'S03', from: 8, to: 12, mode: 'broll-full', template: 'chatMockup', variant: 'artifact',
      prompt: '把刚才的网站结构写成一份简洁的 PRD 清单',
      artifact: {
        title: 'personal-site-prd.md',
        badge: 'PRD v1',
        sections: [
          { heading: '1. 页面目标', body: '3 秒内看懂你是谁、做过什么代表作品。', focusAt: 8.8 },
          { heading: '2. 视觉风格', body: '孔版群青蓝网格底配奶油印纸卡片。', focusAt: 10.2 },
        ],
      },
    },
    {
      id: 'S04', from: 12, to: 16, mode: 'broll-full', template: 'chatMockup', variant: 'workbench',
      chatTitle: 'AI 工作台', modelLabel: 'AGENT',
      messages: [
        { role: 'user', text: '把作品卡片改成双栏网格，突出标题对比度。', at: 12.2, highlights: [{ text: '双栏网格', at: 12.8 }] },
        { role: 'assistant', text: '已更新样式并刷新右侧实时预览。', at: 13.4 },
      ],
      preview: {
        url: 'localhost:3000/portfolio',
        badge: 'LIVE',
        blocks: [
          { title: '首屏定位区', tag: 'HERO', body: '一句话介绍 + 行动按钮', accent: true },
          { title: '代表作品网格', tag: '2-COL', body: '双栏卡片展示核心项目与成果数据' },
        ],
        callouts: [{ label: '已切双栏', x: 0.72, y: 0.68, at: 13.8 }],
      },
    },
  ];

  for (const orient of ['16:9', '4:3', '9:16']) {
    const dir = mkdtempSync(join(tmpdir(), `p0-qa-${orient.replace(':', 'x')}-`));
    try {
      const epPath = join(dir, 'episode.json');
      writeFileSync(epPath, JSON.stringify({
        title: `P0 QA ${orient}`,
        theme: 'framed-ip',
        palette: 'B1',
        orientation: orient,
        sticker: false,
        avatar: false,
        audio: false,
        duration: 16,
        scenes,
      }));
      const chk = await checkEpisode(epPath, { dryAudio: true });
      assert.deepEqual(chk.errors, [], `${orient} errors: ${JSON.stringify(chk.errors)}`);
      assert.deepEqual(chk.qaIssues, [], `${orient} qaIssues: ${JSON.stringify(chk.qaIssues)}`);
      assert.equal(chk.ok, true, `${orient} checkEpisode must pass`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('depth cutout alignment, rounded mask reachability, cache key, redactions, and short scene peak clamping', async () => {
  const {
    loadTheme,
    resolveThemeLayout,
    resolvePortraitScenePlacement,
    quantizeSegmentFrames,
    buildHorizontalDepthCacheKey,
    buildHorizontalFocusFilterParts,
    buildRedactionFilterParts,
  buildDepthRedactionFilterParts,
    scenePeakTime,
    checkEpisode,
  } = await import('./compose.mjs');
  const { renderSceneHtml } = await import('../themes/framed-ip/scenes.js');

  // 1. Portrait framedWindow preserves radius so rounded-mask + bottomClear branch is reachable
  const pack = loadTheme('framed-ip');
  const { layout } = resolveThemeLayout(pack.theme, 'portrait');
  const place = resolvePortraitScenePlacement(
    { id: 'D1', from: 0, to: 4, mode: 'speaker', template: 'depthKeywords' },
    { episode: {}, themePack: pack, srcW: 1920, srcH: 1080, outW: 1080, outH: 1920, layout }
  );
  assert.equal(place.kind, 'window');
  assert.equal(place.dest.radius, 36, 'default framedWindow radius must survive scaleLayoutRect');

  // 2. Fractional scene cuts quantize cleanly with zero cumulative drift across concat segments
  const q = quantizeSegmentFrames([
    { from: 0.0, to: 0.51, scene: null },
    { from: 0.51, to: 1.02, scene: null },
    { from: 1.02, to: 1.53, scene: null },
    { from: 1.53, to: 2.04, scene: null },
  ], 30);
  assert.deepEqual(q.map(s => [s.startFrame, s.endFrame]), [[0, 15], [15, 31], [31, 46], [46, 61]]);
  assert.equal(q[3].startFrame, 46);
  assert.equal(q[3].qFrom, 46 / 30);

  // 3. Horizontal depth cache key invalidates when focus.crop or zoomInSec changes
  const k1 = buildHorizontalDepthCacheKey({
    videoSig: 'abc123', startFrame: 0, endFrame: 90, outW: 1440, outH: 1080,
    geo: { hasCrop: true, crop: { x: 0, y: 0, w: 960, h: 720 }, dest: { x: 0, y: 0, w: 1440, h: 1080 }, zoomInSec: 0 },
    defaultBg: '0xFFFFFF', cutoutQuality: 'balanced',
  });
  const k2 = buildHorizontalDepthCacheKey({
    videoSig: 'abc123', startFrame: 0, endFrame: 90, outW: 1440, outH: 1080,
    geo: { hasCrop: true, crop: { x: 120, y: 40, w: 960, h: 720 }, dest: { x: 0, y: 0, w: 1440, h: 1080 }, zoomInSec: 0 },
    defaultBg: '0xFFFFFF', cutoutQuality: 'balanced',
  });
  assert.notEqual(k1, k2, 'changing focus.crop must produce a distinct depth cutout cache key');

  // 4. Shared horizontal focus filter supports zoom push-in and redactions preserve alpha via planes=7
  const zoomParts = buildHorizontalFocusFilterParts({
    inLabel: 'dfgraw', outLabel: 'vout', segDur: 3.0, fps: 30, srcW: 1920, srcH: 1080, outW: 1440, outH: 1080,
    geo: { hasCrop: true, crop: { x: 100, y: 50, w: 960, h: 720 }, dest: { x: 0, y: 0, w: 1440, h: 1080 }, zoomInSec: 0.4 },
    defaultBg: '0xFFFFFF', idPrefix: 'dfgz_', outputFormat: null,
  });
  const zoomGraph = zoomParts.join(';');
  assert.ok(zoomGraph.includes('eval=frame') && zoomGraph.includes('concat=n=2:v=1:a=0[vout]'));
  const redRes = buildDepthRedactionFilterParts('2:v', [{ x: 100, y: 120, w: 200, h: 80, blur: 16 }], 'hdfgr0');
  assert.ok(redRes.parts.some(p => p.includes('gblur=sigma=16:planes=7')), 'depth cutout redaction must blur RGB planes only');

  // 5. Short scenes stay strictly inside [from, to] in scenePeakTime
  const shortT = scenePeakTime({
    from: 10.0, to: 10.2, template: 'depthKeywords',
    keywords: [{ text: '快切', side: 'left', at: 10.02, litAt: 10.10 }],
  });
  assert.ok(shortT >= 10.0 && shortT <= 10.2, `expected shortT in [10.0, 10.2], got ${shortT}`);

  // 6. Portrait workbench preserves opening prompt and hides future messages until their cues
  const wbScene = {
    id: 'WB3', from: 10, to: 16, mode: 'broll-full', template: 'chatMockup', variant: 'workbench',
    messages: [
      { role: 'user', text: 'FIRST_PROMPT_MSG', at: 10.1 },
      { role: 'assistant', text: 'SECOND_REPLY_MSG', at: 12.0 },
      { role: 'user', text: 'THIRD_FOLLOWUP_MSG', at: 14.0 },
    ],
    preview: { blocks: [{ title: '区块', body: '内容' }] },
  };
  const wbEarly = renderSceneHtml(wbScene, 10.8, { orientation: 'portrait', canvas: { width: 1080, height: 1920 }, theme: pack.theme, episode: { palette: 'B1' } });
  assert.match(wbEarly, /FIRST_PROMPT_MSG/);
  assert.doesNotMatch(wbEarly, /SECOND_REPLY_MSG/);
  assert.doesNotMatch(wbEarly, /THIRD_FOLLOWUP_MSG/);
  const wbLate = renderSceneHtml(wbScene, 14.5, { orientation: 'portrait', canvas: { width: 1080, height: 1920 }, theme: pack.theme, episode: { palette: 'B1' } });
  assert.doesNotMatch(wbLate, /FIRST_PROMPT_MSG/);
  assert.match(wbLate, /SECOND_REPLY_MSG/);
  assert.match(wbLate, /THIRD_FOLLOWUP_MSG/);

  // 7. __qaAudit contrast check: B1 prompt with *emphasis* + Y1 prompt with backdrop="blueprint"
  const dir = mkdtempSync(join(tmpdir(), 'p0-contrast-qa-'));
  try {
    const epB1 = join(dir, 'b1.json');
    writeFileSync(epB1, JSON.stringify({
      title: 'B1 Emphasis QA', theme: 'framed-ip', palette: 'B1', orientation: '4:3',
      sticker: false, avatar: false, audio: false, duration: 4,
      scenes: [{
        id: 'P1', from: 0, to: 4, mode: 'broll-full', template: 'chatMockup', variant: 'prompt',
        appLabel: 'AI PROMPT', dateLabel: 'Today',
        prompt: '先用 *核心结构* 写清楚网站目标，再进入开发。',
        reply: '好的，先输出结构清单。', replyAt: 1.5,
      }],
    }));
    const chkB1 = await checkEpisode(epB1, { dryAudio: true });
    assert.deepEqual(chkB1.qaIssues, [], `B1 emphasis qaIssues: ${JSON.stringify(chkB1.qaIssues)}`);

    const epY1Bp = join(dir, 'y1bp.json');
    writeFileSync(epY1Bp, JSON.stringify({
      title: 'Y1 Blueprint QA', theme: 'framed-ip', palette: 'mustard-cobalt', orientation: '4:3',
      sticker: false, avatar: false, audio: false, duration: 4,
      scenes: [{
        id: 'P2', from: 0, to: 4, mode: 'broll-full', template: 'chatMockup', variant: 'prompt',
        backdrop: 'blueprint', appLabel: 'AI PROMPT', dateLabel: 'Today',
        prompt: '使用 *深蓝网格底* 保持日期文字和气泡的高对比度。',
        reply: '已切换到孔版群青蓝底。', replyAt: 1.5,
      }],
    }));
    const chkY1Bp = await checkEpisode(epY1Bp, { dryAudio: true });
    assert.deepEqual(chkY1Bp.qaIssues, [], `Y1 blueprint qaIssues: ${JSON.stringify(chkY1Bp.qaIssues)}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('framed-ip screenFocus renders chapter bar, spotlight, slip with sticker, and clean highlight text', async () => {
  const pack = loadTheme('framed-ip');
  const { renderSceneHtml } = await import('../themes/framed-ip/scenes.js');
  assert.ok(typeof renderSceneHtml === 'function');
  const focusScene = {
    id: 'SF1',
    from: 10,
    to: 25,
    mode: 'screen-focus',
    template: 'screenFocus',
    tag: '#01 FOCUS',
    tagTone: 'accent',
    title: 'Zoom into *real input* with `GitHub Issue`',
    slip: {
      kicker: 'PROMPT',
      kickerTone: 'accent',
      title: 'Speak plainly to AI',
      desc: 'No manual web forms needed.',
      stamp: 'ZERO FORM',
      sticker: 'assets/demo-sticker.png',
    },
  };
  const html = renderSceneHtml(focusScene, 14, {
    orientation: 'landscape',
    canvas: { width: 1920, height: 1080 },
    theme: pack.theme,
    episode: { palette: 'B1' },
    layout: { cameraPip: { x: 1552, y: 22, w: 336, h: 186 } },
    focusGeometry: {
      spotlight: { x: 200, y: 500, w: 900, h: 220, radius: 12, dimOpacity: 0.12 },
    },
  });
  assert.match(html, /fip-ls-chap/);
  assert.match(html, /fip-ls-spot/);
  assert.match(html, /fip-ls-slip/);
  assert.match(html, /fip-ls-slip-sticker/);
  assert.match(html, /ZERO FORM/);

  // Verify *accent* overlapping with highlights never leaks literal asterisks
  const wbHtml = renderSceneHtml({
    id: 'WB1',
    from: 0,
    to: 10,
    mode: 'broll-full',
    template: 'chatMockup',
    variant: 'workbench',
    backdrop: 'blueprint',
    messages: [{
      role: 'user',
      text: 'Use *GitHub Issue* as an external memory.',
      at: 0.2,
      highlights: [{ text: 'GitHub Issue', at: 0.5 }],
    }],
    preview: { blocks: [{ title: 'Note', body: 'Clean text' }] },
  }, 3, {
    orientation: 'landscape',
    canvas: { width: 1920, height: 1080 },
    theme: pack.theme,
    episode: { palette: 'B1' },
  });
  assert.doesNotMatch(wbHtml, /\*GitHub Issue\*/);
  assert.doesNotMatch(wbHtml, /\*<span/);
  assert.match(wbHtml, /GitHub Issue/);
});

test('framed-ip supports warm-butter (F4) palette and visualFlow pure-visual B-roll template', async () => {
  const pack = loadTheme('framed-ip');
  const { resolvePalette, renderSceneHtml } = await import('../themes/framed-ip/scenes.js');
  for (const key of ['warm-butter', 'F4', 'f4', 'butter-grid']) {
    const pal = resolvePalette(key, pack.theme);
    assert.equal(pal.code, 'F4');
    assert.equal(pal.bg, '#F3DFAC');
    assert.equal(pal.fillHex, '#2B5EA8');
  }

  const html = renderSceneHtml({
    id: 'VF1',
    from: 10,
    to: 20,
    mode: 'broll-full',
    template: 'visualFlow',
    tag: '04 / HABIT',
    title: 'Three essentials',
    connectors: ['→', '→'],
    items: [
      { image: 'assets/a.png', num: '01', label: 'Current state', at: 10.5 },
      { image: 'assets/b.png', num: '02', label: 'Expected outcome', at: 11.5 },
      { image: 'assets/c.png', num: '03', label: 'Acceptance check', tone: 'accent', at: 12.5 },
    ],
  }, 15, {
    orientation: 'landscape',
    canvas: { width: 1920, height: 1080 },
    theme: pack.theme,
    episode: { palette: 'F4' },
  });
  assert.match(html, /fip-vf-stage/);
  assert.match(html, /#F3DFAC/);
  assert.match(html, /fip-vf-stk/);
  assert.match(html, /Current state/);
  assert.match(html, /Acceptance check/);
  assert.match(html, /fip-vf-conn/);
});

test('redactions default to seamless feathered soft-blur (no HTML box) and work on uncropped screen-focus', async () => {
  const geo = resolveFocusGeometry({
    id: 'R1',
    mode: 'screen-focus',
    focus: { crop: [510, 1200, 1815, 750], bg: '#F5EFE0' },
    redactions: [
      { x: 1550, y: 1205, w: 775, h: 135 },
      { x: 595, y: 1235, w: 845, h: 115, style: 'frost' },
      { x: 600, y: 1240, w: 300, h: 60, label: 'Hidden' },
    ],
  }, { srcW: 3024, srcH: 1964, outW: 1920, outH: 1080, hasCameraPip: true });

  assert.equal(geo.redactions.length, 3);
  assert.equal(geo.redactions[0].style, 'soft-blur');
  assert.equal(geo.redactions[0].blur, 18);
  assert.equal(geo.redactions[0].feather, 10);
  assert.equal(geo.redactions[1].style, 'frost');
  assert.equal(geo.redactions[2].style, 'pill');

  // Feathered filtergraph uses gblur + boxblur alpha mask + alphamerge
  const res = buildRedactionFilterParts('sfoc0', [geo.redactions[0]], 'sr0', { frameW: 1920, frameH: 1080 });
  assert.equal(res.parts.length, 1);
  assert.match(res.parts[0], /gblur=sigma=18/);
  assert.match(res.parts[0], /boxblur=\d+:2/);
  assert.match(res.parts[0], /alphamerge/);
  assert.equal(res.outLabel, 'sr0_r0');

  // Uncropped screen-focus scene still runs redactions in buildLandscapeFilterParts
  const uncroppedGeo = resolveFocusGeometry({
    id: 'R_FULL',
    mode: 'screen-focus',
    redactions: [{ x: 100, y: 100, w: 400, h: 120 }],
  }, { srcW: 1920, srcH: 1080, outW: 1920, outH: 1080, hasCameraPip: false });
  assert.equal(uncroppedGeo.hasCrop, false);
  const { baseParts } = buildLandscapeFilterParts({
    episode: { scenes: [{ id: 'R_FULL', from: 0, to: 5, mode: 'screen-focus', redactions: [{ x: 100, y: 100, w: 400, h: 120 }] }] },
    dur: 5,
    fps: 30,
    srcW: 1920,
    srcH: 1080,
    outW: 1920,
    outH: 1080,
    layout: {},
    palette: {},
    focusGeometries: { R_FULL: uncroppedGeo },
    camPip: null,
  });
  assert.ok(baseParts.some(p => p.includes('alphamerge')), 'uncropped scene should apply feathered redaction');

  // screenFocus HTML omits .fip-ls-redact for default soft-blur, renders .is-frost and labeled pill
  const pack = loadTheme('framed-ip');
  const { renderSceneHtml } = await import('../themes/framed-ip/scenes.js');
  const htmlSoftOnly = renderSceneHtml({
    id: 'R1',
    from: 0,
    to: 5,
    mode: 'screen-focus',
    template: 'screenFocus',
  }, 2, {
    orientation: 'landscape',
    canvas: { width: 1920, height: 1080 },
    theme: pack.theme,
    episode: { palette: 'F4' },
    focusGeometry: { ...geo, redactions: [geo.redactions[0]] },
  });
  assert.doesNotMatch(htmlSoftOnly, /fip-ls-redact/);

  const htmlMixed = renderSceneHtml({
    id: 'R1',
    from: 0,
    to: 5,
    mode: 'screen-focus',
    template: 'screenFocus',
  }, 2, {
    orientation: 'landscape',
    canvas: { width: 1920, height: 1080 },
    theme: pack.theme,
    episode: { palette: 'F4' },
    focusGeometry: geo,
  });
  assert.match(htmlMixed, /fip-ls-redact is-frost/);
  assert.match(htmlMixed, /fip-ls-redact-label">Hidden</);
});

test('validateEpisode warns when zoomed focus.crop overlaps cameraPip.source', () => {
  const val = validateEpisode({
    orientation: 'landscape',
    video: 'demo.mp4',
    sticker: false,
    avatar: false,
    cameraPip: { source: [2388, 1625, 561, 311] },
    scenes: [
      { id: 'S1', from: 0, to: 10, mode: 'screen-focus', focus: { crop: [510, 1200, 1900, 750] } },
    ],
  }, { width: 3024, height: 1964, duration: 10 });
  assert.equal(val.errors.length, 0);
  assert.ok(val.warnings.some(w => w.includes('overlaps cameraPip.source')), 'expected cameraPip overlap warning');
});


test('resolveSplitStageGeometry supports balanced and screen-heavy portrait ratios', () => {
  const pack = loadTheme('framed-ip');
  const layout = pack.theme.orientations.portrait.layout;
  const bal = resolveSplitStageGeometry({ template: 'splitStage', clip: { src: 'screen.mov' } }, layout);
  assert.equal(bal.ratio, 'balanced');
  assert.equal(bal.upper.w, 912);
  assert.equal(bal.mediaRect.w, 912);
  assert.equal(bal.mediaRect.h, 550 - 62);
  assert.equal(bal.lower.h, 614);

  const heavy = resolveSplitStageGeometry({ template: 'splitStage', ratio: 'screen-heavy', clip: { src: 'screen.mov' } }, layout);
  assert.equal(heavy.ratio, 'screen-heavy');
  assert.equal(heavy.upper.w, 1008);
  assert.equal(heavy.mediaRect.w, 1008);
  assert.equal(heavy.mediaRect.h, 664 - 62);
  assert.equal(heavy.lower.h, 510);
});

test('interpolateClipCrop eases smoothly and clamps to clip bounds', () => {
  const clip = { src: 'screen.mov', crop: [100, 200, 1200, 800], cropTo: [400, 500, 800, 500] };
  const start = interpolateClipCrop(clip, 0, 3024, 1964);
  const mid = interpolateClipCrop(clip, 0.5, 3024, 1964);
  const end = interpolateClipCrop(clip, 1, 3024, 1964);
  assert.deepEqual(start, { x: 100, y: 200, w: 1200, h: 800 });
  assert.deepEqual(mid, { x: 250, y: 350, w: 1000, h: 650 });
  assert.deepEqual(end, { x: 400, y: 500, w: 800, h: 500 });
});

test('buildPortraitClipFilterParts generates pan, zoom+pan, and redaction chains', () => {
  const panParts = buildPortraitClipFilterParts({
    inLabel: '2:v',
    outLabel: 'clip_out',
    clip: { src: 'screen.mov', from: 3, to: 10, speed: 1.2, crop: [1400, 100, 1500, 900], cropTo: [1400, 400, 1500, 900] },
    clipW: 3024,
    clipH: 1964,
    segDur: 6,
    fps: 30,
    destW: 1008,
    destH: 602,
    idPrefix: 'tpan_',
  });
  assert.ok(panParts.some(p => p.includes("crop=w=1500:h=900:x='") && p.includes('scale=1008:602')), 'expected pure pan crop+scale');

  const zoomParts = buildPortraitClipFilterParts({
    inLabel: '2:v',
    outLabel: 'clip_out',
    clip: {
      src: 'screen.mov',
      from: 1,
      to: 5,
      crop: [600, 400, 1600, 960],
      cropTo: [800, 600, 1000, 600],
      redactions: [{ x: 0.05, y: 0.7, w: 0.4, h: 0.15, style: 'soft-blur' }],
    },
    clipW: 3024,
    clipH: 1964,
    segDur: 4,
    fps: 30,
    destW: 1008,
    destH: 602,
    idPrefix: 'tzoom_',
  });
  assert.ok(zoomParts.some(p => p.includes('eval=frame') && p.includes('crop=w=1008:h=602')), 'expected dynamic scale+crop');
  assert.ok(zoomParts.some(p => p.includes('gblur=sigma=')), 'expected feathered soft-blur redaction');
});

test('portrait splitStage clip renders transparent viewport, bezel hole, and timed annotations', async () => {
  const pack = loadTheme('framed-ip');
  const { renderSceneHtml, renderFrameChromeHtml } = await import('../themes/framed-ip/scenes.js');
  const scene = {
    id: 'SC1',
    from: 10,
    to: 18,
    mode: 'speaker',
    template: 'splitStage',
    ratio: 'screen-heavy',
    title: 'DeepSeek Harness',
    badge: 'Live',
    clip: { src: 'screen.mov', from: 3, to: 11 },
    clipAnnotations: [
      { type: 'scanRow', y: 0.25, h: 0.1, from: 11, to: 14, label: 'Step 1', tone: 'cobalt' },
      { type: 'spotlight', x: 0.1, y: 0.4, w: 0.6, h: 0.25, from: 13, to: 17, label: 'Blocked', tone: 'accent' },
      { type: 'callout', x: 0.5, y: 0.8, from: 12, to: 16, label: 'Notice', tone: 'gold' },
    ],
  };
  const ctx = {
    orientation: 'portrait',
    canvas: { width: 1080, height: 1920 },
    layout: pack.theme.orientations.portrait.layout,
    theme: pack.theme,
    episode: { palette: 'F4', title: 'Demo' },
    duration: 30,
  };
  const chrome = renderFrameChromeHtml(scene, 13.5, ctx);
  assert.match(chrome, /x="36" y="128" width="1008" height="664"/, 'chrome bezel mask must cut out upper clip viewport');
  const html = renderSceneHtml(scene, 13.5, ctx);
  assert.match(html, /fip-split-upper is-clip/);
  assert.match(html, /fip-clip-scan/);
  assert.match(html, /fip-clip-spot/);
  assert.match(html, /fip-clip-callout/);
});

test('validateEpisode validates splitStage ratio, clip, and clipAnnotations', () => {
  const bad = validateEpisode({
    orientation: 'portrait',
    video: 'talk.mp4',
    sticker: false,
    avatar: false,
    scenes: [
      {
        id: 'S1', from: 0, to: 5, mode: 'speaker', template: 'splitStage',
        ratio: 'wide',
        clip: { src: '' },
        clipAnnotations: [{ type: 'unknown' }],
      },
    ],
  }, { width: 1080, height: 1920, duration: 10 });
  assert.ok(bad.errors.some(e => e.includes('invalid splitStage ratio')));
  assert.ok(bad.errors.some(e => e.includes('clip requires a non-empty src')));
  assert.ok(bad.errors.some(e => e.includes('clipAnnotations[0] invalid type')));
});

test('portrait splitStage fallback biases crop upward for head framing and visualFlow clears stickers', async () => {
  const { resolvePortraitScenePlacement } = await import('./compose.mjs');
  const { subtitleYRatioForCue } = await import('./subtitles.mjs');
  const placed = resolvePortraitScenePlacement(
    { id: 's', from: 0, to: 5, mode: 'speaker', template: 'splitStage', ratio: 'screen-heavy' },
    { srcW: 1080, srcH: 1920, outW: 1080, outH: 1920, layout: {}, isFramedIp: true, autoReframe: false },
  );
  // Center crop would place y at (1920 - 604) / 2 = 658; upper-third bias places y around 447
  assert.ok(placed.crop.y < 520, `expected upper-third speaker y < 520, got ${placed.crop.y}`);
  const vfY = subtitleYRatioForCue(
    [{ id: 'vf', from: 10, to: 20, mode: 'broll-full', template: 'visualFlow' }],
    { start: 12, end: 14, text: '测试' },
    0.635,
  );
  assert.ok(vfY >= 0.78, `expected visualFlow portrait subtitle yRatio >= 0.78, got ${vfY}`);
});

test('framed-ip supports annotated still splitStage, gridStack per-item timing, and tiltAside headline auto-fit', async () => {
  const { renderSceneHtml, renderFrameChromeHtml } = await import('../themes/framed-ip/scenes.js');
  const pack = loadTheme('framed-ip');
  const ctx = {
    orientation: 'portrait',
    canvas: { width: 1080, height: 1920 },
    layout: pack.theme.orientations.portrait.layout,
    theme: pack.theme,
    episode: { palette: 'F4', title: 'Demo' },
    duration: 30,
  };

  const stillScene = {
    id: 'S_still',
    from: 10,
    to: 20,
    mode: 'speaker',
    template: 'splitStage',
    ratio: 'screen-heavy',
    badge: 'UI Check',
    image: 'assets/ui_crop.png',
    clipAnnotations: [
      { type: 'spotlight', from: 11, to: 15, x: 0.05, y: 0.4, w: 0.9, h: 0.13, label: 'Exact Box', labelPos: 'below' },
      { type: 'callout', from: 15.5, to: 19, x: 0.7, y: 0.2, text: 'Fallback Text Field' },
    ],
  };
  const chrome = renderFrameChromeHtml(stillScene, 12.5, ctx);
  assert.doesNotMatch(chrome, /x="36" y="128" width="1008" height="664"/, 'still splitStage renders image on top without punching a video clip hole');
  const htmlMid = renderSceneHtml(stillScene, 12.5, ctx);
  assert.match(htmlMid, /fip-split-upper is-still-stage/);
  assert.match(htmlMid, /fip-split-still-img/);
  assert.match(htmlMid, /pos-below/);
  const htmlLate = renderSceneHtml(stillScene, 17.0, ctx);
  assert.match(htmlLate, /Fallback Text Field/);

  const gridScene = {
    id: 'S_grid',
    from: 0,
    to: 12,
    mode: 'broll-full',
    template: 'gridStack',
    title: 'Three Steps',
    items: [
      { icon: 'play', label: 'First', at: 0.5 },
      { icon: 'wrench', label: 'Second', at: 5.0 },
    ],
  };
  const gridEarly = renderSceneHtml(gridScene, 2.0, ctx);
  assert.match(gridEarly, /First/);
  assert.match(gridEarly, /opacity:0[^.]/, 'second item with at=5.0 must stay hidden at t=2.0');

  const tiltLong = {
    id: 'S_tilt',
    from: 20,
    to: 25,
    mode: 'speaker',
    template: 'tiltAside',
    topText: '超长单行标题自动缩放避免换行压头',
    bottomText: '底部要点',
  };
  const tiltHtml = renderSceneHtml(tiltLong, 22.0, ctx);
  const sizeMatch = tiltHtml.match(/fip-top-headline[^>]*font-size:(\d+)px/);
  assert.ok(sizeMatch && Number(sizeMatch[1]) < 96, `long tiltAside topText should shrink below 96px, got ${sizeMatch?.[1]}`);
});

test('detectCameraPipEdgeBleed catches bright desktop edge and corner bleed while passing clean webcam frames', () => {
  const w = 160, h = 90;
  const makeDark = () => {
    const buf = Buffer.alloc(w * h * 3);
    for (let i = 0; i < w * h; i++) {
      buf[i * 3] = 52; buf[i * 3 + 1] = 56; buf[i * 3 + 2] = 62;
    }
    return buf;
  };
  const setPx = (buf, x, y, r, g, b) => {
    const i = (y * w + x) * 3;
    buf[i] = r; buf[i + 1] = g; buf[i + 2] = b;
  };
  const rClean = detectCameraPipEdgeBleed(makeDark(), w, h, { radius: 10 });
  assert.equal(rClean.ok, true);
  assert.deepEqual(rClean.edges, []);
  assert.deepEqual(rClean.corners, []);

  const edgeBleed = makeDark();
  for (let y = 0; y < h; y++) for (let x = w - 12; x < w; x++) setPx(edgeBleed, x, y, 250, 250, 250);
  for (let y = h - 6; y < h; y++) for (let x = 0; x < w; x++) setPx(edgeBleed, x, y, 248, 248, 248);
  const rEdge = detectCameraPipEdgeBleed(edgeBleed, w, h, { radius: 10 });
  assert.equal(rEdge.ok, false);
  assert.ok(rEdge.edges.includes('right'));
  assert.ok(rEdge.edges.includes('bottom'));

  const cornerBleed = makeDark();
  for (let y = 0; y < 16; y++) for (let x = w - 16; x < w; x++) setPx(cornerBleed, x, y, 252, 252, 252);
  const rCorner = detectCameraPipEdgeBleed(cornerBleed, w, h, { radius: 10 });
  assert.equal(rCorner.ok, false);
  assert.ok(rCorner.corners.includes('top-right'));
});

test('calm editorial corner-bracket spotlight: metadata passthrough, adaptive theme, callout tag, and pre-cue purity', async () => {
  const pack = loadTheme('framed-ip');
  const { layout } = resolveThemeLayout(pack.theme, 'landscape');
  const { renderSceneHtml } = await import('../themes/framed-ip/scenes.js');

  const geo = resolveFocusGeometry({
    id: 'SF_ED',
    from: 0,
    to: 10,
    mode: 'screen-focus',
    focus: { crop: [500, 300, 1400, 900] },
    spotlight: { rect: [600, 420, 400, 180], theme: 'dark', label: '核心按钮', at: 1.5, dimOpacity: 0.14 },
  }, { srcW: 3024, srcH: 1964, outW: 1920, outH: 1080, layout, hasCameraPip: true });

  assert.equal(geo.bg, '#F8F4E8');
  assert.equal(geo.spotlight.theme, 'dark');
  assert.equal(geo.spotlight.label, '核心按钮');
  assert.equal(geo.spotlight.at, 1.5);

  const html = renderSceneHtml({
    id: 'SF_ED',
    from: 0,
    to: 10,
    mode: 'screen-focus',
    template: 'screenFocus',
    tag: '01 / 实操',
    title: '克制聚焦示例',
  }, 2.2, {
    orientation: 'landscape',
    canvas: { width: 1920, height: 1080 },
    theme: pack.theme,
    episode: { palette: 'B1' },
    focusGeometry: geo,
  });

  assert.match(html, /fip-ls-win-frame/);
  assert.match(html, /fip-ls-spot-brackets/);
  assert.match(html, /#F5B82E/);
  assert.match(html, /fip-ls-spot-tag is-dark/);
  assert.match(html, /核心按钮/);

  // Before spotlight.at, zero spotlight box should be rendered (100% pure screen brightness)
  const htmlBefore = renderSceneHtml({
    id: 'SF_ED',
    from: 0,
    to: 10,
    mode: 'screen-focus',
    template: 'screenFocus',
  }, 0.5, {
    orientation: 'landscape',
    canvas: { width: 1920, height: 1080 },
    theme: pack.theme,
    episode: { palette: 'B1' },
    focusGeometry: geo,
  });
  assert.doesNotMatch(htmlBefore, /fip-ls-spot-brackets/);
});


test('resolveVideoEncodeArgs defaults to resolution-scaled VBV ABR with 1s GOP and supports explicit overrides', () => {
  const def1080 = resolveVideoEncodeArgs({}, { width: 1920, height: 1080, fps: 30 });
  assert.deepEqual(def1080, [
    '-c:v', 'libx264',
    '-b:v', '10000k',
    '-maxrate', '16000k',
    '-bufsize', '20000k',
    '-preset', 'medium',
    '-profile:v', 'high',
    '-g', '30',
    '-keyint_min', '30',
    '-pix_fmt', 'yuv420p',
  ]);

  // Portrait 1080x1920 has identical pixel area -> 10000k
  const portrait1080 = resolveVideoEncodeArgs({}, { width: 1080, height: 1920, fps: 30 });
  assert.equal(portrait1080[portrait1080.indexOf('-b:v') + 1], '10000k');

  // 720p scales down proportionally (~4400k), clamped >= 1500k
  const hd720 = resolveVideoEncodeArgs({}, { width: 1280, height: 720, fps: 60 });
  assert.equal(hd720[hd720.indexOf('-b:v') + 1], '4400k');
  assert.equal(hd720[hd720.indexOf('-g') + 1], '60');
  assert.equal(hd720[hd720.indexOf('-keyint_min') + 1], '60');

  // Small test frames clamp to >= 1500k
  const tiny = resolveVideoEncodeArgs({}, { width: 320, height: 180, fps: 24 });
  assert.equal(tiny[tiny.indexOf('-b:v') + 1], '1500k');

  // Explicit CRF override
  const crfMode = resolveVideoEncodeArgs({ videoEncode: { mode: 'crf', crf: 16, preset: 'slow', gop: 48 } }, { width: 1920, height: 1080, fps: 24 });
  assert.deepEqual(crfMode, [
    '-c:v', 'libx264',
    '-crf', '16',
    '-preset', 'slow',
    '-profile:v', 'high',
    '-g', '48',
    '-keyint_min', '48',
    '-pix_fmt', 'yuv420p',
  ]);

  // Explicit ABR override
  const abrCustom = resolveVideoEncodeArgs({ videoEncode: { bitrateKbps: 12000, maxrateKbps: 18000, bufsizeKbps: 24000, preset: 'fast' } });
  assert.equal(abrCustom[abrCustom.indexOf('-b:v') + 1], '12000k');
  assert.equal(abrCustom[abrCustom.indexOf('-maxrate') + 1], '18000k');
  assert.equal(abrCustom[abrCustom.indexOf('-bufsize') + 1], '24000k');
  assert.equal(abrCustom[abrCustom.indexOf('-preset') + 1], 'fast');

  // validateEpisode catches invalid videoEncode fields
  const bad = validateEpisode({ title: 'Bad Encode', videoEncode: { mode: 'vbr', crf: 99, bitrateKbps: 100 }, scenes: [{ id: 'S1', from: 0, to: 5, mode: 'speaker' }] });
  assert.ok(bad.errors.some(e => e.includes('videoEncode.mode')));
  assert.ok(bad.errors.some(e => e.includes('videoEncode.crf')));
  assert.ok(bad.errors.some(e => e.includes('videoEncode.bitrateKbps')));
});

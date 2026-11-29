import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { openingReview, requireOpeningApproval } from './opening-qa.mjs';

import { loadTheme, validateEpisode, scenePeakTime, checkEpisode, buildEpisodeProject, buildContactSheet, renderEpisode } from './compose.mjs';

const opening = {
  titlePlate: { episode: 'EP05', title: '怎样退回改动前的版本？' },
  keyPoints: [{ text: '改前备份项目文件夹' }, { text: '改崩直接换回旧版' }],
  card: { theme: 'warm-grid', template: 'floatVisual', from: 0, to: 3, faceCoverSec: 1.5 },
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
  for (const change of [{ template: 'gridNote' }, { theme: 'editorial-zine' }, { from: 2, to: 1 }, { from: 2, to: 6.5 }, { faceCoverSec: 2.1 }]) {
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
      theme: 'warm-grid',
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
      card: { theme: 'warm-grid', template: 'floatVisual', from: 3.2, to: 5.6, faceCoverSec: 1.2 },
    };
    const ep = {
      title: opening.titlePlate.title,
      theme: 'warm-grid',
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
    assert.ok(f1[12 * 10 + 5] < 20);

    // At card midpoint (4.4s): titlePlate has left, takeaway card IS visible above subtitle zone
    const fCard = execFileSync('ffmpeg', ['-v', 'error', '-i', review.frames[2], '-vf', 'scale=10:20', '-pix_fmt', 'gray', '-f', 'rawvideo', '-']);
    assert.ok(fCard[1 * 10 + 2] < 20);
    assert.ok(fCard[12 * 10 + 5] > 140);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('CLI captures composite preview frames before author approval and leaves the film unrendered', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'opening-cli-'));
  try {
    const cli = fileURLToPath(new URL('./compose.mjs', import.meta.url));
    const run = (...args) => execFileSync(process.execPath, [cli, 'episode.json', ...args], { cwd: dir, encoding: 'utf8' });
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=108x192:r=10:d=3', join(dir, 'talk.mp4')]);
    const ep = { title: opening.titlePlate.title, video: 'talk.mp4', scenes: [{ ...firstScene, to: 3, opening }] };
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
      assert.ok(frame[12 * 10 + 5] > 140);
      assert.ok(frame[15 * 10 + 5] < 20);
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
    const ep = { title: opening.titlePlate.title, video: 'talk.mp4', scenes: [
      { ...firstScene, to: 1.5, opening: { ...opening, card: { ...opening.card, to: 1.5, faceCoverSec: 0 } } },
      { id: 'next', from: 1.5, to: 3, mode: 'speaker' },
    ] };
    const path = join(dir, 'episode.json');
    writeFileSync(path, JSON.stringify(ep));
    await buildContactSheet(path);
    const pixels = execFileSync('ffmpeg', ['-v', 'error', '-i', join(dir, 'opening-3s.png'), '-vf', 'scale=10:20', '-pix_fmt', 'gray', '-f', 'rawvideo', '-']);
    assert.ok(pixels[1 * 10 + 2] > 85);
    assert.ok(pixels[12 * 10 + 5] < 20);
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

test('loadTheme loads editorial-zine with SIL OFL fonts and A1 warm paper tokens', () => {
  const pack = loadTheme('editorial-zine');
  assert.equal(pack.theme.id, 'editorial-zine');
  assert.equal(pack.theme.palette.paper, '#EFEAE0');
  assert.equal(pack.theme.palette.accent, '#B53B27');
  assert.match(pack.theme.fonts.display, /LXGW Marker Gothic/);
  assert.match(pack.theme.fonts.subnote, /LXGW Marker Gothic/);
  assert.doesNotMatch(pack.theme.fonts.subnote, /Kaiti|WenKai/i);
  assert.equal(pack.theme.fonts.licenses['LXGW Marker Gothic'], 'SIL OFL 1.1');
});

test('validateEpisode catches overlapping scenes, missing pip side, and high B-roll ratio', () => {
  const bad = validateEpisode({
    scenes: [
      { id: 's1', from: 0, to: 10, mode: 'broll-pip', template: 'versusCard' },
      { id: 's2', from: 8, to: 15, mode: 'broll-full', template: 'treeFile' },
    ],
  }, { duration: 15 });
  assert.ok(bad.errors.some(e => e.includes('requires pip')));
  assert.ok(bad.errors.some(e => e.includes('overlaps')));
  assert.ok(bad.warnings.some(w => w.includes('B-roll covers')));
});

test('scenePeakTime picks post-cue settled state within scene bounds', () => {
  const t = scenePeakTime({ from: 20, to: 30, cues: { strikeAt: 22.5, revealAt: 26.2 } });
  assert.ok(t >= 26.5 && t <= 29.5, `unexpected peak time ${t}`);
});

test('checkEpisode passes DOM QA across all editorial-zine templates', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-cut-qa-'));
  try {
    const ep = {
      title: 'QA Smoke',
      theme: 'editorial-zine',
      scenes: [
        { id: 'S01', from: 0, to: 6, mode: 'speaker', template: 'openingTag', showFrom: 1, showTo: 5, tag: 'EP01', title: '给 AI 立规矩', subnote: '别只在聊天框里说' },
        { id: 'S02', from: 6, to: 14, mode: 'broll-pip', pip: 'left', template: 'versusCard', tag: '问题在哪', title: '不是记性差', subnote: '而是把规矩放错了地方', wrongText: 'AI 记性差', rightText: '长期规矩说进了临时框', stamp: '核心真相' },
        { id: 'S03', from: 14, to: 20, mode: 'chapter-lead', template: 'chapterLead', showFrom: 15, showTo: 19.5, tag: '#1', title: '分清两种情况' },
        { id: 'S04', from: 20, to: 28, mode: 'broll-pip', pip: 'left', template: 'chatDemo', tag: '#1 聊天框', title: '一次性任务', prompt: '给首页按钮换个颜色', note: '适合临时需求，干完就翻篇', stamp: '一次性' },
        { id: 'S05', from: 28, to: 36, mode: 'broll-pip', pip: 'right', template: 'ruleSlip', tag: '#2 规则文件', title: '长期红线', rules: [{ badge: '范围', text: '收款相关逻辑' }, { badge: '红线', text: '未经允许，不许动', alert: true }], stamp: '必须先问' },
        { id: 'S06', from: 36, to: 46, mode: 'broll-pip', pip: 'left', template: 'compareFlow', tag: '机制对比', title: '差在哪？', left: { badge: '临时对话', title: '上个窗口', steps: ['换对话就断', '看不到旧规矩'] }, right: { badge: '规则文件', title: '项目根目录', steps: ['开新对话先读', '规矩持续生效'] } },
        { id: 'S07', from: 46, to: 56, mode: 'broll-full', template: 'treeFile', tag: '#3 写在哪', title: '放在最外层', tree: [{ text: '📁 my-project/' }, { text: '  ├── src/' }, { text: '  └── AGENTS.md', highlight: true, note: '放这里' }], quote: '要改收款相关的代码，请先问我。' },
        { id: 'S08', from: 56, to: 64, mode: 'broll-full', template: 'checkVsCross', tag: '注意文件名', title: '文件名必须照写', goodTitle: 'AGENTS.md', goodDesc: '`WorkBuddy` 开工自动读取', badTitle: '规则.md', badDesc: '随便起名默认不会读', stamp: '不会自动读' },
        { id: 'S09', from: 64, to: 74, mode: 'broll-pip', pip: 'left', template: 'verifyChat', tag: '#4 测一下', title: '开空白对话验证', prompt: '这个项目里有哪些地方不能碰？', goodText: '答得出 → 规矩生效', badText: '答不出 → 查文件名或位置' },
        { id: 'S10', from: 74, to: 82, mode: 'speaker', template: 'closingTag', showFrom: 76, showTo: 81, tag: '总结', title: '常说的话 → 挪进 AGENTS.md' },
      ],
    };
    const epPath = join(dir, 'episode.json');
    // Keep the old template fixture after the opening points card.
    ep.scenes[0].from = 3;
    ep.scenes.unshift({ ...firstScene, to: 3, opening: { ...opening, titlePlate: { ...opening.titlePlate, title: ep.title } } });
    writeFileSync(epPath, JSON.stringify(ep, null, 2));
    const res = await checkEpisode(epPath);
    assert.deepEqual(res.errors, []);
    assert.deepEqual(res.qaIssues, []);
    assert.equal(res.ok, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

import { resolveSceneAssets } from './compose.mjs';

test('loadTheme loads warm-grid with SIL OFL Noto Serif/Sans and s2-clean-shadow preset', () => {
  const pack = loadTheme('warm-grid');
  assert.equal(pack.theme.id, 'warm-grid');
  assert.equal(pack.theme.palette.paper, '#EAE3DA');
  assert.equal(pack.theme.palette.accent, '#E87A30');
  assert.equal(pack.theme.subtitlePreset, 's2-clean-shadow');
  assert.match(pack.theme.fonts.serif, /Noto Serif CJK SC/);
  assert.match(pack.theme.fonts.display, /Noto Sans CJK SC/);
  assert.equal(pack.theme.fonts.licenses['Noto Serif CJK SC'], 'SIL OFL 1.1');
});

test('resolveSceneAssets inlines local images as data URIs and reports missing files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-cut-assets-'));
  try {
    // 1x1 valid PNG
    const pngBuf = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=',
      'base64'
    );
    writeFileSync(join(dir, 'demo.png'), pngBuf);
    const okRes = resolveSceneAssets({
      scenes: [
        { id: 'S1', image: './demo.png' },
        { id: 'S2', images: ['./demo.png'] },
      ],
    }, dir);
    assert.deepEqual(okRes.missing, []);
    assert.ok(okRes.episode.scenes[0].image.startsWith('data:image/png;base64,'));
    assert.ok(okRes.episode.scenes[1].images[0].startsWith('data:image/png;base64,'));

    const badRes = resolveSceneAssets({
      scenes: [{ id: 'S3', image: './not-found.png' }],
    }, dir);
    assert.equal(badRes.missing.length, 1);
    assert.match(badRes.missing[0], /not-found\.png/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('checkEpisode passes DOM QA across all 12 warm-grid templates (0% PiP + local images)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-cut-wg-qa-'));
  try {
    const pngBuf = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=',
      'base64'
    );
    writeFileSync(join(dir, 'shot.png'), pngBuf);
    const ep = {
      title: 'Warm Grid QA Smoke',
      theme: 'warm-grid',
      scenes: [
        { id: 'S01', from: 0, to: 5, mode: 'speaker', template: 'cornerCard', showFrom: 0.5, showTo: 4.5, side: 'left', image: './shot.png', title: '上一期爆款笔记', meta: '♥ 1364' },
        { id: 'S02', from: 5, to: 10, mode: 'speaker', template: 'framedTitle', showFrom: 5.2, showTo: 9.8, title: '2026 AI 风口' },
        { id: 'S03', from: 10, to: 15, mode: 'speaker', template: 'bannerCard', showFrom: 10.2, showTo: 14.5, title: 'Creator Demo', subtitle: 'Video Studio · Demo', metrics: [{ value: '1.1万', label: '粉丝', highlight: true }, { value: '6万', label: '获赞与收藏' }], arrow: 'left' },
        { id: 'S04', from: 15, to: 20, mode: 'chapter-lead', template: 'serifTitle', showFrom: 15.2, showTo: 19.5, title: '好处1：品牌送token' },
        { id: 'S05', from: 20, to: 26, mode: 'speaker', template: 'floatVisual', showFrom: 20.2, showTo: 25.5, kickerLeft: 'AIGC', kickerRight: '耗费额度', image: './shot.png', caption: '实机截图直接浮在上半屏', badge: '实测截图' },
        { id: 'S06', from: 26, to: 32, mode: 'speaker', template: 'floatVisual', showFrom: 26.2, showTo: 31.5, chatBubbles: [{ from: 'other', text: '老师，这是 [redact:88] 积分邀请链接，可以直接领取' }, { from: 'me', text: '收到，已经注册好了' }] },
        { id: 'S07', from: 32, to: 38, mode: 'speaker', template: 'conceptFloat', showFrom: 32.2, showTo: 37.5, title: '规则护栏', image: './shot.png', caption: '把长期规矩从临时聊天框挪进项目根目录' },
        { id: 'S08', from: 38, to: 42, mode: 'speaker', template: 'keywordPair', showFrom: 38.2, showTo: 41.8, left: '归纳总结', right: '看透本质', cues: { secondAt: 39.2 } },
        { id: 'S09', from: 42, to: 50, mode: 'broll-full', template: 'gridFlow', title: '办公 Agent', topItems: [{ icon: 'doc', label: '文档' }, { icon: 'table', label: '表格' }, { icon: 'slides', label: '幻灯片' }], bottomTitle: '同一套逻辑', steps: ['给任务', '用资料', '出结果'], cues: { bottomAt: 44.0, highlightAt: [45.0, 46.5, 48.0] } },
        { id: 'S10', from: 50, to: 56, mode: 'broll-full', template: 'gridStack', title: 'AI 新动向', items: [{ icon: 'window', label: '工具更新' }, { icon: 'layers', label: '新用法' }] },
        { id: 'S11', from: 56, to: 63, mode: 'broll-full', template: 'gridNote', title: '试用笔记', topTitle: '先想明白', rows: ['我试了什么', '哪里卡住', { text: '哪一步有用', highlight: true }] },
        { id: 'S12', from: 63, to: 69, mode: 'broll-full', template: 'gridQuote', title: '用大白话讲出来', lines: ['我遇到了什么问题？', '我是怎么用 AI 解决的？'] },
        { id: 'S13', from: 69, to: 75, mode: 'broll-full', template: 'gridConcept', title: '多 Agent 分工', subnote: '主控定目标 · 子任务并行查证', image: './shot.png', tags: ['拆任务', '各读源码', '汇总验收'] },
      ],
    };
    const epPath = join(dir, 'episode.json');
    // Keep the old template fixture after the opening points card.
    ep.scenes[0].from = 3;
    ep.scenes.unshift({ ...firstScene, to: 3, opening: { ...opening, titlePlate: { ...opening.titlePlate, title: ep.title } } });
    writeFileSync(epPath, JSON.stringify(ep, null, 2));
    const res = await checkEpisode(epPath);
    assert.deepEqual(res.errors, []);
    assert.deepEqual(res.qaIssues, []);
    assert.equal(res.ok, true);
    assert.equal(res.stats.brollPipSec, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

import {
  resolveOrientation,
  resolveThemeLayout,
  resolveFocusGeometry,
  resolveCameraPip,
  buildLandscapeFilterParts,
} from './compose.mjs';

test('resolveOrientation and resolveThemeLayout unify portrait and landscape inside editorial-zine', () => {
  assert.equal(resolveOrientation({}), 'portrait');
  assert.equal(resolveOrientation({ aspect: '9:16' }), 'portrait');
  assert.equal(resolveOrientation({ orientation: 'landscape' }), 'landscape');
  assert.equal(resolveOrientation({ aspect: '16:9' }), 'landscape');
  assert.equal(resolveOrientation({ orientation: 'square' }), null);

  const pack = loadTheme('editorial-zine');
  const pt = resolveThemeLayout(pack.theme, 'portrait');
  const ls = resolveThemeLayout(pack.theme, 'landscape');
  assert.deepEqual(pt.canvas, { width: 1080, height: 1920, fps: 30 });
  assert.deepEqual(ls.canvas, { width: 1920, height: 1080, fps: 30 });
  assert.equal(ls.layout.cameraPip.w, 336);
  assert.equal(ls.layout.minFontSize, 14);
});

test('resolveFocusGeometry auto-fits cropped screencast and maps source-space redactions & spotlight to 1920x1080', () => {
  const pack = loadTheme('editorial-zine');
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
  const pack = loadTheme('editorial-zine');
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
  assert.match(joined, /color=c=0xEFEAE0/);
  assert.match(joined, /concat=n=3/);
  assert.equal(pipEnable, 'between(t,0.000,4.000)+between(t,4.000,8.000)');
});

test('checkEpisode passes DOM QA for unified editorial-zine landscape scenes (screenFocus, chapterLead, stepCards)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-cut-ls-qa-'));
  try {
    const ep = {
      title: 'Editorial Zine Landscape QA',
      theme: 'editorial-zine',
      orientation: 'landscape',
      sourceWidth: 3024,
      sourceHeight: 1964,
      cameraPip: { source: [2316, 122, 627, 347] },
      scenes: [
        {
          id: 'S01',
          from: 0,
          to: 5,
          mode: 'chapter-lead',
          template: 'chapterLead',
          tag: '#0 开场',
          title: '实操演示*零废话*',
        },
        {
          id: 'S02',
          from: 5,
          to: 12,
          mode: 'screen-focus',
          tag: '#1 高德 Skill',
          title: '六个高频场景*打包即用*',
          focus: { crop: [580, 445, 1680, 987] },
          redactions: [{ rect: [728, 528, 798, 42], label: '本机路径已脱敏' }],
          slip: {
            kicker: '聚焦裁剪',
            title: '裁掉多余边栏',
            desc: '只留核心 6 场景表格，文字放大 1.5 倍，手机小屏一眼看清',
            stamp: '零干扰',
          },
        },
        {
          id: 'S03',
          from: 12,
          to: 19,
          mode: 'screen-focus',
          tag: '#2 麦当劳 MCP',
          title: '复制 6 行 *JSON* 直接接通',
          focus: { crop: [720, 850, 1811, 895] },
          spotlight: { rect: [758, 1132, 1715, 591], pad: 2 },
          slip: {
            kicker: '关键一步',
            title: '只改一行就能跑',
            desc: '把 `YOUR_MCP_TOKEN` 换成自己的凭证，粘进客户端配置',
            stamp: '复制即用',
          },
        },
        {
          id: 'S04',
          from: 19,
          to: 26,
          mode: 'broll-full',
          template: 'stepCards',
          tag: '通用接入套路',
          title: '不管接高德还是麦当劳，底层都是*同一套三步*',
          subnote: '不用提前画白板，剪辑期切进手账总结页，右上小窗原位不动',
          steps: [
            { badge: '01 · 拿凭证', title: '开放平台生成 Key', desc: '在官网一键拿到授权 Token，不用自己写任何接口封装' },
            { badge: '02 · 填配置', title: '6 行 JSON 粘进客户端', desc: '把标准 `mcpServers` 贴进 Qoder，立刻识别全部工具', emphasis: true, stamp: '只需 10 秒' },
            { badge: '✓ 03 · 直接用', badgeTone: 'ok', title: '大白话让 Agent 干活', desc: '查路线、算热量、领优惠券，一句话把工具串起来跑', stamp: '开箱即用', stampTone: 'ok' },
          ],
        },
      ],
    };
    const epPath = join(dir, 'episode.json');
    // Keep the old template fixture after the opening points card.
    ep.scenes[0].from = 3;
    ep.scenes.unshift({ ...firstScene, to: 3, opening: { ...opening, titlePlate: { ...opening.titlePlate, title: ep.title } } });
    writeFileSync(epPath, JSON.stringify(ep, null, 2));
    const res = await checkEpisode(epPath);
    assert.deepEqual(res.errors, []);
    assert.deepEqual(res.qaIssues, []);
    assert.equal(res.ok, true);
    assert.equal(res.stats.orientation, 'landscape');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const ANIM_THEME_IDS = [
  "sketchnote",
  "ipad-sketch",
  "assembly-line-diagram",
  "living-screencast",
  "instruction-manual",
  "briefing-board",
  "risograph",
  "iso-infographic",
];

test("loadTheme loads all 8 animation-powered themes with demo.html and GIF previews", () => {
  const skillRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
  for (const id of ANIM_THEME_IDS) {
    const pack = loadTheme(id);
    assert.equal(pack.theme.id, id);
    assert.ok(pack.theme.animDemo && pack.theme.animDemo.entry === "demo.html", `${id} missing animDemo.entry`);
    assert.equal(existsSync(join(skillRoot, "themes", id, pack.theme.animDemo.entry)), true, `${id} demo.html missing`);
    assert.equal(existsSync(join(skillRoot, "docs", "previews", `${id}.gif`)), true, `${id}.gif preview missing`);
  }
});

test("checkEpisode passes DOM QA across all 8 animation-powered themes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "fango-cut-8themes-qa-"));
  try {
    const pngBuf = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=",
      "base64"
    );
    writeFileSync(join(dir, "shot.png"), pngBuf);
    for (const id of ANIM_THEME_IDS) {
      const ep = {
        title: `Theme QA ${id}`,
        theme: id,
        scenes: [
          { ...firstScene, to: 3, opening: { ...opening, titlePlate: { ...opening.titlePlate, title: `Theme QA ${id}` } } },
          { id: "S01", from: 3, to: 8, mode: "chapter-lead", template: "serifTitle", showFrom: 3.2, showTo: 7.5, title: "核心原理一句话" },
          { id: "S02", from: 8, to: 13, mode: "speaker", template: "bannerCard", showFrom: 8.2, showTo: 12.5, title: "实测对比", subtitle: "AI 实战 · 效率统计", metrics: [{ value: "24x", label: "差距", highlight: true }, { value: "3步", label: "避坑" }], arrow: "left" },
          { id: "S03", from: 13, to: 19, mode: "speaker", template: "conceptFloat", showFrom: 13.2, showTo: 18.5, title: "物理隔离", image: "./shot.png", caption: "左右窗口各改各的文件夹" },
          { id: "S04", from: 19, to: 26, mode: "broll-full", template: "gridFlow", title: "办公 Agent", topItems: [{ icon: "doc", label: "文档" }, { icon: "table", label: "表格" }, { icon: "slides", label: "幻灯片" }], bottomTitle: "同一套逻辑", steps: ["给任务", "用资料", "出结果"], cues: { bottomAt: 21.0, highlightAt: [22.0, 23.5, 25.0] } },
          { id: "S05", from: 26, to: 32, mode: "broll-full", template: "gridStack", title: "关键步骤", items: [{ icon: "window", label: "先打存档点" }, { icon: "layers", label: "先看 diff" }] },
          { id: "S06", from: 32, to: 38, mode: "broll-full", template: "gridNote", title: "避坑笔记", topTitle: "先想明白", rows: ["限定改一个文件", "补齐三份证据", { text: "写清项目规矩", highlight: true }] },
        ],
      };
      const epPath = join(dir, `ep-${id}.json`);
      writeFileSync(epPath, JSON.stringify(ep, null, 2));
      const res = await checkEpisode(epPath);
      assert.deepEqual(res.errors, [], `${id} errors: ${JSON.stringify(res.errors)}`);
      assert.deepEqual(res.qaIssues, [], `${id} qaIssues: ${JSON.stringify(res.qaIssues)}`);
      assert.equal(res.ok, true, `${id} checkEpisode should pass`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const IP_CATEGORY_THEME_IDS = [
  "cel-anime",
  "pixel-rpg",
  "crayon-book",
  "swiss-motion",
  "paper-lantern",
  "ascii-crt",
  "circuit-board",
  "paper-popup",
  "split-compare",
  "pip-simulation",
];

test("loadTheme loads all 10 IP-category themes with 16:9 demo.html, GIF previews, and shared fango-actor.js", () => {
  const skillRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
  assert.equal(existsSync(join(skillRoot, "scripts", "fango-actor.js")), true, "scripts/fango-actor.js missing");
  for (const id of IP_CATEGORY_THEME_IDS) {
    const pack = loadTheme(id);
    assert.equal(pack.theme.id, id);
    assert.equal(pack.theme.animDemo?.entry, "demo.html", `${id} missing animDemo.entry`);
    assert.equal(pack.theme.animDemo?.aspect, "16:9", `${id} should declare 16:9 native animDemo`);
    assert.equal(existsSync(join(skillRoot, "themes", id, "demo.html")), true, `${id} demo.html missing`);
    assert.equal(existsSync(join(skillRoot, "docs", "previews", `${id}.gif`)), true, `${id}.gif preview missing`);
  }
});

test("checkEpisode passes DOM QA in BOTH portrait (9:16) and landscape (16:9) across all 10 IP-category themes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "fango-cut-10ip-qa-"));
  try {
    const pngBuf = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=",
      "base64"
    );
    writeFileSync(join(dir, "shot.png"), pngBuf);
    for (const orientation of ["portrait", "landscape"]) {
      for (const id of IP_CATEGORY_THEME_IDS) {
        const ep = {
          title: `IP QA ${id} ${orientation}`,
          theme: id,
          orientation,
          scenes: [
            { ...firstScene, to: 3, opening: { ...opening, titlePlate: { ...opening.titlePlate, title: `IP QA ${id} ${orientation}` } } },
            { id: "S01", from: 3, to: 8, mode: "chapter-lead", template: "serifTitle", showFrom: 3.2, showTo: 7.5, title: "核心原理" },
            { id: "S02", from: 8, to: 14, mode: "broll-full", template: "gridFlow", title: "流程演示", topItems: [{ icon: "doc", label: "输入" }, { icon: "table", label: "规则" }, { icon: "slides", label: "输出" }], bottomTitle: "三步跑通", steps: ["拆任务", "并行跑", "收结果"], cues: { bottomAt: 10.0, highlightAt: [10.5, 11.5, 12.5] } },
            { id: "S03", from: 14, to: 20, mode: "broll-full", template: "gridNote", title: "要点总结", topTitle: "关键结论", rows: ["用图说话", "保留关键标签", { text: "横竖屏全兼容", highlight: true }] },
          ],
        };
        const epPath = join(dir, `ep-${id}-${orientation}.json`);
        writeFileSync(epPath, JSON.stringify(ep, null, 2));
        const res = await checkEpisode(epPath);
        assert.deepEqual(res.errors, [], `${id} (${orientation}) errors: ${JSON.stringify(res.errors)}`);
        assert.deepEqual(res.qaIssues, [], `${id} (${orientation}) qaIssues: ${JSON.stringify(res.qaIssues)}`);
        assert.equal(res.ok, true, `${id} (${orientation}) should pass`);
        assert.equal(res.stats.orientation, orientation);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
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

test('framed-ip is the new default portrait theme with Hannotate preset, 8 youthful palettes, and cold-open flow', () => {
  assert.equal(resolveDefaultThemeId({}, 'portrait'), 'framed-ip');
  assert.equal(resolveDefaultThemeId({}, 'landscape'), 'editorial-zine');
  assert.equal(resolveDefaultThemeId({ scenes: [{ opening: { titlePlate: { title: 'x' } } }] }, 'portrait'), 'editorial-zine');
  assert.equal(resolveDefaultThemeId({ theme: 'warm-grid' }, 'portrait'), 'warm-grid');

  const pack = loadTheme();
  assert.equal(pack.theme.id, 'framed-ip');
  assert.equal(pack.theme.subtitlePreset, 'h1-hannotate-soft');
  const paletteKeys = Object.keys(pack.theme.palettes);
  assert.equal(paletteKeys.length, 8);
  assert.ok(paletteKeys.includes('mustard-cobalt'));
  assert.ok(paletteKeys.includes('ice-blue'));
  assert.ok(paletteKeys.includes('washed-denim'));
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
  const ezPack = loadTheme('editorial-zine');
  const ezAdv = buildPortraitFilterParts({
    episode: { theme: 'editorial-zine', beauty: 'off', autoReframe: false, scenes: [{ id: 'S1', from: 0, to: 3, mode: 'speaker', autoReframe: true }] },
    themePack: ezPack, dur: 3, fps: 10, srcW: 1080, srcH: 1920, outW: 1080, outH: 1920,
    layout: resolveThemeLayout(ezPack.theme, 'portrait').layout,
    faceBox: { x: 0.1, y: 0.2, w: 0.35, h: 0.25 },
  });
  assert.ok(ezAdv.baseParts.some(p => p.includes('trim=start=0.0000:end=3.0000')), 'scene.autoReframe must bypass fast crop fallback');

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

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  applyCorrections,
  normalizeWords,
  segmentWords,
  formatSrt,
  formatSubtitleHtml,
  renderSubtitleLayer,
  pipModeAtTime,
  pipModeForCue,
  loadPreset,
  alignLinesToWords,
} from './subtitles.mjs';

test('loadPreset loads default f1-cream-round with OFL licenses', () => {
  const p = loadPreset('f1-cream-round');
  assert.equal(p.color, '#FFF9EB');
  assert.equal(p.strokeColor, '#1B1611');
  assert.ok(p.fontSizeRatio >= 0.05);
  assert.ok(p.pipOffset.left && p.pipOffset.right && p.pipOffset.none);
});

test('normalizeWords fixes multi-token Whisper errors while keeping word timestamps', () => {
  const words = [
    { text: '以为是', start: 1.0, end: 1.4 },
    { text: 'AI', start: 1.4, end: 1.6 },
    { text: '寄', start: 1.6, end: 1.75 },
    { text: '情', start: 1.75, end: 1.9 },
    { text: '差', start: 1.9, end: 2.1 },
    { text: 'workbody', start: 3.0, end: 3.5 },
  ];
  const fixes = [
    { from: '寄情差', to: '记性差' },
    { from: 'workbody', to: 'WorkBuddy', caseInsensitive: true },
  ];
  const out = normalizeWords(words, fixes);
  assert.equal(out.map(w => w.text).join(' '), '以为是 AI 记性差 WorkBuddy');
  assert.equal(out[2].start, 1.6);
  assert.equal(out[2].end, 2.1);
});

test('segmentWords creates short readable lines without splitting English identifiers', () => {
  const words = [
    { text: '最外层', start: 0.0, end: 0.5 },
    { text: '放一个', start: 0.5, end: 0.9 },
    { text: 'AGENTS.md', start: 0.95, end: 1.6 },
    { text: '文件', start: 1.65, end: 2.0 },
    { text: '里面直接说人话就行', start: 2.6, end: 3.8 },
  ];
  const cues = segmentWords(words, { maxChars: 12, pauseGap: 0.35 });
  assert.equal(cues.length, 2);
  assert.ok(cues[0].text.includes('AGENTS.md'));
  assert.equal(cues[1].text, '里面直接说人话就行');
});

test('formatSubtitleHtml wraps Latin and filename tokens in code spans', () => {
  const html = formatSubtitleHtml('最外层放一个 AGENTS.md 和 WorkBuddy');
  assert.equal(html, '最外层放一个 <code>AGENTS.md</code> 和 <code>WorkBuddy</code>');
});

test('formatSrt outputs standard 1-indexed SRT timestamps', () => {
  const srt = formatSrt([{ start: 1.25, end: 3.5, text: '把规矩立住' }]);
  assert.match(srt, /^1\n00:00:01,250 --> 00:00:03,500\n把规矩立住\n/);
});

test('pipModeAtTime detects left/right PiP avoidance windows', () => {
  const scenes = [
    { from: 10, to: 20, pip: 'left' },
    { from: 25, to: 35, pip: 'right' },
  ];
  assert.equal(pipModeAtTime(scenes, 5), 'none');
  assert.equal(pipModeAtTime(scenes, 12), 'left');
  assert.equal(pipModeAtTime(scenes, 30), 'right');
});

test('alignLinesToWords aligns clean Chinese clause lines onto word timestamps', () => {
  const words = [
    { text: '前几天', start: 0.2, end: 0.5 },
    { text: '有个朋友问我', start: 0.5, end: 1.2 },
    { text: '他拿', start: 1.3, end: 1.7 },
    { text: 'AI', start: 1.8, end: 2.0 },
    { text: '改项目', start: 2.0, end: 2.6 },
  ];
  const cues = alignLinesToWords(words, ['前几天有个朋友问我', '他拿 AI 改项目']);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].text, '前几天有个朋友问我');
  assert.equal(cues[0].start, 0.2);
  assert.equal(cues[1].text, '他拿 AI 改项目');
  assert.equal(cues[1].start, 1.3);
  assert.equal(cues[1].end, 2.6);
});

test('pipModeForCue locks a cue to one stable position across scene edges', () => {
  const scenes = [
    { from: 0, to: 20.5, mode: 'speaker' },
    { from: 20.5, to: 30.2, mode: 'broll-pip', pip: 'left' },
  ];
  assert.equal(pipModeForCue(scenes, { start: 20.3, end: 21.9 }), 'left');
  assert.equal(pipModeForCue(scenes, { start: 18.0, end: 20.6 }), 'none');
});

import { lightModeAtTime, lightModeForCue } from './subtitles.mjs';

test('loadPreset loads s2-clean-shadow with airy scale and onLight override', () => {
  const p = loadPreset('s2-clean-shadow');
  assert.equal(p.color, '#FFFFFF');
  assert.ok(p.fontSizeRatio < 0.045, 's2 preset should be lighter/smaller than f1');
  assert.ok(p.strokeWidthRatio <= 0.003, 's2 preset should avoid heavy cartoon strokes');
  assert.ok(p.onLight && p.onLight.color === '#2B2520');
  assert.match(p.fontFamily, /Noto Sans CJK SC/);
});

test('lightModeAtTime and lightModeForCue detect full-screen light B-roll scenes', () => {
  const scenes = [
    { from: 0, to: 10, mode: 'speaker' },
    { from: 10, to: 20, mode: 'broll-full' },
    { from: 20, to: 30, mode: 'speaker', lightBg: true },
  ];
  assert.equal(lightModeAtTime(scenes, 4), false);
  assert.equal(lightModeAtTime(scenes, 14), true);
  assert.equal(lightModeAtTime(scenes, 25), true);
  assert.equal(lightModeForCue(scenes, { start: 9.8, end: 11.4 }), true);
  assert.equal(lightModeForCue(scenes, { start: 8.0, end: 10.2 }), false);
});

import { resolveSubtitlePreset } from './subtitles.mjs';

test('resolveSubtitlePreset adapts f1-cream-round and s2-clean-shadow cleanly for 16:9 landscape', () => {
  const f1 = loadPreset('f1-cream-round');
  const f1Portrait = resolveSubtitlePreset(f1, { width: 1080, height: 1920 });
  const f1Landscape = resolveSubtitlePreset(f1, { width: 1920, height: 1080 });
  assert.equal(Math.round(1080 * f1Portrait.fontSizeRatio), 58);
  assert.equal(Math.round(1920 * f1Landscape.fontSizeRatio), 42);
  assert.ok(f1Landscape.yRatio > 0.9, 'landscape subtitle sits near bottom edge');
  assert.equal(f1Landscape.maxCharsPerLine, 22);
  assert.equal(f1Landscape.color, '#FFF9EB');
  assert.equal(f1Landscape.strokeColor, '#1B1611');

  const s2 = loadPreset('s2-clean-shadow');
  const s2Landscape = resolveSubtitlePreset(s2, { width: 1920, height: 1080 });
  assert.equal(Math.round(1920 * s2Landscape.fontSizeRatio), 36);
  assert.equal(s2Landscape.onLight.color, '#2B2520');
});

test('transparent subtitle export displays a cue from its first frame up to its exclusive end', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-subtitle-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const output = join(dir, 'line.mov');
  const width = 320, height = 180, fps = 8;
  await renderSubtitleLayer({
    outPath: output, width, height, fps, duration: 1, preset: loadPreset(),
    cues: [{ start: 0.25, end: 0.75, text: 'AI 编程' }],
  });
  const alpha = execFileSync('ffmpeg', [
    '-v', 'error', '-i', output, '-vf', 'alphaextract,format=gray', '-f', 'rawvideo', '-',
  ]);
  const pixels = width * height;
  assert.equal(alpha.length, fps * pixels);
  for (let frame = 0; frame < fps; frame++) {
    const mask = alpha.subarray(frame * pixels, (frame + 1) * pixels);
    assert.equal(mask[0], 0, `upper left corner at frame ${frame}`);
    assert.equal(mask.some(value => value > 128), frame >= 2 && frame < 6, `cue at frame ${frame}`);
  }
});

import { subtitleHiddenForCue, subtitleYRatioForCue, sliceCuesByScenes } from './subtitles.mjs';

test('loadPreset loads h1-hannotate-soft and scene-aware subtitle helpers suppress kinetic duplicates', () => {
  const h1 = loadPreset('h1-hannotate-soft');
  assert.match(h1.fontFamily, /Hannotate SC/);
  assert.equal(h1.color, '#FFFDF7');
  assert.ok(h1.onLight && h1.onLight.color === '#231F1B');

  const scenes = [
    { from: 0, to: 5, mode: 'speaker' },
    { from: 5, to: 8, mode: 'speaker', template: 'circleAvatar' },
    { from: 8, to: 12, mode: 'speaker', template: 'splitStage' },
    { from: 12, to: 15, mode: 'speaker', template: 'irisSignoff' },
  ];
  assert.equal(subtitleHiddenForCue(scenes, { start: 1.0, end: 2.5 }), false);
  assert.equal(subtitleHiddenForCue(scenes, { start: 5.2, end: 7.5 }), true);
  assert.equal(subtitleHiddenForCue(scenes, { start: 12.2, end: 14.5 }), true);
  assert.ok(subtitleYRatioForCue(scenes, { start: 8.5, end: 11.0 }, 0.722) >= 0.755);
  assert.ok(h1.yRatio >= 0.55 && h1.yRatio <= 0.65, `h1-hannotate-soft yRatio (${h1.yRatio}) must sit in 55%-65% safe band`);
  assert.equal(subtitleYRatioForCue(scenes, { start: 8.5, end: 11.0 }, h1.yRatio), 0.588);
  assert.equal(subtitleYRatioForCue([{ from: 0, to: 4, template: 'framePullback' }], { start: 1, end: 2 }, h1.yRatio), 0.588);
  assert.equal(subtitleYRatioForCue([{ from: 0, to: 4, template: 'cornerChars' }], { start: 1, end: 2 }, h1.yRatio), 0.588);
  const twoLineH = Math.ceil(Math.round(1080 * h1.fontSizeRatio) * 1.32 * 2);
  for (const tpl of [undefined, 'splitStage', 'framePullback', 'cornerChars']) {
    const r = subtitleYRatioForCue(tpl ? [{ from: 0, to: 4, template: tpl }] : [], { start: 1, end: 2 }, h1.yRatio);
    const bottomPx = Math.round(1920 * r) + twoLineH;
    assert.ok(bottomPx <= 1320, `${tpl || 'default'} two-line subtitle bottom (${bottomPx}px) must stay within window bottom (1320px)`);
  }
});

test('sliceCuesByScenes splits cross-scene cues at cut boundaries so hidden templates never swallow or leak subtitles', () => {
  const scenes = [
    { from: 0, to: 2.0, mode: 'speaker' },
    { from: 2.0, to: 4.0, mode: 'speaker', template: 'circleAvatar' },
    { from: 4.0, to: 6.0, mode: 'speaker' },
  ];
  const cues = [
    { start: 1.5, end: 2.6, text: '跨切点进入隐藏段落' },
    { start: 3.7, end: 4.5, text: '从隐藏段落切回口播' },
  ];
  const sliced = sliceCuesByScenes(cues, scenes);
  assert.deepEqual(sliced, [
    { start: 1.5, end: 2.0, text: '跨切点进入隐藏段落' },
    { start: 4.0, end: 4.5, text: '从隐藏段落切回口播' },
  ]);
});

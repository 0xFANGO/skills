import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-chromium';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { resolveThemeLayout } from './compose.mjs';
import { resolveAudioConfig } from './audio-mix.mjs';
import { buildTalkingHeadSkeleton } from './init-talking-head.mjs';
import { loadPreset } from './subtitles.mjs';
import { renderFrameChromeHtml } from '../themes/framed-ip/scenes.js';
import { speechPlan, musicGaps, outsideGuide, checkTopWave } from './portrait-plan.mjs';

const theme = JSON.parse(readFileSync(new URL('../themes/framed-ip/theme.json', import.meta.url)));
const topWave = [{ at: 0, label: '问题' }, { at: 9, label: '建议' }];
const episode = buildTalkingHeadSkeleton({ topWave, duration: 20, mascot: false, avatar: false });

test('count the edited spoken text against total seconds including pauses', () => {
  assert.deepEqual(speechPlan('学 AI coding，做 2 次！', 30, 240),
    { han: 3, words: 3, units: 6, seconds: 30, target: 240, unitsPerMinute: 12, targetSeconds: 1.5, budget: 120 });
  assert.equal(speechPlan('好'.repeat(420), 90).unitsPerMinute, 280);
  assert.throws(() => speechPlan('a', 0));
  assert.throws(() => speechPlan('a', 30, -1));
});

test('inspect both music lanes together including head, gaps and tail', () => {
  assert.deepEqual(musicGaps([[7, 12], [0, 8], [1, 3]], 12), []);
  assert.deepEqual(musicGaps([[1, 3], [5, 9]], 10), [[0, 1], [3, 5], [9, 10]]);
  assert.throws(() => musicGaps([[4, 2]], 8));
});

test('continuous light bed is opt-in and explicit settings take precedence', () => {
  assert.equal(resolveAudioConfig(episode, theme).config.bgm, null);
  const audio = { bgm: 'licensed-track' };
  const config = resolveAudioConfig({ ...episode, audio }, theme).config;
  assert.equal(config.bgm, audio.bgm);
  assert.equal(config.bgmUnderVoiceDb, -21);
  assert.equal(config.duckingDb, 2);
  assert.equal(config.bgmEnterAt, 0);
  assert.equal(config.autoMuteOnBeats, false);
  assert.deepEqual(config.fallbackMoods, []);
  assert.equal(resolveAudioConfig({ ...episode, audio: { ...audio, bgmUnderVoiceDb: -24 } }, theme).config.bgmUnderVoiceDb, -24);
  assert.equal(resolveAudioConfig({}, theme).config.bgmUnderVoiceDb, theme.audio.bgmUnderVoiceDb);
});

test('only valid timed short labels fit the portrait rail', () => {
  assert.deepEqual(checkTopWave(topWave,20), []);
  for (const list of [[], [{at:1,label:'A'}], [...topWave,topWave[1]], [{at:0,label:'字'.repeat(30)}]])
    assert.ok(checkTopWave(list,20).length);
  assert.throws(() => buildTalkingHeadSkeleton({ duration: 5, topWave }));
  assert.equal(resolveThemeLayout(theme).layout.framedWindow.y,136);
  assert.equal(resolveThemeLayout(theme,'landscape',episode).layout.topWave,undefined);
  assert.ok(outsideGuide({left:120,top:1340,right:908,bottom:1430}));
});

test('actual header, moving avatar and a full caption clear the guide', async t => {
  const browser = await chromium.launch({headless:true});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1080,height:1920}});
  const css = readFileSync(new URL('../themes/framed-ip/theme.css',import.meta.url),'utf8');
  const {canvas,layout} = resolveThemeLayout(theme,'portrait',episode);
  assert.equal(layout.framedWindow.y,364);
  const ctx={theme,canvas,layout,duration:20,orientation:'portrait',
    episode:{...episode,themeAssets:{stickerUrl:'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E'}}};
  const preset=loadPreset(episode.subtitlePreset);
  for(const time of [0,9,19.99]) {
    const html=renderFrameChromeHtml(episode.scenes[0],time,ctx);
    assert.ok(!html.includes('fip-footer'));
    await page.setContent('<style>body{margin:0}'+css+'</style>'+html);
    const bounds=await page.locator('.fip-top-wave span,.fip-wave-avatar').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().toJSON()));
    assert.equal(bounds.length,3);
    assert.ok(bounds.every(box=>!outsideGuide(box)));
    assert.equal(await page.locator('.fip-top-wave span').nth(time<9?0:1).evaluate(el=>el.style.fontWeight),'700');
  }
  await page.goto(new URL('../templates/editorial-stage.html',import.meta.url).href);
  const box=await page.evaluate(async subtitlePreset=>{
    await window.initStage({themeJson:{},scenesJs:'export function listTemplates(){return [];}',
      episode:{scenes:[{from:0,to:2,mode:'speaker'}]},subtitlePreset});
    window.seek(0,{subtitleHtml:'字'.repeat(14)});
    return document.querySelector('#preview-sub > .backing').getBoundingClientRect().toJSON();
  },preset);
  assert.ok(box.width>0 && !outsideGuide(box),JSON.stringify(box));
});

test('CLI reports the rate through a linked installation', t => {
  const dir = mkdtempSync(join(tmpdir(), 'portrait-plan-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  symlinkSync(new URL('./', import.meta.url), join(dir, 'linked'), 'junction');
  const file = join(dir, 'speech.txt');
  writeFileSync(file, '讲 AI。');
  const result = execFileSync(process.execPath, [join(dir, 'linked', 'portrait-plan.mjs'), file, '60']);
  assert.equal(JSON.parse(result).unitsPerMinute, 2);
});

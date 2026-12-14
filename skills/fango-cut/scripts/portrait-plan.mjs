import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// A comparison metric for edited Mandarin speech, not a syllable count.
export function speechPlan(text, seconds, target = 280) {
  if (typeof text !== 'string' || !Number.isFinite(seconds) || seconds <= 0 ||
      !Number.isFinite(target) || target <= 0) throw new Error('Expected text, positive seconds and positive rate');
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const words = text.match(/[a-zA-Z0-9]+/g)?.length ?? 0;
  const units = han + words;
  return { han, words, units, seconds, target,
    unitsPerMinute: +(60 * units / seconds).toFixed(2),
    targetSeconds: +(60 * units / target).toFixed(2),
    budget: Math.round(target * seconds / 60) };
}

// Pass measured audible music ranges, in seconds, across ALL music tracks.
export function musicGaps(ranges, seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('Invalid duration');
  const gaps = [];
  let end = 0;
  for (const [a, b] of [...ranges].sort((x, y) => x[0] - y[0])) {
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b <= a || b > seconds)
      throw new Error('Invalid music range');
    if (a > end) gaps.push([end, a]);
    end = Math.max(end, b);
  }
  if (end < seconds) gaps.push([end, seconds]);
  return gaps;
}

// Conservative editorial guide, not a measured platform specification.
export const safeBox = { left: 108, top: 231, right: 907, bottom: 1440 };
export function outsideGuide({ left, top, right, bottom }) {
  return !(left >= safeBox.left && top >= safeBox.top && right <= safeBox.right &&
    bottom <= safeBox.bottom && left < right && top < bottom);
}

export function checkTopWave(chapters, seconds) {
  if (!Array.isArray(chapters) || !chapters.length || chapters.length > 6)
    return ['topWave needs 1–6 chapters'];
  const issues = [];
  let width = 0;
  for (const [i, ch] of chapters.entries()) {
    if (!Number.isFinite(ch?.at) || (i === 0 ? ch.at !== 0 : ch.at <= chapters[i-1]?.at) || ch.at >= seconds)
      issues.push('Chapter ' + (i+1) + ' needs an increasing start in seconds, beginning at 0');
    if (typeof ch?.label !== 'string' || !ch.label.trim()) issues.push('Missing chapter label ' + (i+1));
    width += 20 + Array.from(String(ch?.label || '')).length * 31;
  }
  if (width > 770) issues.push('Shorten chapter labels to fit the safe header');
  return issues;
}

if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [, , file, seconds, rate = '280', audit] = process.argv;
  if (!file || !seconds) throw new Error('Usage: node portrait-plan.mjs speech.txt seconds [target] [audit.json]');
  const result = speechPlan(readFileSync(file, 'utf8'), Number(seconds), Number(rate));
  if (audit) {
    const { music, boxes } = JSON.parse(readFileSync(audit, 'utf8'));
    if (music) result.musicGaps = musicGaps(music, result.seconds);
    if (boxes) result.outsideGuide = boxes.filter(outsideGuide);
    if (result.musicGaps?.length || result.outsideGuide?.length) process.exitCode = 1;
  }
  console.log(JSON.stringify(result, null, 2));
}

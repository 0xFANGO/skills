// Validate the edit plan first. The author reviews meaning, timing and composition on the actual frames.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const text = value => typeof value === 'string' ? value.trim() : '';
const normalized = value => text(value).replace(/[\s\p{P}]/gu, '');
const pointUnits = value => (text(value).match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[A-Za-z0-9._-]+/gu) || []).length;

export const MAX_POINT_UNITS = 12;

export function openingErrors(episode, dir) {
  const first = episode.scenes?.[0];
  const opening = first?.opening;
  if (opening === undefined || opening === null) return [];
  if (typeof opening !== 'object' || Array.isArray(opening)) {
    return ['scenes[0].opening 须为对象，不放开场叠层时直接省略'];
  }

  const errors = [];
  if (first.from !== 0) errors.push('scenes[0].from 必须为 0');

  const plate = opening.titlePlate;
  const episodeTitle = text(episode.title);
  // The manifest may store the full title alone or use the series form "EP05 · 标题".
  const numbered = /^(EP\d+)\s*[·:：|｜—-]\s*(.+)$/iu.exec(episodeTitle);
  if (!text(plate?.episode) || !text(plate?.title) ||
      text(plate.title) !== (numbered?.[2] ?? episodeTitle) ||
      (numbered && text(plate.episode) !== numbered[1])) {
    errors.push('opening.titlePlate 需要期号和与 episode.title 一致的完整标题');
  }

  const hasCard = opening.keyPoints !== undefined || opening.card !== undefined;
  if (!hasCard) {
    if (!['speaker', 'screen-focus'].includes(first.mode) || first.template) {
      errors.push('opening.titlePlate 需要保留人像或录屏的首场');
    }
    return errors;
  }

  const points = opening.keyPoints;
  if (!Array.isArray(points) || points.length < 1 || points.length > 3) {
    errors.push('opening.keyPoints 需要 1–3 条观众能带走的具体结果');
  } else {
    const lines = points.map(point => normalized(point?.text));
    if (lines.includes('') || new Set(lines).size !== lines.length) {
      errors.push('opening.keyPoints 每条都需要独立的要点文字');
    } else if (points.some(point => pointUnits(point?.text) > MAX_POINT_UNITS)) {
      errors.push('opening.keyPoints 单条不超过约 10 个字，用动词开头写具体结果');
    }
  }

  const card = opening.card;
  if (card?.template !== 'floatVisual' || (card.theme && !['framed-ip', 'warm-grid'].includes(card.theme))) {
    errors.push('opening.card 需要 floatVisual 局部浮卡');
    return errors;
  }
  if (!Number.isFinite(card.from) || !Number.isFinite(card.to) ||
      card.from < 0 || card.to <= card.from || !(card.to <= first.to)) {
    errors.push('opening.card 上屏区间须落在首场内，对齐开场切题句');
  }
  const cover = card.faceCoverSec ?? 0;
  if (!Number.isFinite(cover) || cover < 0 || cover > Math.min(2, card.to - card.from)) {
    errors.push('opening.card.faceCoverSec 超出卡片时长或 2 秒上限');
  }
  if (!['speaker', 'screen-focus'].includes(first.mode) || first.template) {
    errors.push('opening.card 需要保留人像或录屏的首场，浮卡模板填在 opening.card.template');
  }
  if (card.precomposed === true && (!text(episode.video) || (dir && !existsSync(resolve(dir, episode.video))))) {
    errors.push('opening.card.precomposed 需要已叠好浮卡的底片 episode.video');
  }
  return errors;
}

export function openingFrameSpecs(episode) {
  const specs = [1, 3].map(second => ({
    file: `opening-${second}s.png`,
    label: `第 ${second} 秒`,
    second,
  }));
  const card = episode?.scenes?.[0]?.opening?.card;
  if (card && Number.isFinite(card.from) && Number.isFinite(card.to) && card.to > card.from) {
    const coveredByFixed = [1, 3].some(second => card.from <= second - 0.1 && card.to >= second);
    if (!coveredByFixed) {
      const mid = Number(((card.from + card.to) / 2).toFixed(3));
      specs.push({
        file: 'opening-card.png',
        label: `要点卡（${mid}s）`,
        at: mid,
      });
    }
  }
  return specs;
}

export const openingFrameStamp = '.opening-frames.sha256';

export function openingFrameHash(episode, dir) {
  const { openingApproval, scenes, ...settings } = episode;
  const windowEnd = Math.max(3, Number(scenes?.[0]?.opening?.card?.to) || 0);
  const plan = { ...settings, scenes: (scenes || []).filter(s => s.from < windowEnd) };
  const hash = createHash('sha256').update('opening-hyperframes-v1\n').update(JSON.stringify(plan));
  const assets = [
    episode.video,
    episode.transcript,
    episode.subtitles,
    episode.fixes,
    ...(episode.scenes || []).filter(s => s.from < windowEnd).flatMap(s => [s.image, ...(s.images || [])]),
  ];
  for (const asset of assets.filter(Boolean)) {
    const file = resolve(dir, asset);
    if (existsSync(file)) {
      const { size, mtimeMs, ctimeMs } = statSync(file);
      hash.update(JSON.stringify([asset, size, mtimeMs, ctimeMs]));
    }
  }
  return hash;
}

export function openingReview(episode, dir) {
  const errors = openingErrors(episode, dir);
  if (errors.length) throw new Error(errors.join('\n'));
  const hash = openingFrameHash(episode, dir);
  const frames = openingFrameSpecs(episode).map(spec => {
    const file = join(dir, spec.file);
    if (!existsSync(file)) throw new Error(`开场审核缺少${spec.label}截图 ${file}`);
    const data = readFileSync(file);
    const png = Buffer.from('89504e470d0a1a0a', 'hex');
    if (!data.subarray(0, 8).equals(png)) throw new Error(`截图不是 PNG：${file}`);
    execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', file, '-frames:v', '1', '-f', 'null', '-'], { stdio: 'pipe' });
    hash.update(data);
    return file;
  });
  const reviewId = hash.digest('hex');
  const stamp = join(dir, openingFrameStamp);
  if (!existsSync(stamp) || readFileSync(stamp, 'utf8') !== reviewId) {
    throw new Error('审核截图与本版开场不符，请重新运行 --opening-frames 生成审核帧，再用 --opening-review 查看并送审');
  }
  const opening = episode.scenes?.[0]?.opening || null;
  const keyPoints = Array.isArray(opening?.keyPoints) ? opening.keyPoints.map(point => text(point.text)) : [];
  const card = opening?.card || null;
  const authorChecks = card
    ? [
        '回听原片与开场，确认前 3 秒直接亮出结果反差或核心判断（直播与课程开场确认已说清适合谁与收获）。',
        '手机看截图，核对左上角期号、完整标题、浮卡位置和字幕。',
        '逐条读要点卡，确认每条都是动词开头的简短具体结果，与开场切题句同时出现、内容一致。',
      ]
    : [
        '回听原片与开场，确认开场原话顺序自然，口播已把判断与收获讲清楚。',
        '手机看截图，核对人物镜头、期号标题（若有）和字幕位置干净清晰。',
      ];
  return {
    reviewId,
    frames,
    titlePlate: opening?.titlePlate || null,
    keyPoints,
    card,
    authorChecks,
  };
}

export function requireOpeningApproval(episode, dir) {
  if (!episode?.scenes?.[0]?.opening) return;
  const review = openingReview(episode, dir);
  const approval = episode.openingApproval;
  if (approval?.approved !== true || approval.reviewId !== review.reviewId || !text(approval.authorReply)) {
    throw new Error('开场待作者确认：提交开场预览截图和要点文字，收到明确同意后记录本版 openingApproval，再渲染整条');
  }
}

// Scene boundaries stay on the source clock. Apply the same frame-aligned edit
// list to the final video, mix and sidecar, after placing all timed overlays.
export function activeCutRanges(scenes, cues, duration, fps) {
  if (!scenes.some(scene => scene.omitted === true) && !cues.some(cue => cue.omitted === true)) return null;
  return keptRanges(scenes, duration, fps, cues);
}

export function keptRanges(scenes, duration, fps, cues = []) {
  if (!(duration > 0 && Number.isFinite(duration) && fps > 0 && Number.isFinite(fps))) {
    throw new Error('素材时长或帧率无效');
  }
  const frame = t => Math.min(duration, Math.max(0, Math.round(t * fps) / fps));
  const ranges = [];
  let cursor = 0;
  const omitted = [
    ...scenes.filter(scene => scene.omitted === true),
    ...cues.filter(cue => cue.omitted === true).map(cue => ({ from: cue.start, to: cue.end })),
  ];
  for (const scene of omitted.sort((a, b) => a.from - b.from)) {
    if (!Number.isFinite(scene.from) || !Number.isFinite(scene.to) || scene.to <= scene.from) {
      throw new Error('剪除的片段需要有效的起止时间');
    }
    const from = frame(scene.from);
    const to = scene.to >= duration - 0.005 ? duration : frame(scene.to);
    if (to <= from) continue;
    if (from > cursor) ranges.push({ start: cursor, end: from });
    cursor = Math.max(cursor, to);
  }
  if (duration > cursor) ranges.push({ start: cursor, end: duration });
  if (!ranges.length) throw new Error('成片至少需要保留一帧');
  return ranges;
}

export function retimeCues(cues, ranges) {
  const result = [];
  let offset = 0;
  for (const range of ranges) {
    for (const cue of cues) {
      const start = Math.max(range.start, cue.start);
      const end = Math.min(range.end, cue.end);
      if (end > start) result.push({ ...cue, start: offset + start - range.start, end: offset + end - range.start });
    }
    offset += range.end - range.start;
  }
  return result;
}

export function cutVideoFilter(ranges, fps) {
  const selected = ranges.map(({ start, end }) =>
    `between(n,${Math.round(start * fps)},${Math.ceil(end * fps - 1e-7) - 1})`).join('+');
  return `fps=${fps},select='${selected}',setpts=N`;
}

// Keep audio at sample precision. aselect alone rounds cuts to packet boundaries.
export function cutAudioFilter(ranges) {
  const trim = ({ start, end }) => `atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS`;
  // loudnorm may flush a final buffer whose PTS jumps ahead of its samples.
  // Rebuild a continuous sample clock before cropping the mix, including
  // silence for a late start or a source track ending before the picture.
  const clock = `aresample=48000:first_pts=0,asetpts=N/SR/TB,apad=whole_dur=${ranges.at(-1).end}`;
  if (ranges.length === 1) return clock + ',' + trim(ranges[0]);
  const labels = prefix => ranges.map((_, i) => `[${prefix}${i}]`).join('');
  return [
    `${clock},asplit=${ranges.length}${labels('in')}`,
    ...ranges.map((range, i) => `[in${i}]${trim(range)}[out${i}]`),
    `${labels('out')}concat=n=${ranges.length}:v=0:a=1`,
  ].join(';');
}

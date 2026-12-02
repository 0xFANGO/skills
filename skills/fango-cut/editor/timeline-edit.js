// Work in the visible (cut) timeline, and map endpoints back to source time
// when writing the episode. At a cut, a left edge belongs to the next retained
// frame and a right edge belongs to the preceding one.
export let timelineDragging = false;

export function placementAfterDrag(base, part, delta, { fps, min, max, fromOutput, toOutput, endAt }) {
  const left = toOutput(base.from), right = toOutput(base.to);
  const step = 1 / fps;
  const shortest = Math.min(step, right - left);
  let lower = toOutput(min) - left, upper = toOutput(max) - right;
  if (part === 'start') upper = right - left - shortest;
  if (part === 'end') lower = shortest - (right - left);
  const shift = Math.max(lower, Math.min(upper, Math.round(delta * fps) / fps));
  if (Math.abs(shift) < 1e-7) return { from: base.from, to: base.to };
  const round = value => Number(value.toFixed(6));
  return {
    from: part === 'end' ? base.from : Math.max(min, round(fromOutput(left + shift))),
    to: part === 'start' ? base.to : Math.min(max, round(endAt(right + shift))),
  };
}

export function bindTimeline(element, { begin, duration, fps }) {
  let pointer;
  let skipClick = false;
  const pick = target => target.closest('[data-timing]');
  function edge(target, x) {
    if (target.dataset.trim) return target.dataset.trim;
    const r = target.getBoundingClientRect();
    if (r.width >= 42) {
      if (x - r.left < 8 && target.dataset.leftEdge !== 'false') return 'start';
      if (r.right - x < 8 && target.dataset.rightEdge !== 'false') return 'end';
    }
    return 'move';
  }
  element.addEventListener('pointerdown', event => {
    const target = pick(event.target);
    if (!target || pointer || !event.isPrimary || event.button !== 0) return;
    const lane = target.closest('.layer-lane').getBoundingClientRect();
    pointer = { id: event.pointerId, key: target.dataset.timing, part: edge(target, event.clientX),
      x: event.clientX, units: duration() / lane.width, session: null };
  });
  function move(event) {
    const p = pointer;
    if (!p || event.pointerId !== p.id) return;
    const dx = event.clientX - p.x;
    if (!p.session) {
      if (Math.abs(dx) < 3) return;
      p.session = begin(p.key, p.part);
      if (!p.session) { pointer = null; return; }
      timelineDragging = true;
      element.setPointerCapture(p.id);
    }
    p.session.update(dx * p.units);
  }
  function finish(cancel) {
    const p = pointer;
    pointer = null;
    if (!p?.session) return;
    timelineDragging = false;
    if (element.hasPointerCapture(p.id)) element.releasePointerCapture(p.id);
    p.session.finish(cancel);
    skipClick = true;
    setTimeout(() => { skipClick = false; }, 0);
  }
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', event => {
    if (pointer?.id !== event.pointerId) return;
    move(event);
    finish(false);
  });
  window.addEventListener('pointercancel', event => { if (pointer?.id === event.pointerId) finish(true); });
  element.addEventListener('lostpointercapture', event => { if (pointer?.id === event.pointerId && event.target === element) finish(true); });
  window.addEventListener('blur', () => finish(true));
  element.addEventListener('click', event => {
    if (skipClick) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && pointer?.session) {
      event.preventDefault();
      finish(true);
    }
  });
  element.addEventListener('keydown', event => {
    const target = pick(event.target);
    if (!target || pointer || !['ArrowLeft','ArrowRight'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    event.stopPropagation();
    const session = begin(target.dataset.timing, target.dataset.trim || 'move');
    if (!session) return;
    const frames = (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 10 : 1);
    session.update(frames / fps());
    session.finish(false);
  });
}

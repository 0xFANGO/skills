import { useEffect, useRef } from 'react';

/**
 * Bind a 1px pointer border spotlight onto any card/tile ref.
 * Pair with `.ft-spotlight` from components.css or Tailwind border masking.
 */
export function useSpotlight<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let raf = 0;
    const onMove = (e: PointerEvent) => {
      if (document.documentElement.getAttribute('data-lofi') === 'true') return;
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        el.style.setProperty('--ft-mx', `${x.toFixed(1)}px`);
        el.style.setProperty('--ft-my', `${y.toFixed(1)}px`);
        raf = 0;
      });
    };

    el.addEventListener('pointermove', onMove);
    return () => {
      el.removeEventListener('pointermove', onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return ref;
}

/**
 * Bind split foreground/shadow parallax onto a `.ft-stage-media` container.
 */
export function useSplitParallax<T extends HTMLElement>(strength = 10) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const onMove = (e: PointerEvent) => {
      if (document.documentElement.getAttribute('data-lofi') === 'true') return;
      const r = el.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty('--ft-px', `${(-nx * strength).toFixed(1)}px`);
      el.style.setProperty('--ft-py', `${(-ny * strength).toFixed(1)}px`);
      el.style.setProperty('--ft-px-s', `${(nx * strength * 1.4).toFixed(1)}px`);
      el.style.setProperty('--ft-py-s', `${(ny * strength * 1.4).toFixed(1)}px`);
    };

    const onLeave = () => {
      el.style.setProperty('--ft-px', '0px');
      el.style.setProperty('--ft-py', '0px');
      el.style.setProperty('--ft-px-s', '0px');
      el.style.setProperty('--ft-py-s', '0px');
    };

    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [strength]);

  return ref;
}

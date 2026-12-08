import React, { useLayoutEffect, useRef } from 'react';
import { useSplitParallax, useSpotlight } from './useFangoMotion';

/**
 * Token-driven Spotlight Card (works with tokens.css + components.css or Tailwind).
 */
export function SpotlightCard({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useSpotlight<HTMLDivElement>();
  return (
    <div ref={ref} className={`ft-card ft-spotlight ${className}`.trim()}>
      {children}
    </div>
  );
}

/**
 * Mechanical Slot-Roll CTA button (240ms vertical flipboard swap).
 */
export function SlotButton({
  idleLabel,
  hoverLabel,
  onClick,
  variant = 'primary',
}: {
  idleLabel: string;
  hoverLabel: string;
  onClick?: () => void;
  variant?: 'primary' | 'ghost';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`ft-btn ${variant === 'primary' ? 'ft-btn-primary' : 'ft-btn-ghost'}`}
    >
      <span className="ft-slot-label">
        <span className="ft-slot-track">
          <span>{idleLabel}</span>
          <span>{hoverLabel}</span>
        </span>
      </span>
    </button>
  );
}

/**
 * Spring Segmented Control with roving tabIndex and Left/Right/Home/End keyboard selection.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  const groupRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLSpanElement | null>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useLayoutEffect(() => {
    const syncThumb = () => {
      const group = groupRef.current;
      const thumb = thumbRef.current;
      if (!group || !thumb) return;
      const active = group.querySelector<HTMLButtonElement>('[aria-selected="true"]');
      if (!active) return;
      thumb.style.width = `${active.offsetWidth}px`;
      thumb.style.transform = `translateX(${active.offsetLeft - 3}px)`;
    };
    syncThumb();
    window.addEventListener('resize', syncThumb);
    return () => window.removeEventListener('resize', syncThumb);
  }, [value, options]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (!options.length) return;
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % options.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + options.length) % options.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = options.length - 1;
    if (nextIdx === -1) return;
    e.preventDefault();
    onChange(options[nextIdx].value);
    buttonRefs.current[nextIdx]?.focus();
  };

  return (
    <div ref={groupRef} className="ft-segmented" role="tablist" aria-label={ariaLabel}>
      <span ref={thumbRef} className="ft-segmented-thumb" aria-hidden="true" />
      {options.map((opt, idx) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              buttonRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            tabIndex={selected ? 0 : -1}
            aria-selected={selected}
            className="ft-segmented-btn"
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Split Foreground / Cast Shadow Media Stage for AI-generated original assets.
 */
export function SplitMediaStage({
  src,
  alt,
  aspectRatio = '4 / 3',
}: {
  src: string;
  alt: string;
  aspectRatio?: string;
}) {
  const ref = useSplitParallax<HTMLDivElement>(10);
  return (
    <div ref={ref} className="ft-stage-media" style={{ aspectRatio }}>
      <span className="ft-stage-media-shadow" aria-hidden="true" />
      <img src={src} alt={alt} loading="lazy" />
    </div>
  );
}

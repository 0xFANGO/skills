# Component Kit (14 Primitives) & Micro-Interaction Library (8 Details)

All primitives ship zero-dependency in `templates/components.css` + `templates/motion.js`, adapt automatically to `[data-taste="<slug>"]`, and include React + Tailwind adapters in `templates/react-adapters/`.

## Quick Include (Plain HTML / Any Framework)

```html
<link rel="stylesheet" href="tokens.css" />
<link rel="stylesheet" href="surfaces.css" />
<link rel="stylesheet" href="components.css" />
<script src="motion.js" defer></script>
<script>
  window.addEventListener('DOMContentLoaded', () => window.FangoMotion?.init());
</script>
```

## Budget Rule (Crucial for Taste)

Pick **at most 1–2 signature micro-interactions per page** (for example: `.ft-spotlight` + `[data-ft-segmented]` for a tool, or `[data-ft-ruler]` + `[data-ft-parallax]` for a showcase). Stacking all 8 on one screen turns craft into visual noise.

## 14 Core Components

| Group | Class / Attribute | Purpose |
|---|---|---|
| Layout | `.ft-shell` | Centered responsive container (`--ft-max-w`, default `1140px`) |
| Layout | `.ft-nav` + `.ft-nav-inner` | Sticky translucent 1px hairline top bar |
| Layout | `.ft-hero-split` | Asymmetric 1.08fr / 0.92fr editorial split hero |
| Layout | `.ft-bento` + `.ft-bento-span-{5,6,7,8,12}` | 12-column hairline bento grid (stacks on `<900px`) |
| Layout | `.ft-prose` / `.ft-prose-zh` | 66ch English / 39em Chinese longform reading column |
| Layout | `.ft-card` | Surface panel bound by 1px `--taste-line` |
| Control | `.ft-btn`, `.ft-btn-primary`, `.ft-btn-ghost` | Tactile buttons with `scale(0.975)` active press |
| Control | `.ft-segmented` (`[data-ft-segmented]`) | Spring-indicator segmented tabs with Left/Right arrow keys |
| Control | `.ft-cmdk-backdrop` (`[data-ft-cmdk]`) | `⌘K` / `Ctrl+K` command palette with live filtering & arrow navigation |
| Control | `.ft-drawer-backdrop` (`[data-ft-drawer-trigger]`) | Right slide-over inspector drawer with `Esc` close |
| Control | `.ft-row` | Hairline precision list row with `tabular-nums` |
| Control | `.ft-badge`, `.ft-badge-dot`, `.ft-kbd` | Restrained mono metadata pills & keycaps |
| Data | `.ft-kpi-strip`, `.ft-timeline`, `.ft-empty` | Hairline metric bar, vertical milestone rail, quiet empty state |
| Media | `.ft-stage-media` (`[data-ft-parallax]`) | Split foreground image + soft cast-shadow depth frame |

## 8 Pluggable Micro-Interactions

1. **1px Pointer Border Spotlight** (`.ft-spotlight`):
   - Add class `.ft-spotlight` to any `.ft-card`. `FangoMotion.init()` tracks pointer via `rAF` and illuminates only the 1px border mask (`--taste-spotlight`).
2. **Spring Segmented Control** (`[data-ft-segmented]`):
   - Emits `ft:change` with `{ value, button }`. Uses physics spring easing `cubic-bezier(0.34, 1.36, 0.64, 1)`.
3. **Mechanical Slot-Roll CTA** (`.ft-slot-label` + `.ft-slot-track`):
   - Put two `<span>` children inside `.ft-slot-track` inside `.ft-btn`. Hover/focus smoothly rolls the twin label vertically in `240ms`.
4. **Numeric Odometer Roll** (`[data-ft-odometer="1,284"]`):
   - Call `FangoMotion.updateOdometer(el, '2,048')` to smoothly roll individual digit reels; snaps cleanly under `prefers-reduced-motion`.
5. **Optical Tick-Ruler Scrubber** (`[data-ft-ruler]` + `.ft-tick`):
   - Emits `ft:scrub` with `{ index, value }`. Active tick morphs `1px -> 22px` viewfinder with arrow-key support.
6. **Split Foreground/Shadow Parallax** (`.ft-stage-media[data-ft-parallax="10"]`):
   - Foreground image shifts softly opposite to the underlying `.ft-stage-media-shadow` plate on pointer move.
7. **Mask-Clip Reveal** (`[data-ft-reveal]`):
   - `IntersectionObserver` unveils sections cleanly via `clip-path: inset(0 0 18% 0) -> inset(0 0 0 0)` instead of generic float-up opacity fades.
8. **`LO-FI` Escape Hatch + Optional Mechanical Sound**:
   - Wire `[data-ft-lofi-toggle]` to toggle `<html data-lofi="true">`, flattening all grain, blur, and transitions instantly.
   - Tactile Web Audio clicks are **muted by default** (`FangoMotion.setSound(true)` enables subtle 18ms synthesized ticks with zero external audio files).

## React & Tailwind Usage

Copy `templates/react-adapters/useFangoMotion.ts` and `templates/react-adapters/FangoPrimitives.tsx` directly into your project (`SpotlightCard`, `SlotButton`, `SegmentedControl`, `SplitMediaStage`), and import `tokens.css` + `components.css` in your root layout.

# Signature Interaction Dissections & Minimal Reuse Recipes

Each entry isolates the single highest-identity interaction observed on the live site: its trigger, state transition, feedback, measured timing, mobile and `prefers-reduced-motion` behavior, and a zero-dependency CSS/JS recipe that adapts to React, Vue, Svelte, Astro, or vanilla HTML.

## 1. Markdown Sticky Chapter & Scroll Cue (`human-md`)
- **Trigger**: Scrolling past section anchors or selecting a chapter from the index pill.
- **State change**: Top bar reveals active `## section` marker right beside the vermilion brand dot; bottom vertical scroll line scales cleanly `scaleY(0) → scaleY(1) → scaleY(0)` by flipping `transform-origin` between top and bottom.
- **Measured timing**: `transform 500ms cubic-bezier(0.16, 1, 0.3, 1)`, `color 600ms cubic-bezier(0.16, 1, 0.3, 1)`, scroll cue `2200ms cubic-bezier(0.65, 0, 0.35, 1) infinite`.
- **Mobile & reduced motion**: Compact single-row sticky bar on `390px`; under `prefers-reduced-motion: reduce`, freeze scroll cue at `scaleY(1)` and update chapter text instantaneously.
- **Minimal reuse**:
```js
const io = new IntersectionObserver((entries) => {
  const hit = entries.find((e) => e.isIntersecting);
  if (hit) chapterLabel.textContent = '## ' + hit.target.dataset.chapter;
}, { rootMargin: '-35% 0px -55% 0px' });
document.querySelectorAll('[data-chapter]').forEach((el) => io.observe(el));
```

## 2. Peeling-Corner Sticker Card (`trevor-noah`)
- **Trigger**: Hovering or focusing a featured media card.
- **State change**: Bottom-right corner dog-ear grows from `22px` to `38px` while the card lifts `-4px` and tilts `-1.2deg`.
- **Measured timing**: `280ms cubic-bezier(0.22, 1, 0.36, 1)` with `filter: drop-shadow(0 8px 12px rgba(0, 0, 0, 0.35))`.
- **Mobile & reduced motion**: Keep the resting `22px` dog-ear visible on touch screens as a static tactile cue; disable tilt/size transition under reduced motion.
- **Minimal reuse**: Use `.ft-peel` from `templates/components.css`.

## 3. Architectural Index Row Shift (`lax-space`)
- **Trigger**: Hovering or selecting a numbered project row (`01`, `02`, `03`).
- **State change**: Left padding glides `+12px` with a subtle 5% dark wash while keeping `1px solid #000` hairlines razor-sharp; corner telemetry readout updates active index.
- **Measured timing**: `200ms ease-in-out` (81 measured UI transitions on source).
- **Mobile & reduced motion**: Keep full-width tap rows (`≥48px` height); swap padding glide for instant background highlight under reduced motion.
- **Minimal reuse**: Use `.ft-row` from `templates/components.css`.

## 4. Counter-Rotating Dashed Target Rings (`itom`)
- **Trigger**: Loading state or interactive hotspot focus.
- **State change**: Outer SVG dashed circle rotates clockwise (`10s linear`) while inner dashed circle spins counter-clockwise (`4s linear`) around a tabular percentage readout.
- **Measured timing**: `@keyframes ring-spin` `10s linear infinite`, `@keyframes ring-spin-reverse` `4s linear infinite`.
- **Mobile & reduced motion**: Render static concentric rings at `100%` when `prefers-reduced-motion: reduce` is active.
- **Minimal reuse**: Two stacked `<svg>` circles with `stroke-dasharray="10 8"` and `"6 7"` animated in opposite directions.

## 5. VHS Channel Picker + `LO-FI` Escape Hatch (`felix-rieseberg`)
- **Trigger**: Clicking a VHS tape spine or toggling the `LO-FI` pill.
- **State change**: Active tape slides left `-8px` with warm highlight, CRT channel OSD updates (`CH 01` → `CH 03`), and `LO-FI` switches the entire container to scanline-free high-contrast text mode.
- **Measured timing**: `opacity 200–450ms ease`, ambient CRT flicker `3300ms steps(1) infinite`.
- **Mobile & reduced motion**: Default to `LO-FI` clarity or surface the toggle immediately; disable `tvflick` completely under reduced motion.
- **Minimal reuse**: Toggle `data-lofi="true"` on the root container to swap CRT gradients/scanlines for flat `#141218` surface + `#efe9dc` ink.

## 6. Vertical Slot-Roll CTA Button (`lando-norris`)
- **Trigger**: Hovering or keyboard-focusing the acid-lime `STORE` button.
- **State change**: A stacked two-line label shifts `-50%` vertically inside an `overflow: hidden` window of height `1.1em`, giving a crisp mechanical flipboard feel.
- **Measured timing**: `240ms cubic-bezier(0.16, 1, 0.3, 1)`.
- **Mobile & reduced motion**: On touch or reduced motion, skip vertical translation and preserve instant contrast/outline feedback.
- **Minimal reuse**: Use `.ft-slot-label` + `.ft-slot-track` inside `.ft-btn` from `templates/components.css`.

## 7. Chamfered 45° Corner Tab & Chapter Rule (`charles-leclerc`)
- **Trigger**: Hovering a chamfered action button (`KNOW THE MAN`) or switching editorial chapters.
- **State change**: Button background fills cleanly (`#8ec0ef` → `#000016` or `#000016` → `#e4032e`) inside a 45° top-right diagonal clip-path; chapter indicator swaps beside a full-width `1px` rule.
- **Measured timing**: `180ms cubic-bezier(0.2, 0.8, 0.2, 1)`.
- **Mobile & reduced motion**: Preserve the `clip-path` geometry and crisp focus outline; disable fill transitions under reduced motion.
- **Minimal reuse**: Add `.ft-chamfer` to `.ft-btn` from `templates/components.css`.

## 8. Optical Tick-Ruler Scrubber (`rauno`)
- **Trigger**: Clicking a vertical tick mark or pressing Left/Right arrow keys.
- **State change**: Active tick morphs smoothly from a `1px × 14px` vertical hairline into a `24px × 14px` outlined rectangle while updating the active exhibition slide.
- **Measured timing**: `200ms ease-in-out` tick morph; `350ms` frame settle.
- **Mobile & reduced motion**: Keep each tick's hit target `≥24px` tall with generous gap; snap width immediately under reduced motion.
- **Minimal reuse**: Use `.ft-ruler` and `.ft-tick` with `aria-current="true"` from `templates/components.css`.

## 9. 120ms Hairline Instrument Row (`linear`)
- **Trigger**: Hovering or arrow-key navigating dense lists / command rows.
- **State change**: Row tint shifts from transparent to `rgba(255, 255, 255, 0.04)` while hairline border brightens from `8%` to `16%` white — zero scale bounce, zero layout shift.
- **Measured timing**: `120ms ease-out`.
- **Mobile & reduced motion**: Maintain `≥44px` tap row height; instant state swap under reduced motion.
- **Minimal reuse**: Pair `border: 1px solid rgba(255,255,255,0.08)` with `:hover` `rgba(255,255,255,0.16)` and `font-variant-numeric: tabular-nums`.

## 10. Moss-to-Paper Warm Surface Toggle (`daylight`)
- **Trigger**: Clicking the reading-mode toggle or interacting with the amber-framed newsletter card.
- **State change**: Surface transitions calmly between deep moss `#272819` (`#faf5f2` ink) and sunlit warm paper `#e8ded8` (`#17190f` ink) while keeping the `1.5px #ff9d00` amber anchor consistent.
- **Measured timing**: `220ms cubic-bezier(0.22, 1, 0.36, 1)`.
- **Mobile & reduced motion**: Pin the primary amber action button cleanly above mobile safe area; disable color transition duration under reduced motion.
- **Minimal reuse**: Switch `background: var(--taste-surface)` to `var(--taste-surface-alt)` (`#e8ded8`) and flip text to `#17190f`.

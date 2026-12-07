# Signature Interactions & REA Craft Dissections

Every entry below pairs surface interaction choreography with **REA (Reverse Engineer Anything)** runtime evidence captured on initial load via `rea capture-browser-scenario`, `rea inspect-web-page --include-script-sources`, and `rea export-web-scripts` (`2026-12-08`). All recreation recipes use **original geometry, CSS tokens, open-license fonts, and standard Web APIs** — zero copied photos, characters, 3D binaries, audio clips, or commercial fonts.

## HUMAN.md (`human-md`)

- **Source**: https://www.human-md.ai/
- **Archetype**: Klein Blue Markdown Manifesto
- **Motion Engine**: GSAP + ScrollTrigger + Lenis + Matter.js
- **Signature Interaction**: Markdown Sticky Chapter & Vermilion Scroll Pulse
  - **Trigger**: Scroll past hero threshold or hover index pill / manifesto blockquote rows
  - **State Change**: Top bar swaps to show active `## section` marker beside the brand dot; index pill scales smoothly while a vertical hairline cue scales Y 0→1→0
  - **Feedback & Timing**: 500ms cubic-bezier(0.16, 1, 0.3, 1) transform + 600ms color shift; subtle stepped grain holds the flat blue wall tactile (`transform 500ms cubic-bezier(0.16,1,0.3,1); scroll cue 2200ms cubic-bezier(0.65,0,0.35,1) infinite`)
  - **Mobile & Reduced Motion**: On narrow viewports the mixed lockup scales fluidly and stacks above the travertine band; prefers-reduced-motion freezes grain and scroll cue at resting opacity.
- **Visual Layers & Asset Craft**: Foreground cutouts mount separately from cast shadows (home-stool.webp + home-stool-shadow-floor.webp + home-stool-shadow-wall.webp; home-lamp.webp + home-lamp-shadow.webp in .h-sh layers). Character action frames (letters/ask.webp, bow.webp, m1..m4.webp, reach.webp) decode onto an offscreen Canvas 2D bitmap (imageSmoothingQuality="high") and upload to a WebGL TEXTURE_2D shader with u.masked alpha compositing and 122 CSS mask/clip-path hooks.
- **Interaction State Machine**: Lenis normalizes wheel inertia -> GSAP ScrollTrigger scrubs room layers and triggers active ## chapter updates -> pointer/scroll events drive masked figure frames and Matter.js 60fps rigid-body props; prefers-reduced-motion (3 guards in bundle) freezes kinetic layers.
- **Original Recreation Recipe (Zero Source Assets)**: Split any foreground geometric subject from its cast shadow into two layers (foreground SVG/cutout + soft CSS radial-gradient or multiply-blended shadow plate with subtle vertical parallax offset). For frame-stepped characters, swap original geometric SVG poses or Canvas 2D frames via IntersectionObserver/ScrollTrigger rather than shipping heavy MP4s.
- **Verified Evidence**: REA inspect-web-page & export-web-scripts on https://www.human-md.ai/ (assets/index-BWodrEjC.js, 46 resources, 2026-12-08).
- **Evidence Boundaries**: Confirmed: GSAP, ScrollTrigger, Lenis, Matter.js fields, WebGL TEXTURE_2D masked pipeline, split shadow WebPs, m1..m4 & letters/*.webp. Unconfirmed: original authoring tool used to render WebP plates.

## Trevor Noah (`trevor-noah`)

- **Source**: https://www.trevornoah.com/
- **Archetype**: Cutout Editorial Stage
- **Motion Engine**: GSAP 3.14.2 + ScrollTrigger + SplitText + Three.js
- **Signature Interaction**: Peeling-Corner Sticker Card & Overlapping Pill Depth
  - **Trigger**: Hover or focus on media thumbnail card or tilted topic pill
  - **State Change**: Corner dog-ear fold expands smoothly from 22px to 36px while card lifts -4px with deepened drop-shadow; tilted pill straightens by 3deg
  - **Feedback & Timing**: Tactile paper-peel affordance using CSS linear-gradient fold triangle + filter drop-shadow (`transform & clip 280ms cubic-bezier(0.22, 1, 0.36, 1)`)
  - **Mobile & Reduced Motion**: On touch devices the peel corner stays visible as a static cue; prefers-reduced-motion disables tilt and lift transitions.
- **Visual Layers & Asset Craft**: Full-viewport Three.js canvas renders 15 lightweight optimized .glb props (book, mic, player, clouds, earth, etc.) floating behind crisp Webflow cutout WebP cards (Mask group*.webp), layered with an SVG #cp-blur filter and bold 60px pill chrome.
- **Interaction State Machine**: Font Loading API gate (5000ms timeout setting FONTS_LOADED) -> ScrollTrigger + Lenis orchestrate 3D prop positions and SplitText heading reveals; 4 prefers-reduced-motion checks disable motion. (Proposed original CSS card recreation: 22px -> 36px 45deg fold over 280ms.)
- **Original Recreation Recipe (Zero Source Assets)**: Recreate the tactile cutout card in pure CSS using .ft-peel (proposed recreation: ::after linear-gradient fold triangle growing from 22px to 36px with filter: drop-shadow(0 8px 12px rgba(0,0,0,.35))). Replace 3D GLB props with 2-3 lightweight geometric SVG floaters that stay static under reduced motion.
- **Verified Evidence**: REA capture-browser-scenario & export-web-scripts on https://www.trevornoah.com/ (8 scripts, 76 media assets including 15 .glb models, 2026-12-08).
- **Evidence Boundaries**: Confirmed (REA initial load + exported bundles): GSAP 3.14.2/ScrollTrigger/SplitText/Flip/Lenis, Three.js, 15 GLB URLs, Font Loading API 5000ms gate. Unconfirmed: custom shader source beyond minified bundle. Proposed recreation parameter: .ft-peel 22px->36px CSS fold.

## LAX SPACE (`lax-space`)

- **Source**: https://www.laxspace.co/
- **Archetype**: Architectural Raw Concrete
- **Motion Engine**: Three.js (R3F) + rAF Camera Damping + CSS 200ms
- **Signature Interaction**: 3D Spatial Orbit HUD & Sharp Inversion Index
  - **Trigger**: Drag/scroll 3D object, press [Tab] for Orbit / [Space] for Rewind, or hover project index rows
  - **State Change**: Telemetry counters increment in real time; project row smoothly shifts right by 10px while revealing `// Branding // Design // FE Dev` metadata and crisp thumbnail preview
  - **Feedback & Timing**: Instant 200ms ease-in-out fill inversion on sharp rectangular CTAs; zero bounce or rubbery overshoot (`UI state 200ms ease-in-out; spatial panel shift 500ms ease-in-out`)
  - **Mobile & Reduced Motion**: Mobile simplifies the 3D scene to a clean vertical concrete poster with a full-width #333 View Works button; prefers-reduced-motion disables auto-rotation and row slides.
- **Visual Layers & Asset Craft**: Matte concrete #cbcbcb canvas bounded by 0px-radius 1px solid #000 hairlines, framing an interactive Three.js canvas masked through cutout.svg and paired with Sandbox.webm plus monospace corner HUD telemetry.
- **Interaction State Machine**: Pointer coordinates damp PerspectiveCamera zoom/orbit via requestAnimationFrame (zoomToCursor in exported Three.js bundle); DOM index rows shift +10px right in 200ms ease-in-out while keeping 1px grid rules sharp.
- **Original Recreation Recipe (Zero Source Assets)**: Use a strict 0px corner grammar with 1px solid #000 dividers on #cbcbcb ground, frame one focal visual using CSS clip-path/mask-image, and pair it with proposed .ft-row hover shift (+10px right) and a tabular-nums corner status bar.
- **Verified Evidence**: REA capture-browser-scenario & export-web-scripts on https://www.laxspace.co/ (16 scripts, 1.34 MB, cutout.svg, Sandbox.webm, 2026-12-08).
- **Evidence Boundaries**: Confirmed (REA initial load + exported bundles): Next.js, Three.js GLTFLoader/PerspectiveCamera zoomToCursor, cutout.svg, Sandbox.webm. Unconfirmed: secondary project-page 3D models loaded lazily after navigation. Proposed recreation parameter: .ft-row +10px right hover nudge.

## ITom (`itom`)

- **Source**: https://itomdev.com/
- **Archetype**: Hand-Drawn Paper Diorama
- **Motion Engine**: Three.js ShaderMaterial + GSAP + Web Audio Foley
- **Signature Interaction**: Counter-Rotating Dashed Ring & Sticker Door Hover
  - **Trigger**: Preload progress, hover/click on interactive scene door or vinyl sticker badges
  - **State Change**: Outer dashed ring rotates clockwise over 10s while inner dashed ring spins counter-clockwise in 4s; hovering a vinyl badge tilts and pops it forward with crisp shadow
  - **Feedback & Timing**: Clear contrast between monochrome sketch environment and saturated interactive stickers; optional audio toggle in bottom torn-paper bar (`ring-spin 10s linear infinite; ring-spin-reverse 4s linear infinite; sticker hover 200ms ease-out`)
  - **Mobile & Reduced Motion**: Mobile crops cleanly onto the central doorway with tap-to-enter guidance; prefers-reduced-motion pauses ring spin and shows a static completed ring.
- **Visual Layers & Asset Craft**: Constructs an interactive paper corridor from paired monochrome-sketch and painted WebP textures (door_left_sketch.webp, drzwikontakt_painted.webp, floor_paper.webp, wall_bricks_2.webp) rendered via Three.js ShaderMaterial & raycasted Sprite planes, backed by 8 tactile foley clips (pencil.mp3, turningpages.ogg, door creak/open/close, papersound.mp3, tear.mp3).
- **Interaction State Machine**: Counter-rotating SVG dashed target rings (10s CW / 4s CCW) mark loading -> clicking entrance door triggers door foley and camera dolly -> raycasted corridor door hover swaps sketch texture to painted highlight; audio toggle stays explicit.
- **Original Recreation Recipe (Zero Source Assets)**: Stack two original geometric SVG layers (monochrome wireframe top, colored fill underneath) and reveal the colored layer on hover via opacity or clip-path; pair with counter-rotating dashed SVG rings (static under prefers-reduced-motion) and optional muted-by-default click audio.
- **Verified Evidence**: REA capture-browser-scenario & export-web-scripts on https://itomdev.com/ (assets/index-BWgbYKJh.js, 20+ textures/**/*.webp, 8 sounds/*.mp3|ogg, 2026-12-08).
- **Evidence Boundaries**: Confirmed: Three.js ShaderMaterial/RawShaderMaterial, Sprite raycasting, GSAP ScrollTrigger, paired WebP texture filenames, 8 audio clips. Unconfirmed: CMS Sanity fields behind private API responses.

## Felix Rieseberg (`felix-rieseberg`)

- **Source**: https://felixrieseberg.com/
- **Archetype**: Nocturnal CRT Desk & VHS Tape
- **Motion Engine**: Baked 3D CRT Scene + CSS tvflick + LO-FI Toggle
- **Signature Interaction**: VHS Spine Selector & LO-FI Mode Escape Hatch
  - **Trigger**: Click/hover VHS tape spine to switch CRT channel, or toggle bottom-right LO-FI pill
  - **State Change**: Selected VHS spine slides out 14px with amber highlight, CRT OSD switches channel readout (`CH 01` → `CH 04`), and LO-FI toggles cleanly between immersive CRT and pure readable text
  - **Feedback & Timing**: Crisp 200ms opacity/slide transitions paired with subtle phosphor glow and accessible keyboard navigation (`opacity 200-450ms ease; CRT flicker 3300ms steps(1) infinite`)
  - **Mobile & Reduced Motion**: Mobile offers fast access to LO-FI readable view; prefers-reduced-motion halts tvflick scanline jitter and snaps channel switches.
- **Visual Layers & Asset Craft**: Pairs a lightweight Ghost editorial shell with an embedded 3D desk scene (berlin-monitor-scene.pages.dev) using baked AVIF PBR maps (wood.avif, relief.avif, micro.avif, linen.avif, plaster.avif), a city window depth parallax pair (windows.png + depth.png), VHS channel scripts, and CSS phosphor scanline overlays.
- **Interaction State Machine**: Clicking a VHS tape spine translates it -8px and loads the corresponding channel script on the CRT screen (CH 01..03) -> clicking the LO-FI pill toggles data-lofi="true", stripping 3D/scanlines/flicker into flat #141218 surface + #efe9dc high-contrast reading mode.
- **Original Recreation Recipe (Zero Source Assets)**: Create a CSS-only CRT frame using radial-gradient phosphor vignette + repeating-linear-gradient 2px scanlines and a -8px translateX spine selector, and always wire a root data-lofi="true" toggle (plus prefers-reduced-motion) that flattens all CRT effects.
- **Verified Evidence**: REA capture-browser-scenario & export-web-scripts on https://felixrieseberg.com/ (11 scripts, 86 media assets incl. berlin-monitor-scene.pages.dev AVIF & depth.png, 2026-12-08).
- **Evidence Boundaries**: Confirmed: Ghost CMS, berlin-monitor-scene AVIF material maps, depth.png parallax pair, VHS channel scripts, LO-FI toggle. Unconfirmed: cross-origin WebGL shader internals inside external pages.dev iframe scripts not inline-exported under main-origin filter.

## Lando Norris (`lando-norris`)

- **Source**: https://landonorris.com/
- **Archetype**: Tactical Acid-Lime Telemetry
- **Motion Engine**: GSAP + ScrollTrigger + Rive WASM + Three.js PBR
- **Signature Interaction**: Dual-Line Marquee Ticker & Folder-Tab Telemetry Card
  - **Trigger**: Hover primary STORE CTA or inspect bottom-left notched telemetry widget
  - **State Change**: Button label rolls vertically into its uppercase twin (`Store` → `STORE`) inside an overflow-hidden slot while the lime glow tightens; telemetry card highlights next event slot
  - **Feedback & Timing**: Crisp mechanical slot-roll typography swap with high-contrast #111112 on #d2ff00 (`slot roll 240ms cubic-bezier(0.16, 1, 0.3, 1)`)
  - **Mobile & Reduced Motion**: Mobile collapses hero badges cleanly into a top bar; prefers-reduced-motion swaps to instant contrast shift without vertical label roll.
- **Visual Layers & Asset Craft**: Combines Three.js PBR .glb models (helmet-21.glb, disco-02.glb, tracks-06-test.glb with split BaseColor/Normal/Roughness/Metallic/Matcap/Shadow WebPs), 8 interactive Rive WASM canvases (page-transition.riv, btn-ui.riv, signature.riv, circuits.riv), and custom SVG masks (ln4-footer-mask-desktop.svg, ln-calendar-track-mask.svg) over alternating #282c20 olive-charcoal and #f4f4ed bone bands.
- **Interaction State Machine**: Rive state machine plays route transition curtain -> GSAP ScrollTrigger (19 triggers) + Lenis sync 3D helmet rotation and SplitText kinetic headlines -> hover/focus on acid-lime CTA drives a 240ms vertical slot-roll flipboard (-50% Y inside a 1.1em overflow window).
- **Original Recreation Recipe (Zero Source Assets)**: Capture the tactile energy with zero WASM/3D weight: use .ft-slot-label + .ft-slot-track for the 240ms vertical flipboard CTA, pair condensed uppercase Anton display with tabular-nums telemetry strips, and carve section boundaries with clean inline SVG clip-path/mask-image.
- **Verified Evidence**: REA capture-browser-scenario & export-web-scripts on https://landonorris.com/ (9 scripts, 251 media resources incl. 8 .riv, 3 .glb, PBR WebPs & SVG masks, 2026-12-08).
- **Evidence Boundaries**: Confirmed: GSAP/ScrollTrigger/SplitText, Three.js PBR GLBs, Rive WASM state machines, SVG masks, Web Audio hooks. Unconfirmed: internal Rive state-machine node graphs packed inside binary .riv files.

## Charles Leclerc (`charles-leclerc`)

- **Source**: https://charlesleclerc.com/en/
- **Archetype**: Notched Motorsport Editorial
- **Motion Engine**: GSAP + ScrollTrigger + SplitText + Lottie + Lenis
- **Signature Interaction**: Chamfered Notch Tab & Chapter Rule Reveal
  - **Trigger**: Hover chamfered action button (`KNOW THE MAN`) or open `CHAPTERS ∨` dropdown
  - **State Change**: Chamfered button fills from outline to solid #000016 with inverted #f1f1f1 text and sliding leading crosshair; chapter toggle flips a crimson dot indicator
  - **Feedback & Timing**: Precision European motorsport instrumentation feel with crisp 180ms cubic-bezier easing (`fill & shift 180ms cubic-bezier(0.2, 0.8, 0.2, 1)`)
  - **Mobile & Reduced Motion**: Mobile holds both top-left monogram notch and bottom-right ice-blue action notch locked to viewport edges; prefers-reduced-motion disables arrow slide.
- **Visual Layers & Asset Craft**: Consistent 45deg chamfered corner geometry across buttons and viewport-edge notched tabs over alternating #000016 midnight and #f1f1f1 editorial bands, anchored by 4 full-bleed progressive MP4 loops, a circuit-by-circuit helmet archive, and an embedded team-radio MP3 clip.
- **Interaction State Machine**: Lenis + ScrollTrigger pace chapter transitions and SplitText headline reveals across dark/light acts -> chamfered CTA fills cleanly (#8ec0ef -> #000016 or #000016 -> #e4032e) in 180ms cubic-bezier(0.2, 0.8, 0.2, 1) -> optional radio audio trigger on interaction.
- **Original Recreation Recipe (Zero Source Assets)**: Apply CSS clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%) (.ft-chamfer) to buttons and tabs, separate dark/light narrative chapters with full-width 1px rules, and reserve #e4032e strictly for hover/active highlights.
- **Verified Evidence**: REA capture-browser-scenario & export-web-scripts on https://charlesleclerc.com/en/ (6 scripts, 828 KB, 4 .mp4 + Radio-LEC.mp3, 2026-12-08).
- **Evidence Boundaries**: Confirmed: GSAP/ScrollTrigger/SplitText, Lottie, Lenis, progressive MP4s, Radio-LEC.mp3. Unconfirmed: gated subpage transitions behind cookie-consent state.

## Rauno Freiberg (`rauno`)

- **Source**: https://rauno.me/
- **Archetype**: Swiss Kinetic Gallery
- **Motion Engine**: Framer Motion Springs (damping: 30, stiffness: 400) + Web Audio
- **Signature Interaction**: Tick-Ruler Scrubber & Peek-Edge Exhibition Carousel
  - **Trigger**: Click/drag top tick-ruler or press Left/Right arrow keys
  - **State Change**: Active tick expands from a 1px vertical hairline into a 24px framed rectangle while the horizontal gallery smoothly glides to center the next exhibition frame
  - **Feedback & Timing**: Physical optical-instrument feel; adjacent slide always peeks 6-8% from the right edge to signal horizontal depth (`tick morph 200ms ease-in-out; frame transition 350ms cubic-bezier(0.22, 1, 0.36, 1)`)
  - **Mobile & Reduced Motion**: Touch swipe glides cleanly across frames; prefers-reduced-motion snaps slides instantaneously with crossfade.
- **Visual Layers & Asset Craft**: Pure DOM architecture (zero WebGL/canvas bloat) using Display-P3 tokens, frameless #ffffff exhibition cards resting on #ededed gallery mat, and top/bottom CSS mask-image linear-gradient fades (35 refs in bundle) so scrolling content dissolves into the gallery background without harsh clip lines.
- **Interaction State Machine**: Pointer X position over the tick-ruler feeds a symmetric neighbor-offset curve ([-48, -38.4, -24, 0, 24, 38.4, 48]) driven by a Framer Motion spring (damping: 30, stiffness: 400), morphing the active tick from 1px x 14px into a 24px x 14px outlined viewfinder with subtle Web Audio feedback and arrow-key parity.
- **Original Recreation Recipe (Zero Source Assets)**: Use .ft-ruler + .ft-tick (width: 1px -> 24px with aria-current="true") for the tactile scrubber, add mask-image: linear-gradient(to bottom, transparent, #000 10%, #000 90%, transparent) on scroll areas, and snap width cleanly under prefers-reduced-motion.
- **Verified Evidence**: REA capture-browser-scenario & export-web-scripts on https://rauno.me/ (17 chunks, 1.55 MB; verified spring params & maskImage in 767-4b6515b63bfd27c7.js, 2026-12-08).
- **Evidence Boundaries**: Confirmed: Framer Motion spring (30/400), neighbor offset array, CSS mask-image fades, Web Audio hooks, pure DOM exhibition architecture. Unconfirmed: unpublished essays behind private /craft routes not visited in capture.

## Linear (`linear`)

- **Source**: https://linear.app/
- **Archetype**: Obsidian Precision Instrument
- **Motion Engine**: CSS 120ms Hairline + View Transitions + Roving Keyboard Engine
- **Signature Interaction**: Keyboard-First Command Row & Hairline Focus Illumination
  - **Trigger**: Hover or arrow-key navigate across issue rows or press keyboard shortcut badge
  - **State Change**: Row background lifts from transparent to rgba(255,255,255,0.04) while border brightens from 8% to 16% white and inline action pills sharpen to full opacity
  - **Feedback & Timing**: Instantaneous 120ms instrument response with zero layout shift and tabular-nums alignment (`background & border 120ms ease-out`)
  - **Mobile & Reduced Motion**: Touch targets maintain ≥40px row height; prefers-reduced-motion holds state colors identical with 0ms transitions.
- **Visual Layers & Asset Craft**: Pure DOM + razor-sharp inline SVGs layered across obsidian #08090a and #0f1011 elevation steps separated solely by 1px translucent white hairlines (rgba(255,255,255,0.08)), paired with CSS mask-image gradient fades across 70 loaded stylesheets so tall UI panels dissolve smoothly into the dark ground.
- **Interaction State Machine**: Custom keyboard focus manager (highlightedIndex, loopFocus, physical digit shortcut relay) + pointer hover illuminate rows (transparent -> rgba(255,255,255,0.04), border 8% -> 16%) in 120ms ease-out with zero scale bounce; reactive matchMedia(prefers-reduced-motion) store strips all animations globally.
- **Original Recreation Recipe (Zero Source Assets)**: Pair border: 1px solid rgba(255,255,255,0.08) with 120ms ease-out :hover/:focus-visible brightening (bg 0.04, border 0.16), enforce tabular-nums on metadata, add arrow-key roving focus, and use mask-image: linear-gradient(to bottom, #000 72%, transparent) to blend dense UI panels into dark grounds.
- **Verified Evidence**: REA capture-browser-scenario & export-web-scripts on https://linear.app/ (326 chunks, 70 CSS sheets; verified BTzdTcip.js, BEisajSy.js, BLhn15bU.js, 2026-12-08).
- **Evidence Boundaries**: Confirmed (REA initial load + exported bundles): startViewTransition, roving keyboard engine (highlightedIndex/loopFocus/relayKeyboardEvent in BTzdTcip.js & BEisajSy.js), global reduced-motion store (BLhn15bU.js), InterVariable & Berkeley Mono fonts. Unconfirmed: authenticated in-app sync engine and unrendered CSS rule totals.

## Daylight Computer (`daylight`)

- **Source**: https://daylightcomputer.com/
- **Archetype**: Warm Daylight Editorial Hardware
- **Motion Engine**: GSAP + ScrollTrigger + Canvas 2D WebP Frame Scrubber
- **Signature Interaction**: Warm Amber Card Focus & Sunlight Paper Reveal
  - **Trigger**: Hover/focus ORDER CTA or dismiss/expand the floating amber-bordered Newsletter overlay
  - **State Change**: Amber button warms brightness (+6%) and compresses gently on press (scale 0.985); floating card smoothly expands with a 2px #ff9d00 border illumination
  - **Feedback & Timing**: Calm, tactile analog-hardware feedback matching the distraction-free positioning (`220ms cubic-bezier(0.22, 1, 0.36, 1)`)
  - **Mobile & Reduced Motion**: Mobile pins the amber CTA cleanly to the bottom safe area; prefers-reduced-motion removes scale animations while preserving high-contrast amber focus rings.
- **Visual Layers & Asset Craft**: Instead of a stuttery scroll-seeked MP4, the hero preloads 43+ compressed WebP frames (Comp_00008.webp..Comp_00164.webp) and paints them onto an inset 14px rounded <canvas> using aspect-ratio object-fit: cover math, overlaid with translucent moss pills (#18190f@80%, #434626@90%), 1.5px #ff9d00 amber borders, and sunlit paper #e8ded8 reading bands.
- **Interaction State Machine**: Scroll progress maps via GSAP ScrollTrigger to the active WebP frame index and paints via requestAnimationFrame drawImage gate -> reading sections shift calmly from deep moss #272819 to paper #e8ded8 -> #ff9d00 CTA warms +6% on hover and presses to scale(0.985) in 220ms.
- **Original Recreation Recipe (Zero Source Assets)**: Preload 24-48 small WebP frames (or original geometric keyframes) and draw the scroll-mapped frame onto a <canvas> with cover-fit math inside rAF, freezing at frame 0 under prefers-reduced-motion. Frame floating cards with rgba(24,25,15,0.82), backdrop-filter: blur(12px), and 1.5px solid #ff9d00.
- **Verified Evidence**: REA capture-browser-scenario & export-web-scripts on https://daylightcomputer.com/ (78 scripts, 43+ Comp_00*.webp frames, 4326.*.js drawImage loop, 2026-12-08).
- **Evidence Boundaries**: Confirmed: GSAP/ScrollTrigger, Canvas 2D WebP sequence scrubber (Comp_00008..00164), hls.min.js, warm moss/paper tokens. Unconfirmed: Shopify checkout iframe internals beyond storefront embed.

# Cross-Site Taste Rules & REA Evidence Matrix

## 1. Source Registry

All 10 presets are measured live in Chromium and reverse-engineered with **REA (Reverse Engineer Anything)** (`2026-12-08`). No duplicate URLs are analyzed twice.

| # | Site | URL | Category | Archetype |
|---|---|---|---|---|
| 1 | HUMAN.md | https://www.human-md.ai/ | Owner Pick | Klein Blue Markdown Manifesto |
| 2 | Trevor Noah | https://www.trevornoah.com/ | Video Case #1 | Cutout Editorial Stage |
| 3 | LAX SPACE | https://www.laxspace.co/ | Video Case #2 | Architectural Raw Concrete |
| 4 | ITom | https://itomdev.com/ | Video Case #3 | Hand-Drawn Paper Diorama |
| 5 | Felix Rieseberg | https://felixrieseberg.com/ | Video Case #4 | Nocturnal CRT Desk & VHS Tape |
| 6 | Lando Norris | https://landonorris.com/ | Comment Bonus | Tactical Acid-Lime Telemetry |
| 7 | Charles Leclerc | https://charlesleclerc.com/en/ | Comment Bonus | Notched Motorsport Editorial |
| 8 | Rauno Freiberg | https://rauno.me/ | Benchmark | Swiss Kinetic Gallery |
| 9 | Linear | https://linear.app/ | Benchmark | Obsidian Precision Instrument |
| 10 | Daylight Computer | https://daylightcomputer.com/ | Benchmark | Warm Daylight Editorial Hardware |

---

## 2. Reusable Cross-Site Design Rules

Multiple sites share studio lineage (Trevor Noah and Lando Norris are both Off+Brand Webflow builds; HUMAN.md, Trevor Noah, Lando Norris, and Charles Leclerc all combine GSAP ScrollTrigger with Lenis). Use the concrete engineering rules below when applying any preset:

| Pattern | Observed In | Guidance | Executable Rule |
|---|---|---|---|
| Tinted bone/cream ink on dark ground (`#f4efe8`, `#f9fcf4`, `#f7f8f8`, `#efe9dc`, `#faf5f2`) | `human-md`, `trevor-noah`, `linear`, `felix-rieseberg`, `daylight` | **Adopt** | Use warm or tinted off-white text on dark surfaces to reduce halation instead of raw `#ffffff`. |
| Single high-voltage accent <=10% viewport (`#fc4109`, `#ff9bb4`, `#d2ff00`, `#e4032e`, `#ff9d00`, `#ffff02`) | All 10 sites | **Adopt** | Commit to one chromatic punctuation hue; never dilute with rainbow gradients or multi-color icon rows. |
| Hairline structural borders (`1px solid rgba(255,255,255,0.08)` or `1px solid #000`) | `linear`, `lax-space`, `charles-leclerc`, `rauno` | **Adopt** | Define hierarchy with crisp 1px borders before reaching for soft shadows. |
| Literal structural metadata chrome (`## chapter`, `// DESIGN // CODE`, `ENG-926`, `01 / 13`) | `human-md`, `lax-space`, `linear`, `rauno` | **Adopt** | Pair expressive display headlines with `10–13px` `tabular-nums` monospace or tracked uppercase telemetry. |
| Split foreground + shadow plates | `human-md`, `lando-norris` | **Adopt (Original Assets)** | Decouple foreground subjects from their cast floor/wall shadow layers so parallax motion never clips a hard box shadow. |
| Accessible `LO-FI` / reduced-motion escape hatch | `felix-rieseberg`, `linear`, `rauno` | **Adopt** | Whenever using CRT scanlines, WebGL scenes, or scroll-linked scrubbers, ship an immediate zero-motion fallback and honor `prefers-reduced-motion`. |
| Dual-polarity light/dark band alternation | `lando-norris`, `charles-leclerc`, `daylight` | **Scoped (Editorial)** | Flip polarity cleanly between hero and reading chapters when the page has distinct narrative acts. |
| Full-viewport 3D WebGL hero scenes (`<canvas>` occupying 100% first screen) | `lax-space`, `itom`, `felix-rieseberg`, `lando-norris` | **Tone Down** | Reuse the palette, lighting, HUD, and typography in lightweight CSS/SVG first; reserve WebGL strictly for interactive sandboxes with an HTML fallback. |
| Sketch/hand-drawn display fonts (`Cabin Sketch`) | `itom` | **Tone Down** | Limit sketch display faces to short headings (<=4 words) paired with clean `Inter` body text; never use for dense UI or data tables. |
| Blocking percentage preloaders hiding the first screen for 4–8 seconds | `trevor-noah`, `lax-space`, `itom`, `lando-norris`, `charles-leclerc` | **Avoid** | Never block first contentful paint behind a forced splash screen on product, docs, or blog pages. Render real typography immediately. |
| Unthrottled scroll-jacking without keyboard/reduced-motion bypass | `human-md`, `charles-leclerc`, `lando-norris` | **Avoid** | Prefer native scrolling with CSS `scroll-behavior` and `IntersectionObserver` triggers; disable custom scroll momentum under `prefers-reduced-motion`. |

---

## 3. REA-Verified Tech Stack & Motion Matrix

Every entry distinguishes runtime-verified facts (**Confirmed** via live DOM, network capture, and REA-exported JS bundles on `2026-12-08`) from architecture-level estimates (**Inferred**).

| Site | Framework / Platform | Motion & Interaction Engine | Visual Layers & Rendering | Minimal Stack-Agnostic Reuse |
|---|---|---|---|---|
| `human-md` | Vite SPA on Vercel (**Confirmed**) | GSAP + ScrollTrigger + Lenis + Matter.js (**Confirmed**) | Split floor/wall WebP shadow cutouts + Canvas 2D -> WebGL `TEXTURE_2D` masked action frames (**Confirmed**) | CSS `:root` palette + sticky `IntersectionObserver` `##` header + separated foreground/shadow layers |
| `trevor-noah` | Webflow + OFF+BRAND Vercel bundle (**Confirmed**) | GSAP 3.14.2 + ScrollTrigger + SplitText + Flip + Lenis (**Confirmed**) | Three.js 15 `.glb` props + cutout WebPs + SVG `#cp-blur` + 5s font gate (**Confirmed**) | CSS `60px` pills + `.ft-peel` dog-ear fold (`22px -> 38px`) + crisp `drop-shadow` |
| `lax-space` | Next.js App Router (**Confirmed**) | Three.js `zoomToCursor` rAF damping + CSS 200ms/500ms (**Confirmed**) | Three.js `GLTFLoader` + `cutout.svg` vector mask + `Sandbox.webm` (**Confirmed**) | `0px` radius, `1px solid #000`, `DESIGN — CODE` flex divider, monospace corner HUD |
| `itom` | Vite SPA (**Confirmed**) | Three.js raycasted `THREE.Sprite` + GSAP/ScrollTrigger (**Confirmed**) | Three.js `ShaderMaterial` + paired sketch/painted WebP doors + 8 foley audio files (**Confirmed**) | Concentric dashed SVG circles + monochrome paper ground with selective accent badges |
| `felix-rieseberg` | Ghost CMS + Cloudflare Pages 3D desk (**Confirmed**) | VHS channel script + CSS `tvflick` + `LO-FI` toggle (**Confirmed**) | Baked AVIF PBR desk maps + depth-map city window parallax + CRT scanlines (**Confirmed**) | Radial phosphor gradient + `repeating-linear-gradient` scanlines + `data-lofi` toggle |
| `lando-norris` | Webflow + OFF+BRAND bundle (**Confirmed**) | GSAP + ScrollTrigger + SplitText + 8 Rive WASM `.riv` state machines (**Confirmed**) | Three.js PBR `.glb` models + WebP matcap/shadow maps + SVG section masks (**Confirmed**) | Overflow-hidden vertical slot-roll label CTA + `#282c20` / `#d2ff00` palette + condensed display |
| `charles-leclerc` | WordPress + Cloudflare APO (**Confirmed**) | GSAP + ScrollTrigger + SplitText + Lottie + Lenis (**Confirmed**) | 4 progressive `.mp4` chapters + helmet archive + F1 radio MP3 + 45 deg chamfered `clip-path` (**Confirmed**) | CSS `clip-path` 45 deg chamfered buttons + notched tabs + `1px solid #000016` rules |
| `rauno` | Next.js Pages Router (**Confirmed**) | Framer Motion spring (`damping: 30, stiffness: 400`, symmetric curve `[-48..-24..0..24..48]`) (**Confirmed**) | Display-P3 `:root` tokens + 35 CSS `mask-image` scroll fades + Web Audio clicks (**Confirmed**) | CSS flexbox tick-ruler scrubber (`1px -> 24px`) + pure `#fff` frameless slides on `#ededed` |
| `linear` | Next.js (**Confirmed**) | `startViewTransition` + custom roving-focus keyboard engine (`highlightedIndex`, `loopFocus`) (**Confirmed**) | CSS `mask-image` horizon fades across 70 stylesheets + global reactive `prefers-reduced-motion` store + `InterVariable` & `Berkeley Mono` (**Confirmed**) | `#08090a` / `#0f1011` surface steps + `1px rgba(255,255,255,0.08)` hairlines + `tabular-nums` rows |
| `daylight` | Next.js App Router (`basement.studio`) (**Confirmed**) | GSAP + ScrollTrigger + `LoadPageCanvas` scroll scrubber (**Confirmed**) | Canvas 2D scrubbing 43+ preloaded WebP hero frames + `hls.min.js` video (**Confirmed**) | 14px inset rounded frame + `#18190f` moss / `#e8ded8` paper + `1.5px solid #ff9d00` amber cards |

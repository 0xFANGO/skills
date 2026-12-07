# Curated Taste Rules, Provenance, and Tech Stack Evidence

All measurements were captured in Chromium (`1440×900` desktop + `390×844` mobile) on `2026-12-08`. Each case links to its live URL and an interactive pan-and-zoom reference canvas under `docs/fango-taste/taste/<slug>/index.html`.

## 1. Source Provenance Registry

No duplicate page URLs are analyzed twice. Entries distinguish primary showcased video cases, author-comment bonus picks, owner-requested cases, and curated archetype benchmarks.

| # | Site | URL | Category | Source Trace | Archetype |
|---|---|---|---|---|---|
| 1 | HUMAN.md | https://www.human-md.ai/ | Owner Pick | Explicitly requested (`human-md.ai`) | Klein Blue Markdown Manifesto |
| 2 | Trevor Noah | https://www.trevornoah.com/ | Video Case #1 | Author-confirmed video case #1 | Cutout Editorial Stage |
| 3 | LAX SPACE | https://www.laxspace.co/ | Video Case #2 | Author-confirmed video case #2 | Architectural Raw Concrete |
| 4 | ITom | https://itomdev.com/ | Video Case #3 | Author-confirmed video case #3 | Hand-Drawn Paper Diorama |
| 5 | Felix Rieseberg | https://felixrieseberg.com/ | Video Case #4 | Featured developer portfolio case | Nocturnal CRT Desk & VHS Tape |
| 6 | Lando Norris | https://landonorris.com/ | Comment Bonus | Author-comment bonus recommendation | Tactical Acid-Lime Telemetry |
| 7 | Charles Leclerc | https://charlesleclerc.com/en/ | Comment Bonus | Author-comment bonus recommendation | Notched Motorsport Editorial |
| 8 | Rauno Freiberg | https://rauno.me/ | Benchmark | Curated Swiss interaction benchmark | Swiss Kinetic Gallery |
| 9 | Linear | https://linear.app/ | Benchmark | Curated precision dark SaaS benchmark | Obsidian Precision Instrument |
| 10 | Daylight Computer | https://daylightcomputer.com/ | Benchmark | Curated warm editorial hardware benchmark | Warm Daylight Editorial Hardware |

## 2. Deduplicated Cross-Site Patterns (Keep / Weaken / Drop)

Multiple sites share studio lineage (for example, Trevor Noah and Lando Norris are both Off+Brand Webflow builds; HUMAN.md, Lando Norris, and Charles Leclerc all use Lenis smooth scroll). Repeating techniques are merged below into clear engineering decisions.

| Pattern Observed | Appears In | Default Decision | Executable Rule & Boundaries |
|---|---|---|---|
| Tinted bone/cream ink on dark ground (`#f4efe8`, `#f9fcf4`, `#f7f8f8`, `#efe9dc`, `#faf5f2`) | `human-md`, `trevor-noah`, `linear`, `felix-rieseberg`, `daylight` | **Keep** | Use warm or tinted off-white text on dark surfaces to eliminate harsh halation. |
| Single high-voltage accent ≤10% viewport (`#fc4109`, `#ff9bb4`, `#d2ff00`, `#e4032e`, `#ff9d00`, `#ffff02`) | All 10 cases | **Keep** | Commit to one primary chromatic punctuation hue; never dilute with rainbow gradients or multi-color icon rows. |
| Hairline structural borders (`1px solid rgba(255,255,255,0.08)` or `1px solid #000`) | `linear`, `lax-space`, `charles-leclerc`, `rauno` | **Keep** | Use 1px crisp borders to define layout rhythm before reaching for box shadows. |
| Literal structural metadata chrome (`## chapter`, `// DESIGN // CODE`, `ENG-926`, `01 / 13`) | `human-md`, `lax-space`, `linear`, `rauno` | **Keep** | Pair expressive display headlines with `10–13px` tabular-nums monospace or tracked uppercase telemetry. |
| Accessible `LO-FI` / reduced-motion escape hatch for heavy visual scenes | `felix-rieseberg` | **Keep** | Whenever using CRT, WebGL, or ambient grain, ship an immediate zero-motion readable toggle. |
| Dual-polarity light/dark band alternation | `lando-norris`, `charles-leclerc`, `daylight` | **Keep (Editorial)** | Use clean polarity flips between hero and reading chapters when the page has distinct narrative acts. |
| Full-viewport 3D WebGL hero scenes (`<canvas>` occupying 100% first screen) | `lax-space`, `itom`, `felix-rieseberg`, `lando-norris` | **Weaken** | Keep the visual language (palette, lighting, HUD, typography) in lightweight CSS/SVG; reserve WebGL strictly for interactive sandboxes with HTML fallback. |
| Sketch/hand-drawn display fonts (`Cabin Sketch`) | `itom` | **Weaken** | Restrict sketch display faces to short headings (≤4 words) paired with clean `Inter` body text; never use for dense UI or data tables. |
| Blocking percentage preloaders hiding the first screen for 4–8 seconds | `trevor-noah`, `lax-space`, `itom`, `lando-norris`, `charles-leclerc` | **Drop** | Never block first contentful paint behind a forced splash screen on everyday product, docs, or blog pages. Show real typography immediately. |
| Unthrottled scroll-jacking without keyboard/reduced-motion bypass | `human-md`, `charles-leclerc`, `lando-norris` | **Drop** | Prefer native scrolling with CSS `scroll-behavior` and `IntersectionObserver` triggers; disable custom scroll momentum under `prefers-reduced-motion`. |

## 3. Tech Stack Evidence Matrix

Every technical claim distinguishes runtime-verified facts (`Confirmed`), architecture-level estimates (`Inferred`), and unverified internals (`Unknown`).

| Site | Framework / Platform | Motion / Scroll | Rendering | Evidence | Minimal Stack-Agnostic Reuse |
|---|---|---|---|---|---|
| `human-md` | Vercel Static / Vite SPA (**Confirmed**) | Lenis (**Confirmed**), CSS `@keyframes` (**Confirmed**) | DOM + 1 `<canvas>` (**Confirmed**) | Vercel headers, `html.lenis`, Vite asset hashes, CSS keyframes `grain`/`hint` | Pure CSS `:root` colors + sticky `IntersectionObserver` `##` header + Google Fonts (`Bricolage Grotesque`, `Instrument Serif`, `Cutive Mono`) |
| `trevor-noah` | Webflow (**Confirmed**) + Vercel helper (**Confirmed**) | Scroll choreography (**Inferred**: GSAP) | DOM + 1 `<canvas>` + SVG `#cp-blur` (**Confirmed**) | `window.Webflow`, `cdn.prod.website-files.com`, `filter: url(#cp-blur)` | CSS `border-radius: 60px` pills + `::after` peeling corner fold + `drop-shadow(0 8px 12px rgba(0,0,0,.35))` |
| `lax-space` | Next.js on Vercel (**Confirmed**) | CSS `200ms`/`500ms ease-in-out` (**Confirmed**) | 1 `<canvas>` 3D + 1 `<video>` (**Confirmed**) | `/_next/` bundles, Vercel cache headers, `81` measured transitions | CSS `0px` radius, `1px solid #000`, flex `DESIGN — CODE` horizon divider, monospace corner HUD |
| `itom` | Custom SPA + Sanity + Tailwind (**Confirmed**) | GSAP + Lenis (**Confirmed**), CSS ring spin (**Confirmed**) | 1 `<canvas>` diorama (**Confirmed**) | Bundle tokens (`gsap`, `lenis`, `tailwind`, `sanity`), `@keyframes ring-spin` | Two concentric SVG dashed circles with opposite CSS rotation + monochrome page with selective color badges |
| `felix-rieseberg` | Custom HTML/JS on OpenResty (**Confirmed**) | CSS `tvflick` 3.3s + opacity transitions (**Confirmed**) | 1 `<canvas>` 3D desk (**Confirmed**) | `server: openresty`, `/llms.txt` header, Google Fonts (4 families) | CSS radial phosphor gradient + `repeating-linear-gradient` scanlines + `data-lofi` toggle class |
| `lando-norris` | Webflow (**Confirmed**) | Lenis (**Confirmed**), Off+Brand scroll (**Inferred**) | 19 `<canvas>` + 133 `<img>` (**Confirmed**) | `window.Webflow`, `lando-offbrand.shared.css`, 19 measured canvases | Overflow-hidden vertical slot-roll label CTA + `#282c20` / `#d2ff00` palette + condensed uppercase display |
| `charles-leclerc` | WordPress + Cloudflare APO (**Confirmed**) | Lenis (**Confirmed**) | 4 `<video>` + DOM (**Confirmed**) | `wp-json`, `cf-edge-cache: platform=wordpress`, `html.lenis` | CSS `clip-path` 45° chamfered buttons + notched viewport tabs + `1px solid #000016` chapter rules |
| `rauno` | Next.js (**Confirmed**) | CSS `200ms`/`350ms` (**Confirmed**) | Pure DOM + 3 SVG (**Confirmed**) | `/_next/`, Display-P3 `:root` tokens, 0 canvas/video | CSS flexbox tick-ruler scrubber (`width: 1px → 24px`) + pure `#fff` frameless slides on `#ededed` |
| `linear` | Next.js (**Confirmed**) | CSS `120ms ease-out` (**Confirmed**) | Pure DOM + 219 SVG (**Confirmed**) | `/_next/`, `Inter Variable` + `Berkeley Mono` loaded | `#08090a` / `#0f1011` surface steps + `1px rgba(255,255,255,0.08)` hairlines + `tabular-nums` rows |
| `daylight` | Next.js (**Confirmed**) | Motion (**Inferred**) | DOM + layered translucency (**Confirmed**) | Next/font hashes (`__abcRoomFont`, `__abcArizonaFlareFont`) | 14px inset rounded frame + `#18190f` moss / `#e8ded8` paper + `1.5px solid #ff9d00` amber glass cards |

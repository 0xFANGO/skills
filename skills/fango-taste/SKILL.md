---
name: fango-taste
description: Apply curated frontend aesthetic systems, CSS tokens, and REA-verified motion and visual-layer craft extracted from 10 live websites, or absorb any new public HTTPS site into a standalone preset and Taste Atlas entry. Use when styling a web page or component, picking a concrete visual direction, recreating measured motion/layering patterns without copying source assets, or running "$fango-taste absorb <url>".
---

# fango-taste

Curated frontend taste system built on live Chromium measurements and REA (Reverse Engineer Anything) runtime dissections of 10 websites: `human-md`, `trevor-noah`, `lax-space`, `itom`, `felix-rieseberg`, `lando-norris`, `charles-leclerc`, `rauno`, `linear`, and `daylight`.

## Modes

1. **Apply a preset** — build or restyle a page using one measured system (`templates/presets/<slug>.css`, `templates/tokens.css`, `templates/components.css`).
2. **Absorb a new site** (`$fango-taste absorb <url>`) — measure any public HTTPS site's visual system plus deep REA motion/layer craft, generate its standalone CSS preset, 1:1 pan/zoom canvas, and rebuild the online Gallery and Demo.

---

## Mode 1: Apply a Preset

1. **Pick one preset** (never blend two opposing palettes):

   | Slug | Vibe | Ground -> Accent | Motion & Visual Craft (REA-Verified) |
   |---|---|---|---|
   | `human-md` | Travertine architectural manifesto | `#D1C2AF` -> `#0B41C2` | GSAP + ScrollTrigger + Lenis + Matter.js; split floor/wall WebP shadows + Canvas 2D -> WebGL masked action frames |
   | `trevor-noah` | Playful editorial stage & peeling cards | `#1D2440` -> `#E44C31` | GSAP + ScrollTrigger + SplitText + Flip + Three.js 15 `.glb` props; 4-state peel-card & 5s font gate |
   | `lax-space` | Monochrome studio CAD HUD | `#0F0F0F` -> `#FF3D3D` | Three.js `GLTFLoader` + `zoomToCursor` damped camera + `cutout.svg` mask |
   | `itom` | Hand-drawn studio sketchbook | `#FAF9F6` -> `#111111` | Three.js `ShaderMaterial` + raycasted `THREE.Sprite`; paired sketch/painted WebP doors + 8 foley audio files |
   | `felix-rieseberg` | Retro PAL VHS & 3D desk CRT | `#232639` -> `#D97757` | Baked AVIF PBR desk + depth-map city parallax + VHS channel switching + `LO-FI` escape hatch |
   | `lando-norris` | Motorsport lime telemetry & Rive UI | `#282C20` -> `#D2FF00` | GSAP + ScrollTrigger + Three.js PBR `.glb` + 8 Rive WASM `.riv` state machines + SVG masks |
   | `charles-leclerc` | Racing carbon & chamfered archive | `#111112` -> `#E62020` | GSAP + ScrollTrigger + SplitText + Lottie + 45 deg chamfered clip-path + MP4 chapters & team radio MP3 |
   | `rauno` | Lab minimalism & spring dock | `#0B0B0D` -> `#F5F5F7` | Framer Motion spring (`damping: 30, stiffness: 400`, symmetric curve `[-48..-24..0..24..48]`) + P3 tokens + Web Audio |
   | `linear` | Midnight obsidian SaaS & command palette | `#09090B` -> `#5E6AD2` | `startViewTransition` + roving-focus keyboard engine (`highlightedIndex`, `loopFocus`) + global reduced-motion store |
   | `daylight` | Paper-warm calm hardware scroll | `#F5EFE6` -> `#EA580C` | GSAP + ScrollTrigger + Canvas 2D `LoadPageCanvas` scrubbing 43+ preloaded WebP hero frames + HLS video |

2. **Load tokens & primitives** — copy `templates/presets/<slug>.css` (or `templates/tokens.css` with `data-taste="<slug>"`) and `templates/components.css`. Load only the open-license Google Fonts declared in the preset.
3. **Apply craft rules** — read `references/taste-rules.md` for palette share ratios and corner grammar, `references/interactions.md` for the site's REA-dissected motion/layering recreation recipe, and `references/tokens-and-components.md` for component hooks.
4. **Ship clean** — original copy, icons, and geometry only (zero copied photos, mascots, logos, or commercial fonts). Keep `:focus-visible`, `prefers-reduced-motion`, and verify zero console errors and zero horizontal overflow at `1440px` and `390px`.

---

## Mode 2: Absorb a New Site

Full runbook: `references/absorb-workflow.md`.

```sh
# 1. Surface measurement + REA runtime dissection (scripts, assets, motion libraries)
node skills/fango-taste/scripts/absorb-taste.mjs probe https://example.com --rea --slug <slug> --out /tmp/<slug>.json

# 2. Curate /tmp/<slug>.json (palette shares = 100, open Google Fonts, REA craft + boundaries)
# 3. Publish standalone preset, 1:1 canvas, updated Gallery & Demo
node skills/fango-taste/scripts/absorb-taste.mjs add /tmp/<slug>.json

# 4. Validate schema, JS syntax, and public-boundary hygiene
node skills/fango-taste/scripts/validate-taste.mjs
```

---

## Upstream Skills & Tools

`fango-taste` stands on two upstream open-source tools. Install them when absorbing new websites:

| Upstream Project | Skill / CLI | Role in `fango-taste` | License | Install |
|---|---|---|---|---|
| [morluto/rea](https://github.com/morluto/rea) | `reverse-engineer-anything` / `rea-agents` CLI | Deep runtime reverse engineering (`capture-browser-scenario`, `inspect-web-page`, `export-web-scripts`) to inspect motion engines, state machines, visual layers, and media pipelines | MIT | `npm install -g rea-agents` / `npx skills add morluto/rea` |
| [ibelick/skills](https://github.com/ibelick/skills) | `extract-taste` | Inspiration for the 7-specimen 1:1 pan/zoom canvas format (`palette`, `fonts`, `type-scale`, `signature`, `button`, `interaction`, `application`) and visual-language extraction discipline | MIT | `npx skills add ibelick/skills --skill extract-taste` |

## Bundled Files

- `references/taste-rules.md` — cross-site visual rules and REA-verified stack matrix
- `references/interactions.md` — REA motion engines, visual layers, state machines, and original recreation recipes for all 10 sites
- `references/tokens-and-components.md` — token contract and accessible primitives
- `references/absorb-workflow.md` — full surface + REA absorb pipeline and evidence rules
- `scripts/absorb-taste.mjs` — `list`, `sync`, `probe [--rea]`, `add` CLI
- `scripts/validate-taste.mjs` — schema, legacy-UI regression, JS syntax, and hygiene checks
- `templates/tokens.css`, `templates/presets/<slug>.css`, `templates/components.css`, `templates/podcast-example.html` (live Demo)

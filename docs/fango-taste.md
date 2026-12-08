# fango-taste

A measured frontend taste library, interactive gallery, and reusable CSS token + interaction skill built on live Chromium measurements and **REA (Reverse Engineer Anything)** runtime dissections.

- **Online Gallery (GitHub Pages):** [https://0xfango.github.io/skills/](https://0xfango.github.io/skills/) (or open [`docs/fango-taste/index.html`](fango-taste/index.html) directly)
- **Interactive Demo:** [https://0xfango.github.io/skills/example/podcast.html](https://0xfango.github.io/skills/example/podcast.html) (or open [`docs/fango-taste/example/podcast.html`](fango-taste/example/podcast.html) locally — switch across all 10 presets and toggle Token & Rule inspection)
- **Skill entry:** [`skills/fango-taste/SKILL.md`](../skills/fango-taste/SKILL.md)

## Install

```sh
npx skills add 0xFANGO/skills --skill fango-taste
```

Or via the Claude Code plugin marketplace:

```text
/plugin marketplace add 0xFANGO/skills
/plugin install fango-taste@0xFANGO-skills
```

## Upstream Skills & Tools

`fango-taste` builds on two open-source tools. Install them when absorbing new websites:

| Project | Skill / CLI | Role | License | Install |
|---|---|---|---|---|
| [morluto/rea](https://github.com/morluto/rea) | `reverse-engineer-anything` / `rea-agents` | Deep browser reverse engineering (`capture-browser-scenario`, `inspect-web-page`, `export-web-scripts`) to verify motion engines, visual layers, and state machines | MIT | `npm install -g rea-agents` / `npx skills add morluto/rea` |
| [ibelick/skills](https://github.com/ibelick/skills) | `extract-taste` | Pan/zoom canvas runtime (`docs/fango-taste/taste/canvas.js`) and 7-specimen visual inspection format | MIT | `npx skills add ibelick/skills --skill extract-taste` |

## Agent Prompt

```text
Use $fango-taste to style this page. Pick one preset from templates/presets/<slug>.css (e.g. human-md, daylight, rauno, or linear), reuse templates/components.css, apply its REA recreation recipe from references/interactions.md with original assets and open Google Fonts only, and verify 1440px and 390px layout, focus states, and prefers-reduced-motion.
```

## 10 Measured Sites (with REA Craft Dissections)

Every site is measured in Chromium and dissected with REA against live scripts and loaded network assets. Zero source screenshots, brand artwork, or commercial font binaries are stored in this repository.

| Site | Source | Archetype | Motion & Visual Craft (REA-Verified) | 1:1 Canvas |
|---|---|---|---|---|
| **HUMAN.md** | https://www.human-md.ai/ | Klein Blue Markdown Manifesto | GSAP + ScrollTrigger + Lenis + Matter.js; split floor/wall WebP shadows + Canvas 2D -> WebGL masked action frames | [Open Canvas](fango-taste/taste/human-md/index.html) |
| **Trevor Noah** | https://www.trevornoah.com/ | Cutout Editorial Stage | GSAP 3.14.2 + ScrollTrigger + SplitText + Flip + Three.js 15 `.glb` props; 4-state peel-card & 5s font gate | [Open Canvas](fango-taste/taste/trevor-noah/index.html) |
| **LAX SPACE** | https://www.laxspace.co/ | Architectural Raw Concrete | Three.js `GLTFLoader` + `zoomToCursor` damped camera + `cutout.svg` vector mask | [Open Canvas](fango-taste/taste/lax-space/index.html) |
| **ITom** | https://itomdev.com/ | Hand-Drawn Paper Diorama | Three.js `ShaderMaterial` + raycasted `THREE.Sprite`; paired sketch/painted WebP doors + 8 foley audio files | [Open Canvas](fango-taste/taste/itom/index.html) |
| **Felix Rieseberg** | https://felixrieseberg.com/ | Nocturnal CRT Desk & VHS Tape | Baked AVIF PBR desk + depth-map city parallax + VHS channels + `LO-FI` toggle | [Open Canvas](fango-taste/taste/felix-rieseberg/index.html) |
| **Lando Norris** | https://landonorris.com/ | Tactical Acid-Lime Telemetry | GSAP + ScrollTrigger + Three.js PBR `.glb` + 8 Rive WASM `.riv` state machines + SVG masks | [Open Canvas](fango-taste/taste/lando-norris/index.html) |
| **Charles Leclerc** | https://charlesleclerc.com/en/ | Notched Motorsport Editorial | GSAP + ScrollTrigger + SplitText + Lottie + 45 deg chamfered `clip-path` + MP4 chapters & team radio MP3 | [Open Canvas](fango-taste/taste/charles-leclerc/index.html) |
| **Rauno Freiberg** | https://rauno.me/ | Swiss Kinetic Gallery | Framer Motion spring (`damping: 30, stiffness: 400`, symmetric neighbor curve) + Display-P3 tokens + Web Audio | [Open Canvas](fango-taste/taste/rauno/index.html) |
| **Linear** | https://linear.app/ | Obsidian Precision Instrument | `startViewTransition` + roving-focus keyboard engine (`highlightedIndex`, `loopFocus`) + global reduced-motion store | [Open Canvas](fango-taste/taste/linear/index.html) |
| **Daylight Computer** | https://daylightcomputer.com/ | Warm Daylight Editorial Hardware | GSAP + ScrollTrigger + Canvas 2D `LoadPageCanvas` scrubbing 43+ preloaded WebP hero frames + HLS video | [Open Canvas](fango-taste/taste/daylight/index.html) |

## What the Online Gallery Gives You

1. **Live 16:10 specimen stages**: each card renders the site's palette, typography, and motion feel directly in the browser, paired with a clickable proportional color bar (click any swatch to copy its hex).
2. **REA craft drawer**: click **Inspect Craft** on any card to read its verified motion engine, visual-layer craft, interaction state machine, original recreation recipe, verified evidence, and copyable Agent prompt.
3. **1:1 pan/zoom canvas & live Demo**: jump straight to each site's 7-specimen canvas or test the preset live on the Demo page.
4. **Light & dark rooms**: switch between white archival paper and dark inspection room; filter by mood or search by library (`GSAP`, `Rive`, `WebP`, `Three.js`).

## Live Demo

Open [`docs/fango-taste/example/podcast.html`](fango-taste/example/podcast.html) or [`skills/fango-taste/templates/podcast-example.html`](../skills/fango-taste/templates/podcast-example.html) directly in a browser (no server needed).

Switch presets in the top bar (changing `<html data-taste="...">`) and toggle **Inspect Tokens & Rules** to see each pattern mapped to its source:

- **Page chassis**: `--taste-ground`, `--taste-display`, and `--taste-ink` keep over 90% of the viewport calm.
- **Player card (`.ft-card`)**: vertical slot-roll CTA (`.ft-slot-label`, Lando Norris) paired with an expanding tick-ruler scrubber (`.ft-ruler`, Rauno Freiberg).
- **Chapter list (`.ft-row`)**: 1px structural rules, `tabular-nums` timestamps, and 6px hover nudge (Linear + LAX SPACE).
- **Guest card (`.ft-card.ft-peel`)**: CSS peeling dog-ear corner growing from `22px` to `38px` (Trevor Noah).
- **Subscribe CTA (`.ft-btn-primary.ft-chamfer`)**: 45 deg top-right chamfered button (Charles Leclerc).

## Absorb Any New Website

Give your agent a URL:

```text
Use $fango-taste to absorb https://example.com (slug: example-site).
```

Or run the bundled CLI with `--rea`:

```sh
node skills/fango-taste/scripts/absorb-taste.mjs probe "https://example.com" --rea --slug example-site --out /tmp/example-site.json
# Curate /tmp/example-site.json (palette shares = 100, open fonts, REA craft & boundaries), then:
node skills/fango-taste/scripts/absorb-taste.mjs add /tmp/example-site.json
node skills/fango-taste/scripts/validate-taste.mjs
```

`add` generates:
- Standalone CSS preset at `skills/fango-taste/templates/presets/<slug>.css` (plus synced `[data-taste]` block in `templates/tokens.css`)
- 7-specimen 1:1 pan/zoom canvas at `docs/fango-taste/taste/<slug>/index.html`
- Updated Gallery card in `docs/fango-taste/index.html` and live preset in the **Demo**

Click **+ Absorb Site** in the gallery header to generate copy-ready Agent and CLI commands for any URL.

## Preview Locally

```sh
open docs/fango-taste/index.html
# Or serve over HTTP
npx serve docs/fango-taste
```

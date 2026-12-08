---
name: fango-taste
description: Apply curated frontend aesthetic systems, CSS tokens, typography/color pairings, interaction details, and universal web craft standards extracted from 10 live websites, or absorb any new public HTTPS site into a standalone preset and Taste Atlas entry. Use when styling a web page or component, picking a concrete visual direction, borrowing a specific UI detail, applying universal web craft rules, or running "$fango-taste absorb <url>".
---

# fango-taste

Curated frontend taste & prompt system built on live measurements of 10 distinctive websites: `human-md`, `trevor-noah`, `lax-space`, `itom`, `felix-rieseberg`, `lando-norris`, `charles-leclerc`, `rauno`, `linear`, and `daylight`.

## Reuse Scopes (Match User Intent)

1. **Full Style (`模板站点`)** — adopt one site's full visual system (`templates/presets/<slug>.css`, open fonts, palette shares, corner grammar). Never blend two opposing site palettes.
2. **Typography Only (`字体`)** — preserve the user's existing layout and colors, and apply only the measured display/body/mono font hierarchy and scale rhythm.
3. **Colors Only (`配色`)** — preserve the user's existing layout and typography, and apply only the measured ground/surface/accent color ratios with WCAG AA contrast.
4. **Single Detail / Canvas Specimen (`交互细节`)** — preserve the user's existing page style and recreate only one specific interaction, visual layer, or 1:1 canvas specimen using original geometry and copy.
5. **Universal Baseline (`通用规则`)** — apply the aesthetic and web craft standards below even without selecting a reference site.
6. **Absorb a New Site** (`$fango-taste absorb <url>`) — measure any public HTTPS site into a standalone CSS preset, 1:1 canvas, and Taste Atlas entry.

---

## Universal Aesthetic & Web Craft Baseline (Always On)

- **Color discipline (70/20/10)**: anchor >=70% in one calm ground, use subtle surface elevation, cap high-saturation accents at <=10% for primary intent, and maintain WCAG AA contrast on body & muted text.
- **Type & corner restraint**: max 2-3 open-license font families; commit to one corner-radius grammar; prefer alignment, spacing, and 1px hairlines over heavy shadows or decorative gradients.
- **Minimal UI copy**: state the purpose clearly in one line; remove filler paragraphs and redundant explanations.
- **Grouped, non-duplicate controls**: place related actions together cleanly; never put two buttons on one card that trigger the exact same action.
- **Compact pickers for long lists**: when choices exceed 5, use a compact dropdown/stepper control instead of an endless horizontal scroll strip.
- **Responsive & accessible by default**: verify zero horizontal overflow and clean touch targets at `1440px` and `390px`, scope focus rings to `:focus-visible`, respect `prefers-reduced-motion`, and ship original geometry/copy only (zero copied brand photos, mascots, logos, or unlicensed fonts).

---

## Preset Catalog

| Slug | Vibe | Ground -> Accent | Signature Craft |
|---|---|---|---|
| `human-md` | Travertine architectural manifesto | `#D1C2AF` -> `#0B41C2` | Split floor/wall layered shadows + Canvas/WebGL action frames + Lenis/GSAP scroll |
| `trevor-noah` | Playful editorial stage & peeling cards | `#1D2440` -> `#E44C31` | 4-state peel-card dog-ear fold + crisp cutout shadows + 5s font gate |
| `lax-space` | Monochrome studio CAD HUD | `#0F0F0F` -> `#FF3D3D` | 0px concrete hairline grid + cursor-damped 3D camera + aperture SVG mask |
| `itom` | Hand-drawn studio sketchbook | `#FAF9F6` -> `#111111` | Paired sketch/painted WebP state swap + subtle foley audio + shader canvas |
| `felix-rieseberg` | Retro PAL VHS & 3D desk CRT | `#232639` -> `#D97757` | Baked AVIF desk + depth-map parallax + VHS channel toggle + `LO-FI` mode |
| `lando-norris` | Motorsport lime telemetry & vector UI | `#282C20` -> `#D2FF00` | Interactive vector state machines + PBR 3D stage + custom SVG masks |
| `charles-leclerc` | Racing carbon & chamfered archive | `#111112` -> `#E62020` | 45 deg chamfered `clip-path` cards + chapter video loops + editorial split text |
| `rauno` | Lab minimalism & spring dock | `#0B0B0D` -> `#F5F5F7` | Symmetric spring curve (`damping: 30, stiffness: 400`) + Display-P3 tokens |
| `linear` | Midnight obsidian SaaS & command palette | `#09090B` -> `#5E6AD2` | 120ms zero-shift hairline illumination + roving keyboard focus + `mask-image` fades |
| `daylight` | Paper-warm calm hardware scroll | `#F5EFE6` -> `#EA580C` | Scroll-scrubbed Canvas 2D frame sequence + paper-warm cards & hairline rules |

Read `references/taste-rules.md`, `references/interactions.md`, and `references/tokens-and-components.md` for exact tokens and recreation recipes.

---

## Absorb a New Site

Full runbook: `references/absorb-workflow.md`.

```sh
node skills/fango-taste/scripts/absorb-taste.mjs probe https://example.com --deep --slug <slug> --out /tmp/<slug>.json
node skills/fango-taste/scripts/absorb-taste.mjs add /tmp/<slug>.json
node skills/fango-taste/scripts/validate-taste.mjs
```

## Bundled Files

- `references/taste-rules.md` — cross-site visual rules and verified stack matrix
- `references/interactions.md` — motion engines, visual layers, state machines, and original recreation recipes for all 10 sites
- `references/tokens-and-components.md` — token contract and accessible primitives
- `references/absorb-workflow.md` — full absorb pipeline and evidence rules
- `scripts/absorb-taste.mjs` — `list`, `sync`, `probe [--deep]`, `add` CLI
- `scripts/validate-taste.mjs` — schema, regression, JS syntax, and hygiene checks
- `templates/tokens.css`, `templates/presets/<slug>.css`, `templates/components.css`, `templates/podcast-example.html` (live Demo)

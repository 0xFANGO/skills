---
name: fango-taste
description: Apply curated, real-browser-measured frontend aesthetics, reusable CSS custom property tokens, signature interaction recipes, and visual design rules extracted from 10 distinct websites (HUMAN.md, Trevor Noah, LAX SPACE, ITom, Felix Rieseberg, Lando Norris, Charles Leclerc, Rauno Freiberg, Linear, Daylight Computer). Use when designing or building landing pages, portfolios, personal sites, editorial features, podcast/media pages, or developer tools that need unmistakable visual taste instead of generic AI styling.
---

# Fango Taste

Measured frontend aesthetics distilled from 10 live websites into executable rules, copy-ready CSS tokens (`templates/tokens.css`), accessible UI primitives (`templates/components.css`), and interactive reference canvases.

## Workflow

1. **Choose one primary aesthetic world** from the preset table below (never average two incompatible palettes into muddy grey).
2. **Copy its `:root` block** verbatim from [`templates/tokens.css`](templates/tokens.css) (or set `data-taste="<slug>"` on `<html>`), and load its open-license Google Fonts `<link>` in `<head>`.
3. **Reuse tested primitives** from [`templates/components.css`](templates/components.css) and pick **at most one signature interaction** from [`references/interactions.md`](references/interactions.md).
4. **Enforce cross-site guardrails** from [`references/taste-rules.md`](references/taste-rules.md) before shipping:
   - Real contrast (`≥4.5:1` body, `≥3:1` large display) on every surface.
   - Keyboard `:focus-visible` outlines themed from `--taste-accent`.
   - `@media (prefers-reduced-motion: reduce)` showing the completed state cleanly without animation.
   - Original copy and CSS/SVG geometry only — never copy source logos, screenshots, brand names, or licensed fonts.

## Curated Presets

Choose by **page purpose and emotional tone**:

| Preset (`data-taste`) | Visual World | Best For | Ground / Ink / Accent | Open Fonts |
|---|---|---|---|---|
| `human-md` | Klein Blue Markdown Manifesto | Essays, manifestos, creator homepages, AI/editorial tools | `#0b41c2` / `#f4efe8` / `#fc4109` + `#ffabc8` | Bricolage Grotesque, Instrument Serif, Cutive Mono |
| `daylight` | Warm Daylight Editorial Hardware | Calm products, reading apps, hardware, long-form podcasts | `#18190f` / `#faf5f2` / `#ff9d00` (+ `#e8ded8` paper) | Instrument Serif, Plus Jakarta Sans |
| `linear` | Obsidian Precision Instrument | Developer tools, SaaS dashboards, changelogs, issue trackers | `#08090a` / `#f7f8f8` / `#5e6ad2` (`8%` hairlines) | Inter, JetBrains Mono |
| `rauno` | Swiss Kinetic Gallery | Design-engineer portfolios, showcases, exhibitions | `#ededed` / `#171717` / `#ffff02` + `#056ff7` | Inter, JetBrains Mono |
| `lax-space` | Architectural Raw Concrete | Creative-director archives, studio indices, sharp grids | `#cbcbcb` / `#000000` / `#333333` (`0px` corners) | Plus Jakarta Sans, Space Mono |
| `trevor-noah` | Cutout Editorial Stage | Creator sites, showpages, media hubs, events | `#1d2440` / `#f9fcf4` / `#ff9bb4` (`60px` pills) | Space Grotesk, DM Sans |
| `felix-rieseberg` | Nocturnal CRT Desk & VHS Tape | Indie hacker homes, retro-modern tools, audio archives | `#07080d` / `#efe9dc` / `#4c6ac9` + `#d97757` | Archivo, VT323, Courier Prime |
| `lando-norris` | Tactical Acid-Lime Telemetry | High-energy launches, sports/creator drops, live telemetry | `#282c20` / `#f4f4ed` / `#d2ff00` (+ `#f4f4ed` light) | Anton, DM Sans |
| `charles-leclerc` | Notched Motorsport Editorial | Editorial storytelling, documentary chapters, luxury speed | `#000016` / `#f1f1f1` / `#e4032e` + `#8ec0ef` | Big Shoulders Display, Manrope |
| `itom` | Hand-Drawn Paper Diorama | Playful interactive sandboxes, craft zines, workshop notes | `#fafafa` / `#0a0a0a` / `#2563eb` + `#facc15` | Cabin Sketch, Inter |
| `fango-default` | Warm Editorial Synthesis | General-purpose landing pages, docs hubs, personal blogs | `#f5f3ee` / `#121210` / `#0b41c2` + `#fc4109` | Instrument Serif, Plus Jakarta Sans, JetBrains Mono |

## Universal Rules (Keep Across Every Build)

1. **One color leads, one punctuates**: keep ≥65% of the viewport in ground + neutral surface; cap saturated accent usage at ≤10% of area (never rainbow badges).
2. **Never use pure `#ffffff` text on dark ground or pure `#000000` wash without intent**: use tinted inks (`#f4efe8`, `#f7f8f8`, `#efe9dc`, `#faf5f2`) and hairline dividers (`rgba(255,255,255,0.08)` on dark, `rgba(0,0,0,0.12)` on light).
3. **Commit to a single corner grammar**: either `0px` architectural (`lax-space`), `45°` chamfered (`charles-leclerc`), `8–12px` instrument (`linear`, `lando-norris`), or `60–999px` pill (`trevor-noah`, `human-md`) — never mix all four on one screen.
4. **Pair contrast in typography, not weight bloat**: mix an expressive display face with a calm readable body face (`65–75ch` measure), keep display tracking between `-0.045em` and `-0.015em`, and use `font-variant-numeric: tabular-nums` on every counter, timecode, and telemetry readout.
5. **Ship a graceful escape hatch for heavy aesthetics**: any WebGL, CRT scanline, or full-screen preloader motif must include either an instant HTML fallback or a `LO-FI` / reduced-motion readable mode (learned from `felix-rieseberg` and `itom`).
6. **One authored signature interaction per page**: pick one recognizable micro-interaction (tick-ruler scrubber, peeling corner card, slot-roll button, sticky markdown chapter bar, or chamfered tab) and leave every other control calm and predictable (`120–240ms`).

## Mixing Rules Safely

When combining elements across presets:
- **Safe to mix**: borrow a structural interaction (e.g., `rauno` tick-ruler or `human-md` sticky `##` chapter nav) into another preset's palette and typography.
- **Avoid mixing**: never combine `itom` sketch display fonts with `linear` dense dark dashboards, or place `trevor-noah` `60px` pills inside `lax-space` `0px` concrete grids.

## Absorb a New Website (吸收新站点)

When the user shares a URL and asks to **absorb** it (e.g., `用 $fango-taste 吸收 https://...`, `absorb <url>`, or `把它沉淀成独立模板`):

1. **Probe the live URL** (no scraped screenshots or proprietary fonts):
   `node skills/fango-taste/scripts/absorb-taste.mjs probe "<url>" --slug <slug> --out /tmp/<slug>.json`
2. **Curate the measured spec** following [`references/absorb-workflow.md`](references/absorb-workflow.md): verify palette shares sum to `100`, swap any proprietary font to an open-license Google Font, distill 4–5 concrete rules, and dissect one signature interaction.
3. **Absorb into skill + website in one command**:
   `node skills/fango-taste/scripts/absorb-taste.mjs add /tmp/<slug>.json`
   This automatically creates a standalone template at `templates/presets/<slug>.css`, updates `templates/tokens.css`, generates a 7-specimen 1:1 canvas at `docs/fango-taste/taste/<slug>/index.html`, and republishes the online Taste Atlas and live Podcast Demo.
4. **Validate**: run `node skills/fango-taste/scripts/validate-taste.mjs` and inspect the rendered Atlas card and live demo in a browser.

## Quick Verification Before Finishing

Check your generated page in a real browser (desktop `1440px` and mobile `390px`) for:
- All declared Google Fonts loaded with zero fallback to system default.
- Zero horizontal overflow at `390px`.
- Interactive states visible on `:hover`, `:active`, and keyboard `:focus-visible`.
- `prefers-reduced-motion: reduce` leaves every headline, card, and interactive control fully readable.

## Files in This Skill

| File | Purpose |
|---|---|
| [`references/taste-rules.md`](references/taste-rules.md) | Deduplicated cross-site rules, Keep/Weaken/Drop decisions, provenance list, and verified tech stack matrix |
| [`references/interactions.md`](references/interactions.md) | Dissected signature interactions with triggers, measured timings, mobile/reduced-motion notes, and minimal CSS/JS recipes |
| [`references/tokens-and-components.md`](references/tokens-and-components.md) | Token reference, component classes, and common failure modes |
| [`references/absorb-workflow.md`](references/absorb-workflow.md) | Step-by-step workflow to absorb any new website URL into a standalone preset template, canvas, and online Atlas card |
| [`scripts/absorb-taste.mjs`](scripts/absorb-taste.mjs) | CLI (`probe`, `add`, `sync`, `list`) that turns a measured URL into a standalone preset + live website showcase |
| [`templates/presets/`](templates/presets/) | Standalone single-site CSS templates (`<slug>.css`) for every curated and absorbed site |
| [`templates/tokens.css`](templates/tokens.css) | Copy-ready combined CSS custom property themes for all presets + `fango-default` |
| [`templates/components.css`](templates/components.css) | Token-driven accessible UI primitives and signature interaction CSS |
| [`templates/podcast-example.html`](templates/podcast-example.html) | Standalone original podcast episode page demonstrating live preset switching and X-Ray token/rule annotations |

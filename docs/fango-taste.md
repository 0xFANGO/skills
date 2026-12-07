# fango-taste

Curated frontend taste system, measured visual specimens, and reusable CSS tokens & interaction recipes.

- **Online Visual Atlas (GitHub Pages):** [https://0xfango.github.io/skills/](https://0xfango.github.io/skills/) (or open [`docs/fango-taste/index.html`](fango-taste/index.html) directly in any browser)
- **Live Podcast Showcase:** [https://0xfango.github.io/skills/example/podcast.html](https://0xfango.github.io/skills/example/podcast.html) (or local [`docs/fango-taste/example/podcast.html`](fango-taste/example/podcast.html)) (switch all 10 presets live + toggle X-Ray Token & Rule Inspector)
- **Skill Definition:** [`skills/fango-taste/SKILL.md`](../skills/fango-taste/SKILL.md)

## Install

```sh
npx skills add 0xFANGO/skills --skill fango-taste
```

Or via Claude Code Plugin Marketplace:

```text
/plugin marketplace add 0xFANGO/skills
/plugin install fango-taste@0xFANGO-skills
```

## Copy-and-Paste Agent Prompt

```text
Use $fango-taste to design and build this page.
Pick the closest measured preset from templates/tokens.css (for example: human-md, daylight, rauno, or linear), reuse primitives from templates/components.css, apply one signature interaction from references/interactions.md with full prefers-reduced-motion support, and keep open-license Google Fonts only.
```

## Ten Measured Sites in the Atlas

Every site was measured in live Chromium for palette area shares, type scale, verified tech stack, and signature interactions. Zero scraped screenshots or commercial font files are committed to this repository.

| Site | Original URL | Provenance | Visual Archetype | Full Canvas |
|---|---|---|---|---|
| **HUMAN.md** | https://www.human-md.ai/ | Owner Pick | Klein Blue Markdown Manifesto | [Canvas](fango-taste/taste/human-md/index.html) |
| **Trevor Noah** | https://www.trevornoah.com/ | Video Case #1 | Cutout Editorial Stage | [Canvas](fango-taste/taste/trevor-noah/index.html) |
| **LAX SPACE** | https://www.laxspace.co/ | Video Case #2 | Brutalist Concrete Studio Grid | [Canvas](fango-taste/taste/lax-space/index.html) |
| **ITom** | https://itomdev.com/ | Video Case #3 | Hand-Sketched Diorama | [Canvas](fango-taste/taste/itom/index.html) |
| **Felix Rieseberg** | https://felixrieseberg.com/ | Video Case #4 | Tactile CRT & VHS Archive | [Canvas](fango-taste/taste/felix-rieseberg/index.html) |
| **Lando Norris** | https://landonorris.com/ | Comment Bonus | Acid-Lime Motorsport Telemetry | [Canvas](fango-taste/taste/lando-norris/index.html) |
| **Charles Leclerc** | https://charlesleclerc.com/en/ | Comment Bonus | Chamfered Luxury Motorsport | [Canvas](fango-taste/taste/charles-leclerc/index.html) |
| **Rauno Freiberg** | https://rauno.me/ | Benchmark | Swiss Modernist Kinetic Gallery | [Canvas](fango-taste/taste/rauno/index.html) |
| **Linear** | https://linear.app/ | Benchmark | Obsidian Precision Instrument | [Canvas](fango-taste/taste/linear/index.html) |
| **Daylight Computer** | https://daylightcomputer.com/ | Benchmark | Warm Sunlit Paper Hardware | [Canvas](fango-taste/taste/daylight/index.html) |

## Standalone Example: Independent Podcast Episode Page

Open [`skills/fango-taste/templates/podcast-example.html`](../skills/fango-taste/templates/podcast-example.html) (or [`docs/fango-taste/example/podcast.html`](fango-taste/example/podcast.html)) directly in a browser—no dev server required.

Toggle **Inspect Tokens & Rules** in the top bar to see which reusable layer powers each region:

1. **Episode Header & Lockup** — Bound to `--taste-ground`, `--taste-display`, and `--taste-ink`; enforces ≥90% restrained ground with zero decorative eyebrow kickers.
2. **Episode Audio Player (`.ft-card`)** — Combines Lando Norris's vertical slot-roll primary action (`.ft-btn-primary` + `.ft-slot-label`) with Rauno Freiberg's optical tick-ruler scrubber (`.ft-ruler` + `.ft-tick`, where the active tick widens into a hollow framed aperture).
3. **Chapter Timeline (`.ft-row`)** — Linear + LAX SPACE hairline list rows with `tabular-nums` timestamps and 6px horizontal hover nudge.
4. **Guest Dossier Card (`.ft-card.ft-peel`)** — Trevor Noah's peeling sticker corner (`22px → 36px` on hover).
5. **Newsletter Dispatch CTA (`.ft-btn-primary.ft-chamfer`)** — Charles Leclerc's 45° top-right chamfered `clip-path` action.
6. **Live Theme Switching** — Changing `data-taste="<slug>"` on `<html>` swaps all colors, typography, radii, and easing curves across the entire page without touching markup.

## Preview Locally

```sh
open docs/fango-taste/index.html
# Or serve over HTTP
npx serve docs/fango-taste
```

## Attribution

The pan/zoom taste canvas runtime (`docs/fango-taste/taste/canvas.js`) and inspection workflow are adapted from [ibelick/skills](https://github.com/ibelick/skills) (`extract-taste`, MIT License).

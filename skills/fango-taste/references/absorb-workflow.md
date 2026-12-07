# Absorb Workflow (`$fango-taste absorb <url>`)

Use this workflow whenever the user discovers an inspiring website and wants to **absorb** it into `fango-taste` as:
1. A standalone reusable template (`skills/fango-taste/templates/presets/<slug>.css`) + synced preset in `templates/tokens.css`,
2. A 7-specimen 1:1 pan/zoom canvas (`docs/fango-taste/taste/<slug>/index.html`),
3. A live card in the online **Fango Taste Atlas** (`docs/fango-taste/index.html`), and
4. A live selectable preset in the **Podcast Demo** (`docs/fango-taste/example/podcast.html` & `templates/podcast-example.html`).

## Step 1 — Measure the Live Site

Run the probe CLI (never commit screenshots or proprietary font files):

```sh
node skills/fango-taste/scripts/absorb-taste.mjs probe "https://example.com" --slug example-site --out /tmp/example-site.json
```

If the site has a preloader or heavy WebGL hero, inspect the live page in a real browser after load so you measure the actual hero ground, ink, surface, accent, typography scale, border radius grammar, and signature interaction rather than the loading screen.

## Step 2 — Curate the Draft JSON (`/tmp/<slug>.json`)

Refine the drafted fields before absorbing:
- **`provenance`**: keep `category: "absorbed"`, `label: "Absorbed"`, `labelZh: "吸收沉淀"`.
- **`palette`**: 4–6 measured colors whose `share` values sum to **exact `100`**, with accurate `role` and `where`.
- **`fonts`**: swap any commercial or proprietary font to an open-license Google Font equivalent, provide a valid `googleFontsHref`, and document the substitution in `fonts.swaps`.
- **`rules`**: 4–5 concrete, measured rules (exact hex, tracking, corner radius, spacing/motion timings) that an agent can obey without guessing.
- **`avoid`**: explicit anti-patterns that would break this aesthetic.
- **`interaction`**: dissect one unmistakable micro-interaction (`trigger`, `stateChange`, `feedback`, `timing`, `mobileAndReducedMotion`, `reuseRecipe`).
- **`techStack`**: mark each item strictly as `confirmed` (with DOM/header evidence), `inferred`, or `unknown`.
- **`miniStageHtml`** *(optional)*: if you want a custom 16:10 CSS/SVG miniature preview inside the Atlas gallery card, add an HTML string using `<div class="mini">...</div>`. Otherwise the Atlas automatically renders a crisp token-driven 16:10 miniature stage from `tokens`, `palette`, `fonts`, `name`, and `archetype`.

## Step 3 — Absorb & Publish in One Command

```sh
node skills/fango-taste/scripts/absorb-taste.mjs add /tmp/example-site.json
```

This single command:
1. Upserts the site into `docs/fango-taste/data/sites.json` (checking for duplicate slugs and URLs),
2. Writes the standalone preset `skills/fango-taste/templates/presets/<slug>.css` and updates `templates/tokens.css`,
3. Generates `docs/fango-taste/taste/<slug>/index.html`,
4. Rebuilds `docs/fango-taste/index.html`, `skills/fango-taste/templates/podcast-example.html`, and `docs/fango-taste/example/podcast.html`.

*(Tip: if you later refine `sites.json` or a preset token directly, run `node skills/fango-taste/scripts/absorb-taste.mjs sync` to rebuild all generated artifacts cleanly.)*

## Step 4 — Validate Before Committing

```sh
node skills/fango-taste/scripts/validate-taste.mjs
node scripts/validate-repo.mjs
```

Open `docs/fango-taste/index.html` and `docs/fango-taste/example/podcast.html?taste=<slug>` in a browser to visually verify contrast, fonts, and mobile layout before committing or opening a PR.

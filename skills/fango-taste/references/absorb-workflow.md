# Absorb Workflow (`$fango-taste absorb <url>`)

Turn any public HTTPS website into a verified standalone preset (`templates/presets/<slug>.css`), a 7-specimen 1:1 pan/zoom canvas (`docs/fango-taste/taste/<slug>/index.html`), and an entry in the online Gallery and Demo.

## Prerequisites & Upstream Tools

`fango-taste` combines surface CSS measurement with deep runtime reverse engineering:

| Tool | Purpose | License | Install |
|---|---|---|---|
| [morluto/rea](https://github.com/morluto/rea) (`rea-agents` / `reverse-engineer-anything`) | Capture browser scenarios, inspect live DOM/styles via CDP, and export runtime JS bundles to verify motion engines, state machines, and media layering | MIT | `npm install -g rea-agents` / `npx skills add morluto/rea` |
| [ibelick/skills](https://github.com/ibelick/skills) (`extract-taste`) | Visual-language extraction discipline and 7-specimen 1:1 canvas format (`palette`, `fonts`, `type-scale`, `signature`, `button`, `interaction`, `application`) | MIT | `npx skills add ibelick/skills --skill extract-taste` |

If `rea` is not installed, `absorb-taste.mjs probe` falls back to surface measurement and emits a `craft` template to fill in after manual inspection.

---

## Step 1: Surface Measurement + REA Runtime Dissection

Run the probe CLI with `--rea`:

```sh
node skills/fango-taste/scripts/absorb-taste.mjs probe https://example.com --rea --slug <slug> --out /tmp/<slug>.json
```

What happens under the hood:
1. **SSRF & boundary guard**: blocks non-HTTPS URLs, credentials, localhost, and private IP ranges (including redirects).
2. **Surface probe** (Playwright Chromium, or bounded 1 MB HTTP fetch fallback): measures computed ground/surface/ink/accent colors, font stacks, radii, Google Fonts links, and DOM framework signals.
3. **REA deep pass (`--rea`)**:
   - Launches headless Chromium on `about:blank`, enables a CDP `Fetch` public-HTTPS egress guard before navigation, then attaches REA via CDP.
   - Runs `rea list-browser-targets <endpoint> --format json`, `rea inspect-web-page <endpoint> <targetId> --include-script-sources --format json`, and `rea export-web-scripts <inspectJson> <absentOutputDir> --format json`.
   - Reads `manifest.json` to scan exported scripts (across nested subdirectories) for runtime library signals and extracts notable media URLs (`.webp`, `.avif`, `.glb`, `.riv`, `.wasm`, `.mp4`, `.mp3`, `.svg`).

For deeper manual inspection of a complex site (custom shaders, split shadow layers, exact spring constants, or sequence frames), run REA directly (REA 6.9+ positional CLI syntax):

```sh
# Capture a bounded Playwright scenario ({ "start_url": "https://...", "actions": [...] })
rea capture-browser-scenario /tmp/scenario.json --format json > /tmp/scenario-capture.json

# Inspect a live loopback CDP browser target with script sources
rea list-browser-targets http://127.0.0.1:9222 --format json
rea inspect-web-page http://127.0.0.1:9222 <targetId> --include-script-sources --format json > /tmp/inspect.json
rea export-web-scripts /tmp/inspect.json /tmp/scripts-out --format json
```

---

## Step 2: Curate `/tmp/<slug>.json`

Refine the generated draft before publishing:

1. **Palette shares**: ensure `palette[].share` sums to exactly `100` and each entry states `hex`, `role`, and `where`.
2. **Open-license fonts only**: swap any commercial or proprietary typeface for an open Google Font (`fonts.googleFontsHref` must point to `https://fonts.googleapis.com`) and record the mapping in `fonts.swaps`.
3. **4+ executable rules & `avoid`**: write concrete rules (percentage shares, corner radii, contrast pairings, focus/reduced-motion behavior). Do not include legacy `defaultDecision` or Keep/Weaken/Drop labels.
4. **REA `craft` dissection** (required):
   - `craft.motionEngine` / `motionEngineZh`: exact verified libraries/runtimes (e.g. `GSAP + ScrollTrigger + Lenis + Matter.js`).
   - `craft.summary` / `summaryZh`: 1-line technical takeaway of how the site achieves its feel.
   - `craft.visualLayers` / `visualLayersZh`: concrete visual-layer & asset craft (e.g. split floor/wall WebP shadows, paired sketch/painted textures, baked AVIF PBR maps, Canvas 2D sequence frames, Rive WASM state machines, CSS `mask-image`).
   - `craft.stateMachine` / `stateMachineZh`: trigger -> transition -> settle -> reduced-motion degradation flow.
   - `craft.recreationRecipe` / `recreationRecipeZh`: **original zero-copyrighted-asset** recipe anyone can build with CSS tokens, open fonts, original SVG/geometry, and standard web APIs.
   - `craft.evidence` / `evidenceZh`: exact bundle names, asset counts, or DOM hooks measured.
   - `craft.boundaries`: separate **Confirmed** (observed in live DOM/network/exported bundles) from **Unconfirmed** (private build configs, authoring tools, or server-side pipelines not visible in minified output).
5. **Tech stack status**: tag every `techStack[]` item as `confirmed`, `inferred`, or `unknown` with concrete `evidence`.

---

## Step 3: Publish & Validate

```sh
# Add new site (or pass --update --force-canvas to refresh an existing entry)
node skills/fango-taste/scripts/absorb-taste.mjs add /tmp/<slug>.json

# Validate schema, craft fields, JS syntax, legacy-UI regression, and public-boundary hygiene
node skills/fango-taste/scripts/validate-taste.mjs
```

`add` automatically updates:
- `docs/fango-taste/data/sites.json`
- `skills/fango-taste/templates/presets/<slug>.css`
- `skills/fango-taste/templates/tokens.css`
- `docs/fango-taste/taste/<slug>/index.html` (7-specimen 1:1 pan/zoom canvas)
- `docs/fango-taste/index.html` (online Gallery)
- `docs/fango-taste/example/podcast.html` and `skills/fango-taste/templates/podcast-example.html` (live Demo)

In standalone skill installations (outside the repository), `add` writes `templates/presets/<slug>.css` and updates `templates/tokens.css` directly.

## Copyright & Privacy Rules

- Never save, copy, or hotlink original copyrighted photos, character illustrations, brand logos, audio files, `.glb`/`.riv` binaries, or commercial fonts into the repository.
- Strip query strings and URL fragments before publishing (`absorb-taste.mjs` rejects URLs with `?` or `#`).
- Never commit local filesystem paths (`/Users/...`, `C:\Users\...`) or private tokens.

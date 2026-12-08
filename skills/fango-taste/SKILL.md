---
name: fango-taste
description: Apply high-craft frontend design decisions, anti-slop rules, layout skeletons, Chinese/bilingual typography standards, 13 CSS token presets (3 product originals + 10 live-measured sites), a zero-dependency component & micro-interaction kit, and an AI original visual asset workflow. Use when designing or styling web apps, dashboards, docs, landing pages, portfolios, borrowing a specific UI detail, generating original UI imagery, or running "$fango-taste absorb <url>".
---

# fango-taste v2

Decision-first frontend aesthetic system combining **layout skeletons**, **anti-slop guardrails**, **13 CSS token presets**, a **14-primitive component & 8-detail micro-interaction kit**, **Chinese/bilingual typography rules**, and an **AI original visual asset studio**.

## 1. Execution Protocol (Follow in Order)

1. **Write a 5-Line Design Brief first** (before coding):
   - **Mode**: `Operate` (app/dashboard/tool) · `Read` (docs/essay/book) · `Persuade` (landing/launch) · `Experience` (portfolio/showcase)
   - **Preset**: choose ONE preset matching the mode (never blend opposing palettes)
   - **70/20/10 Palette**: exact ground / surface / accent hex values
   - **Layout Skeleton**: pick from `references/layout-archetypes.md` (vary section rhythm; never repeat identical grids back-to-back)
   - **Signature Focus**: pick **1–2 micro-interactions** max from the Motion Kit and keep every surrounding control quiet
2. **Build with the Kit & Guardrails**:
   - Load `templates/tokens.css` (or a single `templates/presets/<slug>.css`), `templates/components.css`, plus `templates/surfaces.css` and `templates/motion.js` when needed.
   - If the UI contains Chinese copy, follow `references/zh-typography.md` automatically.
   - If the page needs imagery, never ship empty boxes or generic stock clutter — follow `references/ai-asset-studio.md` (procedural surfaces or art-directed AI originals inside `.ft-stage-media`).
3. **Eyes-Open Visual Audit (Before Delivery)**:
   - Render and inspect at **`1440px` desktop** and **`390px` mobile** (zero horizontal overflow, clean touch targets `>=40px`).
   - Run the **5-point visual check**: (a) unmistakable first-screen focal point, (b) breathing room and contrast hierarchy, (c) varied section density instead of uniform card soup, (d) crisp `tabular-nums` alignment and clean line breaks, (e) **Subtraction test** — remove 20% of borders, badges, or filler text if the layout gets stronger.

---

## 2. Anti-Slop Red Lines (Always On)

Unless the user explicitly asks for them, reject these default AI-generated clichés:

- **No generic AI landing template**: do not default to "pill badge + centered purple-blue gradient headline + primary/secondary buttons + 3 identical icon cards".
- **No decorative icon/emoji clutter**: never prefix every heading, list item, or card with an emoji or rainbow circle icon.
- **No consecutive identical grids**: alternate composition rhythm between adjacent bands (e.g., asymmetric split hero → hairline KPI strip → bento showcase → editorial rule list).
- **One depth language only**: do not stack large border-radius + heavy drop shadows + gradient strokes + glass blur together. Default to **1px hairlines + subtle surface luminance steps**.
- **No fabricated filler**: strip fake `+24%` badges, stacked placeholder avatars, redundant explanatory paragraphs, and duplicate buttons that trigger the same action on one card.
- **Compact pickers for >5 options**: use a compact select/stepper or `⌘K` palette instead of endless horizontal pill strips.
- **Accessible by default**: scope focus rings to `:focus-visible`, honor `prefers-reduced-motion`, keep high-luminance accents paired with dark `--taste-accent-ink`, and provide a `[data-lofi="true"]` escape hatch on heavy atmospheric layouts.

---

## 3. Mode Routing & Preset Catalog (13 Presets)

Match the **surface mode** first. Do not force experimental portfolio themes onto dense daily tools.

### Fango Original Product Presets (Daily High-Frequency UI)

| Slug | Mode | Ground -> Accent | Best For & Signature Craft |
|---|---|---|---|
| `studio-light` | `Operate` | `#fafaf9` -> `#1d4ed8` | SaaS tools, AI workbenches, settings · 1px stone hairlines + spring segmented control |
| `editorial-paper` | `Read` | `#f6f2ea` -> `#c2410c` | Docs, blogs, Chinese longform books · 66ch cotton paper column + optical tick-ruler |
| `obsidian-metrics` | `Operate` | `#0b0d10` -> `#10b981` | Dashboards, telemetry, AI consoles · 1px pointer border spotlight + odometer KPIs |

### Live-Measured Website Presets (10 Curated References)

| Slug | Mode | Ground -> Accent | Vibe & Signature Craft |
|---|---|---|---|
| `linear` | `Operate` | `#08090a` -> `#f7f8f8` | Obsidian precision SaaS · 120ms zero-shift rows + roving keyboard + `mask-image` fades |
| `daylight` | `Persuade` / `Read` | `#18190f` -> `#ff9d00` | Warm hardware editorial · inset 14px frame + moss/paper contrast + amber focus |
| `rauno` | `Experience` / `Operate` | `#ededed` -> `#ffff02` | Swiss kinetic gallery · optical tick-ruler (`1px -> 24px`) + frameless white slides |
| `human-md` | `Persuade` / `Experience` | `#0b41c2` -> `#fc4109` | Klein-blue manifesto · travertine surface + split foreground/shadow plates + `##` chrome |
| `lax-space` | `Experience` | `#cbcbcb` -> `#333333` | Raw concrete CAD HUD · strict `0px` corners + `1px #000` grid + monospace telemetry |
| `charles-leclerc` | `Persuade` / `Experience` | `#000016` -> `#e4032e` | Notched motorsport editorial · 45 deg chamfered `clip-path` controls + chapter rules |
| `lando-norris` | `Persuade` / `Experience` | `#282c20` -> `#d2ff00` | Acid-lime telemetry · vertical slot-roll flipboard CTA + condensed uppercase display |
| `trevor-noah` | `Experience` | `#1d2440` -> `#ff9bb4` | Cutout editorial stage · 60px stage pills + peeling dog-ear corner cards |
| `itom` | `Experience` | `#fafafa` -> `#2563eb` | Hand-drawn studio sketchbook · monochrome line-to-color hover reveal + tactile badges |
| `felix-rieseberg` | `Experience` | `#07080d` -> `#4c6ac9` | Nocturnal CRT desk · scanline atmosphere + VHS channel switch + `LO-FI` toggle |

---

## 4. Built-in Component Kit, Motion Details & AI Asset Studio

- **14 Core Components** (`templates/components.css` + React/Tailwind adapters in `templates/react-adapters/`):
  - *Layouts*: `.ft-shell`, `.ft-nav`, `.ft-hero-split`, `.ft-bento`, `.ft-prose` / `.ft-prose-zh`, `.ft-card`
  - *Controls*: `.ft-btn`, `.ft-segmented`, `.ft-cmdk` (`⌘K` palette), `.ft-drawer`, `.ft-row`, `.ft-badge` / `.ft-kbd`
  - *Data & Media*: `.ft-kpi-strip`, `.ft-timeline`, `.ft-stage-media`, `.ft-empty`
- **8 Pluggable Micro-Interactions** (`templates/motion.js` → call `FangoMotion.init()`, budget: **1–2 per page**):
  1. `.ft-spotlight` — 1px pointer border highlight (`rAF`-throttled, zero layout shift)
  2. `[data-ft-segmented]` — physics spring indicator with arrow-key support
  3. `.ft-slot-label` — 240ms vertical flipboard CTA label swap
  4. `[data-ft-odometer]` — smooth vertical digit roll for tabular metrics
  5. `[data-ft-ruler]` — optical tick-ruler scrubber (`1px -> 22px` viewfinder)
  6. `[data-ft-parallax]` — split foreground + cast-shadow depth shift inside `.ft-stage-media`
  7. `[data-ft-reveal]` — crisp `clip-path` mask reveal on scroll (replaces `fadeInUp`)
  8. `[data-ft-lofi-toggle]` + optional muted-by-default Web Audio tactile tick (`FangoMotion.setSound(true)`)
- **AI Original Visual Assets** (`templates/surfaces.css` + `references/ai-asset-studio.md`):
  - Zero-asset procedural textures: `.ft-grain`, `.ft-grid-bg-masked`, `.ft-dots-bg`, `.ft-fade-b`.
  - Style-matched art direction prompt recipes to generate bespoke, non-plastic imagery and stage it inside `.ft-stage-media` with WebP/AVIF compression.

---

## 5. On-Demand References (Read Only What You Need)

- `references/layout-archetypes.md` — 6 high-craft page skeletons, container widths, type scale, and spacing rhythms
- `references/zh-typography.md` — Chinese and CJK/Latin mixed typography rules (load whenever UI has Chinese text)
- `references/components-and-motion.md` — full HTML/JS/React-Tailwind usage for all 14 components and 8 micro-interactions
- `references/ai-asset-studio.md` — procedural textures, anti-plastic AI image prompt formulas, and split-shadow staging
- `references/tokens-and-components.md` — CSS token contract and quick 30-second setup
- `references/taste-rules.md` & `references/interactions.md` — cross-site craft dissections for the 10 measured websites
- `references/absorb-workflow.md` — only load when running `$fango-taste absorb <url>`

## 6. Absorb a New Site

Run from the repository or installed `<skill-dir>`:

```sh
node <skill-dir>/scripts/absorb-taste.mjs probe https://example.com --rea --slug <slug> --out /tmp/<slug>.json
node <skill-dir>/scripts/absorb-taste.mjs add /tmp/<slug>.json
node <skill-dir>/scripts/validate-taste.mjs
```

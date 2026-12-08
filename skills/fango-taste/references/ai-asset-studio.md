# AI Original Visual Asset Studio

Many iconic reference sites rely on bespoke 3D renders, studio photography, or hand-drawn textures. Stripping those visuals leaves pure-DOM layouts feeling hollow, while dumping generic neon AI art destroys taste. Use this two-tier workflow to ship crisp, 100% original visuals.

## Tier 1: Zero-Asset Procedural Surfaces (`templates/surfaces.css`)

Reach for lightweight CSS/SVG atmosphere first before generating bitmaps:

- `.ft-grain` — subtle fractal noise paper/film tactility (`--ft-grain-opacity: 0.045`)
- `.ft-grid-bg-masked` — 1px architectural drafting grid dissolved cleanly via radial `mask-image`
- `.ft-dots-bg` — quiet precision dot matrix
- `.ft-fade-b` / `.ft-fade-y` — optical scroll horizon dissolve
- `[data-lofi="true"]` — guaranteed one-click flat reading mode

## Tier 2: Art-Directed AI Original Imagery

When a hero, editorial essay, or feature tile calls for bespoke photography or sculptural objects, follow these rules:

### Universal Anti-Plastic Prompt Guardrails
Always append:
> `matte tactile materials, soft natural directional studio light, restrained neutral negative space matching ground color, sharp optical focus, zero text, zero letters, zero logos, zero watermarks, no neon glow, no plastic 3D gloss, no cluttered background`

### Style-Matched Prompt Formulas

1. **Swiss Daylight Workbench (`studio-light`, `rauno`, `lax-space`)**
   - **Subject**: Minimalist architectural ceramic, brushed anodized aluminum, or matte plaster geometric object on a stone plinth.
   - **Palette Lock**: Warm off-white `#fafaf9`, stone `#e7e5e4`, charcoal `#27272a`, with at most one tiny cobalt `#1d4ed8` anodized pin accent.
   - **Lighting**: Diffused north-window daylight casting one clean diagonal shadow; generous negative space on the copy side.

2. **Sunlit Cotton Monograph (`editorial-paper`, `daylight`)**
   - **Subject**: Overhead three-quarter still life on warm handmade cotton rag paper (`#f6f2ea`) — blank linen notebook, matte brass pen, raw ceramic vessel.
   - **Palette Lock**: Paper `#f6f2ea`, warm linen `#e8dfd1`, ink `#292524`, subtle terracotta `#c2410c`.
   - **Lighting**: Golden late-afternoon window shadow stripes; zero readable text on paper.

3. **Precision Graphite Hardware (`obsidian-metrics`, `linear`)**
   - **Subject**: Macro studio photograph of a matte-black anodized aluminum dial, smoked sapphire lens, or chamfered machined enclosure floating over deep obsidian `#0b0d10`.
   - **Palette Lock**: Matte obsidian `#0b0d10`, anodized charcoal, single 1mm rim highlight, one tiny emerald `#10b981` optical reflection.
   - **Lighting**: Restrained rim lighting fading smoothly into `#0b0d10` edges so the image blends seamlessly into dark panels without harsh rectangular borders.

4. **Gallery Pigment Monolith (`human-md`, `charles-leclerc`)**
   - **Subject**: Raw travertine stone arch or chamfered carbon monolith paired with powdery matte Klein blue (`#0b41c2`) or crimson (`#e4032e`) mineral forms.
   - **Lighting**: Crisp museum daylight with sculpted cast shadows and authentic mineral surface pores.

## Asset Processing & Staging Pipeline

1. **Optimize before committing**: resize hero visuals to `<=1200px` wide and encode as **WebP (`quality: 80–84`)** or AVIF. Target `20–120 KB` per image.
   ```sh
   python3 -c "from PIL import Image; im=Image.open('raw.png').convert('RGB'); im.thumbnail((1200,900)); im.save('out.webp','WEBP',quality=82,method=6)"
   ```
2. **Stage inside `.ft-stage-media`**: wrap imagery in `.ft-stage-media[data-ft-parallax="10"]` with a `.ft-stage-media-shadow` underlay so foreground and cast shadow separate gently on pointer movement without harsh box clipping.
3. **Keep skill bundles light**: store project imagery in the app's `public/` or `docs/` assets folder, never inside `skills/<name>/`.

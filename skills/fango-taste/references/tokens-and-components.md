# Tokens, Component Primitives, and Common Pitfalls

## How to Apply a Preset in 30 Seconds

1. Link `templates/tokens.css`, `templates/components.css` (and optionally `templates/surfaces.css` + `templates/motion.js`), or inline a single `templates/presets/<slug>.css` block.
2. Load the matching open-license Google Fonts stylesheet (including `Noto Sans SC` / `Noto Serif SC` when rendering Chinese copy).
3. Add `data-taste="<slug>"` and class `ft-surface` to `<html>` or `<body>`, then call `FangoMotion.init()`.

```html
<html lang="zh-CN" data-taste="studio-light">
  <head>
    <link rel="stylesheet" href="tokens.css" />
    <link rel="stylesheet" href="surfaces.css" />
    <link rel="stylesheet" href="components.css" />
    <script src="motion.js" defer></script>
  </head>
  <body class="ft-surface ft-grain">
    <main class="ft-shell">
      <article class="ft-card ft-spotlight">
        <span class="ft-badge"><i class="ft-badge-dot"></i>Workspace</span>
        <h1 class="ft-display ft-display-zh">克制而精密的界面系统</h1>
        <button class="ft-btn ft-btn-primary" type="button">
          <span class="ft-slot-label">
            <span class="ft-slot-track">
              <span>开始构建</span>
              <span>进入工作台 →</span>
            </span>
          </span>
        </button>
      </article>
    </main>
    <script>window.addEventListener('DOMContentLoaded', () => FangoMotion.init());</script>
  </body>
</html>
```

## Token Contract

Every preset in `templates/tokens.css` defines the same core variables so all 14 components remain 100% swappable across all 13 presets:

- `--taste-ground`: page background color
- `--taste-surface` / `--taste-surface-alt`: elevated panel and secondary contrast band
- `--taste-ink` / `--taste-ink-soft`: primary and secondary text inks (checked for WCAG AA readability)
- `--taste-accent` / `--taste-accent-ink` / `--taste-accent-2`: single focal accent, guaranteed legible ink on that accent, and optional punctuation secondary accent
- `--taste-line`: hairline structural border color
- `--taste-spotlight` / `--taste-glass`: 1px pointer border highlight tint and translucent sticky nav surface
- `--taste-display` / `--taste-sans` / `--taste-mono` / `--taste-zh-sans` / `--taste-zh-serif`: open-license Latin & CJK font stacks
- `--taste-radius` / `--taste-btn-radius`: consistent corner grammar
- `--taste-ease` / `--taste-dur` / `--taste-shadow`: motion curve, hover duration, and elevation policy

## Common Failure Modes to Avoid

1. **Copying a preset's colors while ignoring its corner grammar**: putting `999px` pill buttons on `lax-space` (`0px` concrete) or boxy `2px` buttons on `trevor-noah` (`60px` stage pills) immediately breaks authenticity.
2. **Putting light text on `#d2ff00` (`lando-norris`) or `#ffff02` (`rauno`)**: always pair high-luminance accents with `--taste-accent-ink` (`#111112` / `#171717`).
3. **Applying Western negative tracking to Chinese headings**: always switch to `.ft-display-zh` and `.ft-prose-zh` for CJK content (see `references/zh-typography.md`).
4. **Overloading one page with 5+ micro-interactions**: commit to 1–2 signature details and let every surrounding control stay silent.

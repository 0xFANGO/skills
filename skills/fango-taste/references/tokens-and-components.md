# Tokens, Component Primitives, and Common Pitfalls

## How to Apply a Preset in 30 Seconds

1. Link `templates/tokens.css` and `templates/components.css` (or inline the single `[data-taste="<slug>"]` block you need).
2. Load the matching open-license Google Fonts stylesheet for that preset (listed in `docs/fango-taste/data/sites.json` and each canvas `<head>`).
3. Add `data-taste="<slug>"` and class `ft-surface` to `<html>` or `<body>`.

```html
<html lang="en" data-taste="daylight">
  <head>
    <link rel="stylesheet" href="tokens.css" />
    <link rel="stylesheet" href="components.css" />
  </head>
  <body class="ft-surface">
    <article class="ft-card">
      <span class="ft-badge"><i class="ft-badge-dot"></i>Episode 42</span>
      <h1>Designing interfaces for afternoon light</h1>
      <button class="ft-btn ft-btn-primary" type="button">
        <span class="ft-slot-label">
          <span class="ft-slot-track">
            <span>Listen Now</span>
            <span>Play 38:14 →</span>
          </span>
        </span>
      </button>
    </article>
  </body>
</html>
```

## Token Contract

Every preset in `templates/tokens.css` defines the same core variables so components remain 100% swappable:

- `--taste-ground`: page background color
- `--taste-surface` / `--taste-surface-alt`: elevated panel and secondary contrast band
- `--taste-ink` / `--taste-ink-soft`: primary and secondary text inks (pre-checked for readability)
- `--taste-accent` / `--taste-accent-ink` / `--taste-accent-2`: single focal accent, guaranteed legible ink on that accent, and optional punctuation secondary accent
- `--taste-line`: hairline structural border color
- `--taste-display` / `--taste-sans` / `--taste-mono`: open-license font stacks
- `--taste-radius` / `--taste-btn-radius`: consistent corner grammar
- `--taste-ease` / `--taste-dur` / `--taste-shadow`: motion curve, hover duration, and elevation policy

## Common Failure Modes to Avoid

1. **Copying a preset's colors while ignoring its corner grammar**: putting `999px` pill buttons on `lax-space` (`0px` concrete) or boxy `2px` buttons on `trevor-noah` (`60px` stage pills) immediately breaks authenticity.
2. **Putting light text on `#d2ff00` (`lando-norris`) or `#ffff02` (`rauno`)**: always pair high-luminance accents with `--taste-accent-ink` (`#111112` / `#171717`).
3. **Dropping `:focus-visible` or `prefers-reduced-motion`**: every animated primitive in `components.css` already degrades cleanly; preserve those media queries when extending styles.
4. **Overloading one page with three signature interactions**: pick ONE signature interaction (for example, `.ft-ruler` OR `.ft-peel` OR `.ft-chamfer`) and keep every surrounding control quiet.

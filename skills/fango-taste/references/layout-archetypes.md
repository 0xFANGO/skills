# Layout Archetypes & Visual Rhythm

Tokens alone never fix generic composition. Choose one layout skeleton that fits the surface mode, then vary visual density between adjacent bands.

## 1. Asymmetric Editorial Split Hero (`Persuade` / `Experience`)

- **Structure**: `grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr)` inside `.ft-shell` (`max-width: 1140px`).
- **Left column**: compact mono eyebrow (`11px`, uppercase, `0.08em` tracking) → short display headline (`<=10` words EN or `<=18` CJK chars) → 1–2 line lead (`max-width: 50ch`) → single primary action + optional ghost action.
- **Right column**: one crisp focal artifact inside `.ft-stage-media` (`4:3` or `16:10`) — real product UI, bespoke AI studio photograph, or interactive canvas. Never dump 4 floating mini-badges over it.
- **Spacing**: `64–96px` top/bottom padding on desktop, single-column stack with `36px` gap on `<900px`.

## 2. Precision 1px Hairline Bento (`Operate` / `Persuade`)

- **Structure**: 12-column `.ft-bento` grid with asymmetric spans (`7 + 5`, then `4 + 4 + 4` or `5 + 7`). Never repeat `4 + 4 + 4` twice in a row.
- **Elevation**: `1px solid var(--taste-line)` + stepped luminance (`--taste-ground` -> `--taste-surface`), optional `.ft-spotlight` 1px border highlight. Zero stacked blurred drop shadows.
- **Content budget**: max 1 metric/visual + 1 short title + 1 concise sentence per tile.

## 3. Dense Tool & Telemetry Workbench (`Operate`)

- **Structure**: sticky `56px` hairline header (`.ft-nav`) with `⌘K` trigger + spring segmented view switch → horizontal hairline `.ft-kpi-strip` (`3–4` key metrics with `tabular-nums`) → full-width `.ft-row` keyboard-navigable list or split master-detail pane + slide-over `.ft-drawer` for inspection.
- **Density**: `12–16px` compact gutters, `13–14px` UI copy, `120–140ms` zero-shift hover states.
- **Presets**: `studio-light`, `obsidian-metrics`, `linear`.

## 4. Sunlit Monograph Reading Column (`Read`)

- **Structure**: `1080px` outer frame housing an optional sticky `220px` hairline TOC rail + centered `66ch` prose column (`.ft-prose` or `.ft-prose-zh`).
- **Chapter rhythm**: separate major chapters with full-width `1px` rules and `01 / 06` mono indices rather than wrapping every section in a card box.
- **Media rhythm**: allow selected figures and photography to break slightly wider (`min(820px, 100%)`) to punctuate long text.
- **Presets**: `editorial-paper`, `daylight`.

## 5. Gallery & Kinetic Exhibition (`Experience`)

- **Structure**: quiet neutral mat (`--taste-ground`) with a prominent frameless focal stage, optical tick-ruler scrubber (`.ft-ruler`) or chapter notch bar at top/bottom, and clean `mask-image` scroll edges (`.ft-fade-b`).
- **Rule**: let the artifact occupy `>=60%` of the first viewport; UI chrome stays monochrome and small (`11–13px`).
- **Presets**: `rauno`, `lax-space`, `human-md`, `charles-leclerc`.

## 6. Type Scale & Section Cadence Baseline

| Role | English Spec | Chinese / Mixed Spec |
|---|---|---|
| Display H1 | `clamp(2.2rem, 4.4vw, 3.6rem)` / `1.05` / `-0.025em` | `clamp(1.9rem, 3.6vw, 3.0rem)` / `1.24` / `0.005em` |
| Section H2 | `clamp(1.45rem, 2.2vw, 2rem)` / `1.18` / `-0.018em` | `clamp(1.35rem, 2vw, 1.75rem)` / `1.3` / `0em` |
| Card Title H3 | `17–19px` / `1.3` / `-0.01em` | `16–18px` / `1.4` / `0em` |
| Body | `15–16px` / `1.65` | `15–16px` / `1.8–1.85` |
| Meta / Eyebrow | `11–12px` mono / `0.06em` uppercase | `12px` / `0.02em` (never uppercase CJK with wide tracking) |
| Section vertical rhythm | `80–120px` (`Operate` uses `48–64px`) | Same |

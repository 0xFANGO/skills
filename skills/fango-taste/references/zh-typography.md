# Chinese & Bilingual (CJK / Latin) Typography Rules

Load this reference whenever the interface contains Chinese copy. Western display settings (tight `-0.04em` tracking and `0.97` line-height) break Chinese legibility immediately.

## 1. Curated Font Pairings (Open License & Native Fallbacks)

| Aesthetic Direction | Display / Heading Stack | Body Stack | Numbers & Code |
|---|---|---|---|
| Modern Tool / Dashboard (`studio-light`, `obsidian-metrics`, `linear`) | `'Inter', 'Noto Sans SC', 'PingFang SC', 'Hiragino Sans GB', sans-serif` | Same (`400` / `500`) | `'JetBrains Mono', ui-monospace` + `tabular-nums` |
| Editorial / Monograph (`editorial-paper`, `daylight`) | `'Instrument Serif', 'Noto Serif SC', 'Songti SC', Georgia, serif` | `'Plus Jakarta Sans', 'Noto Sans SC', 'PingFang SC', sans-serif` | `'JetBrains Mono', ui-monospace` |
| Architectural / Poster (`human-md`, `lax-space`, `rauno`) | `'Space Grotesk', 'Noto Sans SC', 'PingFang SC', sans-serif` (`600–700`) | `'Inter', 'Noto Sans SC', sans-serif` | `'Space Mono'` / `'JetBrains Mono'` |

- Never leave a pure Latin Google Font without an explicit CJK fallback, or Chinese glyphs drop back to mismatched system defaults.
- Load only the weights you actually use (e.g., `Noto Sans SC:wght@400;500;600;700` or `Noto Serif SC:wght@500;700`).

## 2. Hard Spacing & Rhythm Guardrails for CJK

1. **Line height**:
   - Chinese headings (`H1` / `H2`): **`1.22 – 1.35`** (use `.ft-display-zh`). Never apply `0.95 – 1.05` line-height to multi-line Chinese titles.
   - Chinese body paragraphs: **`1.75 – 1.88`** (use `.ft-prose-zh`). Dense UI labels/tables: **`1.45 – 1.55`**.
2. **Letter spacing**:
   - Chinese display titles: **`0em` to `0.02em`** (never `-0.04em` negative tracking, which collides strokes).
   - Chinese body text: **`0.01em` to `0.015em`**.
   - Never copy Western `text-transform: uppercase; letter-spacing: 0.14em` onto Chinese pills or badges — keep Chinese micro-labels at `12px` with `0.02em – 0.04em` tracking.
3. **Measure (line length)**:
   - Longform Chinese prose: **`32 – 42` characters per line** (`max-width: 38em – 40em` at `16px`). Lines wider than `48` CJK characters tire the eye rapidly.
4. **Numbers, Latin terms & punctuation**:
   - Always enable `font-variant-numeric: tabular-nums` on prices, metrics, dates, timers, and indices (`01 / 06`).
   - Add a natural thin space between CJK characters and inline Latin/numbers (`1440px 桌面端`, `支持 ⌘K 快捷键`).
   - Use proper full-width Chinese punctuation (`，。：；「」`) in Chinese prose; keep straight quotes/colons inside code or technical badges.
   - Prefer `text-wrap: balance` on short Chinese headings and `text-wrap: pretty` on body paragraphs to avoid awkward single-character orphans.

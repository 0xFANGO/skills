# Visual Assets Layering Strategy

Guide for selecting overlays in talking-head videos (especially `warm-grid` and `framed-ip`) so overlays reinforce spoken points without cluttering the frame.

## Four-Tier Decision Matrix

| Tier | Carrier | When to use | Templates | Avoid |
|---|---|---|---|---|
| **Tier 1: Typography overlay** | Clean serif/sans callout or keyword pair over A-roll | Chapter shifts, headline claims, verbal contrast | `serifTitle`, `framedTitle`, `keywordPair` | Heavy drop boxes, stickers, > 12 CJK chars |
| **Tier 2: Real screenshot card** | Rounded light card in upper frame | Real evidence: terminal output, metrics, error logs, app UI, search results | `cornerCard`, `bannerCard`, `floatVisual` | Fabricated fake UI; unredacted personal/account data |
| **Tier 3: Minimal concept illustration** | Warm light-ground conceptual graphic | Abstract mental models: context overflow, guardrails, multi-agent flow | `conceptFloat`, `gridConcept` | Dense comic panels, dark neon backdrops, baked-in long text |
| **Tier 4: Declarative HTML diagram** | Clean grid/card diagram rendered crisply in HTML | Multi-step processes, checklists, side-by-side comparisons synced to speech | `gridFlow`, `gridStack`, `gridNote`, `gridQuote` | More than 1–3 full-screen beats per video; < 50% whitespace |

## Core Principles

1. **Short dwell time**: Portrait overlays typically stay visible for only `2.5–5s` across ~88% of phone width. Keep each card readable in one glance.
2. **Palette continuity**: Match concept artwork backgrounds to the active theme (`#EAE3DA` / `#FFFBF8` for `warm-grid`, `#EFEAE0` / `#FBF9F4` for `editorial-zine`) so cards float cleanly without visual clash.
3. **Artwork carries metaphor; HTML carries text**: Keep generated concept images free of small text so typography stays razor-sharp and copy edits never require regenerating artwork.

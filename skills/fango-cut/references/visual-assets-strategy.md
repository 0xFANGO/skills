# Visual Assets Layering Strategy

Guide for selecting overlays in `framed-ip` talking-head videos so overlays reinforce spoken points without cluttering the frame.

## Four-Tier Decision Matrix

| Tier | Carrier | When to use | Templates | Avoid |
|---|---|---|---|---|
| **Tier 1: Kinetic callout** | Corner badge, frosted beat, or 4-corner kinetic label over A-roll | Chapter shifts, headline claims, verbal contrast | `cornerNote`, `cornerChars`, `frostedBeat`, `circleAvatar` | Heavy drop boxes, stickers, > 12 CJK chars |
| **Tier 2: Real screenshot card** | Rounded light card in upper split stage or float overlay | Real evidence: terminal output, metrics, error logs, app UI, search results | `splitStage`, `floatVisual`, `splitWipe` | Fabricated fake UI; unredacted personal/account data |
| **Tier 3: Minimal concept illustration** | Warm light-ground conceptual graphic | Abstract mental models: context overflow, guardrails, multi-agent flow | `splitStage`, `gridConcept` | Dense comic panels, dark neon backdrops, baked-in long text |
| **Tier 4: Declarative HTML diagram** | Clean grid/card diagram rendered crisply in HTML | Multi-step processes, checklists, side-by-side comparisons synced to speech | `gridFlow`, `gridStack`, `gridNote`, `gridQuote` | More than 1–3 full-screen beats per video; < 50% whitespace |

## Core Principles

1. **Short dwell time**: Portrait overlays typically stay visible for only `2.5–5s` across ~88% of phone width. Keep each card readable in one glance.
2. **Palette continuity**: Match concept artwork backgrounds to the active `framed-ip` card surface (`#FFFDF8`–`#FFFFFF`) so cards float cleanly without visual clash.
3. **Artwork carries metaphor; HTML carries text**: Keep generated concept images free of small text so typography stays razor-sharp and copy edits never require regenerating artwork.

## Portrait Talking-Head + Screencast Rules

When combining a vertical (`9:16`) talking-head A-roll with a horizontal desktop screencast:

1. **Prefer pixel-exact Retina still `image` + timed `clipAnnotations` for UI callouts**: When highlighting specific UI rows, menus, or command states inside `splitStage` (`ratio: "screen-heavy"`), crop a clean `1008×602` Retina still from the recording and animate timed `clipAnnotations` (`scanRow`, `spotlight`, `callout`) synced to spoken syllables (`0.0px` box drift, crisp text, zero sluggish slow-mo). Reserve live `clip` (`crop` → `cropTo`) strictly for genuine continuous motion (live scrolling, streaming output, interactive dragging).
2. **Sync enumerations & chimes (`broadcast-chime`)**: Give `gridStack` and `visualFlow` items explicit spoken `at` timestamps and use `audio.sfxPack: "broadcast-chime"` so 1-2-3 points and UI spotlights land with crisp broadcast chimes instead of repetitive paper slaps.
3. **Pre-recording shot-list checklist**:
   - Verify every `[画面：...]` script cue has an explicit matching UI action recorded (e.g., command execution, dropdown open, result feedback).
   - Zoom the target app/browser UI to 125%–150% before recording so text stays legible when cropped for vertical screens.
   - Collapse private workspace sidebars, hide the macOS Dock/menu bar, and trim window-switch frames; use `clip.redactions` (`style: "soft-blur"`) for any incidental private/off-platform items.

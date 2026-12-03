# Visual Assets Layering Strategy

Guide for selecting overlays in `framed-ip` talking-head videos so overlays reinforce spoken points without cluttering the frame.

## Preparing assets

Choose the [scene type](scene-selection.md) from the transcript before preparing artwork. Use real captures for commands, app states and results. Keep labels editable in the scene so corrections do not require redrawing the image. Check the card at playback size with the subtitles visible.

## Portrait Talking-Head + Screencast Rules

When combining a vertical (`9:16`) talking-head A-roll with a horizontal desktop screencast:

1. **Prefer pixel-exact Retina still `image` + timed `clipAnnotations` for UI callouts**: When highlighting specific UI rows, menus, or command states inside `splitStage` (`ratio: "screen-heavy"`), crop a clean `1008×602` Retina still from the recording and animate timed `clipAnnotations` (`scanRow`, `spotlight`, `callout`) synced to spoken syllables (`0.0px` box drift, crisp text, zero sluggish slow-mo). Reserve live `clip` (`crop` → `cropTo`) strictly for genuine continuous motion (live scrolling, streaming output, interactive dragging).
2. **Sync enumerations & chimes (`broadcast-chime`)**: Give `gridStack` and `visualFlow` items explicit spoken `at` timestamps and use `audio.sfxPack: "broadcast-chime"` so 1-2-3 points and UI spotlights land with crisp broadcast chimes instead of repetitive paper slaps.
3. **Pre-recording shot-list checklist**:
   - Verify every `[画面：...]` script cue has an explicit matching UI action recorded (e.g., command execution, dropdown open, result feedback).
   - Zoom the target app/browser UI to 125%–150% before recording so text stays legible when cropped for vertical screens.
   - Collapse private workspace sidebars, hide the macOS Dock/menu bar, and trim window-switch frames; use `clip.redactions` (`style: "soft-blur"`) for any incidental private/off-platform items.

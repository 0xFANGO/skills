---
name: fango-cut
description: |
  End-to-end video editing pipeline for talking-head and screencast videos powered by HyperFrames, Whisper, and FFmpeg. Covers word-level transcription, mouth-noise cleanup, custom-font smart subtitles with PiP avoidance, scene-specific diagrams and code animation, Apple Vision portrait framing and cutout, 16:9 screencast semantic spotlighting, and EBU R128 audio mixing.
  Use when opening or resuming the local visual editor, trimming a scene, correcting subtitle timing, editing talking-head or screencast videos, adding custom-font subtitles, rendering B-roll motion graphics, cleaning mouth noise, or assembling final publishable MP4/SRT deliverables.
  Triggers: /fango-cut, "打开剪辑工作台", "edit this video", "add subtitles", "render B-roll", "剪辑这条口播", "给视频加字幕", "做录屏聚焦".
---

# fango-cut

An agent-driven video editor for talking-head and screencast videos. One skill covers the full pipeline from raw footage to publishable `.mp4` and `.srt`, while keeping standalone subcommands for subtitles, mouth-noise cleanup, screencast focus, and Canvas animations.

## Prerequisites

- **Node.js 22+** and `npm install` inside this skill directory (installs `hyperframes` and `gsap`)
- **FFmpeg & ffprobe** on `PATH`
- **whisper.cpp** (`whisper-cli` / `whisper-cpp` + `ggml-*.bin` model in `~/.cache/whisper-cpp/` or `$WHISPER_MODEL`) for local ASR, or `ELEVENLABS_API_KEY` for cloud ASR
- **Python 3** with `numpy`, `scipy` (for `clean-mouth-noise.py`) and `opencv-python`, `Pillow` (for `screencast-focus.py`) when using those stages
- **macOS (optional)**: Apple Vision (`cutout.swift`) for automatic face golden-ratio reframing and portrait cutout; on Linux/CI, `broll-pip` skips Vision cutout cleanly

## Unified Output Directory & Configuration

All outputs for one episode live in a single directory. Deliverables stay at the folder root; intermediate editing files stay in `_work/`:

```text
<outputDir>/<episode-slug>/
├── <episode-slug>.mp4        # Final rendered video
├── <episode-slug>.srt        # Matching subtitle file
└── _work/                    # Editing workspace (omit with --flat)
    ├── episode.json
    ├── transcript.json
    ├── fixes.json
    ├── sheet.jpg
    ├── audio-preview.mp3
    └── assets/
```

Configuration precedence (highest first):

1. CLI flags (`--out-dir`, `--handle`, `--cta`, `--palette`, `--mood`)
2. Environment variables (`FANGO_CUT_OUTPUT_DIR`, `FANGO_CUT_HANDLE`, `FANGO_CUT_CTA`, `FANGO_CUT_AUDIO_LIBRARY`, `FANGO_CUT_PYTHON`)
3. Project config `.fango-cut.json` (searched upward from current working directory to repo root)
4. Built-in defaults (`./output`, `_work`, no personal handle)

Example `.fango-cut.json` (place in a content repo to render directly into your publishing folder):

```json
{
  "outputDir": "~/Movies/ReadyToPublish",
  "handle": "@yourhandle",
  "cta": "See you next episode",
  "palette": "Y1",
  "mood": "workflow",
  "mascot": "./brand/mascot.png",
  "avatar": "./brand/avatar.jpg",
  "assets": {
    "intros": "./editing-assets/intros",
    "outros": "./editing-assets/outros",
    "broll": "./editing-assets/broll",
    "overlays": "./editing-assets/overlays",
    "transitions": "./editing-assets/transitions",
    "bgm": "./editing-assets/bgm",
    "sfx": "./editing-assets/sfx"
  }
}
```

Use `mascot` for the `framed-ip` progress-bar character (legacy `sticker` remains supported as an alias) so it stays distinct from scene-level `overlays` (inline stickers, IP poses, and concept callouts).

When editing with an Eagle library, reuse the requested version from the current project if available. Otherwise, import the selected original from Eagle into the matching project bin. See [Editing assets and NLE handoff](./references/asset-taxonomy.md) for the six bins and workflow.

### Built-in Demo Mascot & Usage Terms

- **Code & themes (CC BY-NC 4.0)**: all scripts, themes, frame geometry, progress bar, and motion templates in `fango-cut` are licensed under CC BY-NC 4.0 for non-commercial use. Personal study, research, and other non-commercial uses are permitted directly; commercial use (including selling, use within paid products or services, client deliverables, or internal for-profit company use) requires prior written confirmation from 0xFANGO (see repository `LICENSE`).
- **Bundled mascot artwork (0xFANGO IP)**: the default `framed-ip` mascot (`themes/framed-ip/assets/fango-sticker.png`) and avatar (`themes/framed-ip/assets/fango-avatar.jpg`) belong to the author (0xFANGO) and are bundled solely so first-time test renders work out of the box.
- **Agent rule before publishable renders**: when using `framed-ip`, check whether `.fango-cut.json` or `episode.json` explicitly configures `mascot` (or legacy `sticker`) and `avatar`. If either is unset, ask the user before rendering a publishable cut whether they want to:
  1. Plug in their own IP mascot, logo, or avatar via `.fango-cut.json` (`mascot` / `avatar`) or CLI (`--mascot` / `--avatar`);
  2. Disable both (`--no-mascot`, or `"mascot": false` and `"avatar": false`) for a clean text-only progress bar; or
  3. Keep the built-in demo mascot for a local test preview only.

## Workflow (Three Gates)

Keep the working directory in the user's project. Replace `$SKILL` with the path to this skill directory (e.g., `.agents/skills/fango-cut` or `~/.claude/skills/fango-cut`).

### Quick Start: Talking-Head Scaffold

```bash
node "$SKILL/scripts/init-talking-head.mjs" talk.mp4 \
  --title "Ship one thing cleanly" \
  --palette Y1 \
  --mood workflow
```

Add `--clean-noise` to strip lip-smacks and swallows first, `--no-beauty` (or `--beauty off`) when the raw footage already has sufficient in-camera/app beauty smoothing, `--no-mascot` (or `--mascot <path>` / `--avatar <path>`) to disable or replace the built-in `framed-ip` demo mascot, `--transcript transcript.json` to reuse existing ASR output, or `--out-dir <path>` to target a specific folder.

### Landscape commentary proofs

To review portrait footage in four 16:9 still layouts before editing, see [Landscape commentary proofs](references/landscape-proof.md).

### Portrait commentary with timed chapters

For a 9:16 talking head with a top progress rail, speech budget or continuous acoustic bed, read [Portrait commentary](references/portrait-commentary.md). Use the opt-in `--top-wave chapters.json` scaffold when a top rail is requested. This profile takes precedence over the legacy footer, dry opening and automatic chapter mutes. Recompute pacing and check measured caption bounds and music continuity after each recut.

### Open the visual editor

When the user wants to review or adjust a cut, open the episode with the finished MP4 from the same revision. Give the user the local address and keep the server running while they edit.

```bash
node "$SKILL/scripts/editor-server.mjs" "output/My episode/_work/episode.json" --preview "output/My episode/My episode.mp4"
```

If you only have the episode, omit `--preview`. The editor previews the source and editable layers and can reuse a matching local export. For a new talking-head project, add `--edit` to the scaffold command. Repeating it with the same source and output directory reopens the saved cut.

Hand off the editable episode with its source footage, image references, separate sound effects and subtitle cues alongside the corresponding finished MP4. Open that episode with `--preview` so the user can play the cut with sound and change its elements. Opening a flattened MP4 as source cannot recover artwork, captions or sounds baked into it.

**片中元素** lists the project's images, captions and sound effects. Selecting a row or its track seeks the monitor to the element and highlights a visible image or caption. Use **改字** to edit a caption and **移除** or **恢复** to change an individual image or sound. The background music row stays visible even when silent. Audition a track, then apply it to hear it with the voice. A sound effect can be replaced at its existing time. The editor autosaves the episode and previews edits directly. Read the saved episode before making a further agent edit.

Choose **导出 MP4** to render and download the movie, **下载 MP4** for a matching existing export, or **下载字幕** for its SRT. Both files live under `editor-exports/` beside the episode. On the workbench timeline, drag music, sound effects or captions to move them, or drag the ends to adjust their duration. Adjacent captions keep their order. Extending a sound effect beyond its natural length loops it. Use the Gate 3 render command for the normal publishing-folder output.

### Gate 1: Transcribe & Plan Storyboard

1. Run local word-level transcription (all captions and terminology follow the actual spoken audio):
   ```bash
   node "$SKILL/scripts/transcribe.mjs" talk.mp4 _work/transcript.json --language zh
   ```
2. Record term corrections in `_work/fixes.json`.
   - Before tightening pauses, [review false starts and retakes](references/landscape-and-audio-cleanup.md#speech-review) across transcript boundaries. Keep one complete delivery and any unique context. Review the resulting dialogue again after cuts. A silence scan alone cannot verify speech edits.
3. Choose the delivery frame in `episode.json`: `landscape` (16:9), `standard` (4:3), or `portrait` (9:16). The talking-head scaffold starts in portrait. Set the requested frame before reviewing the cut.
4. Plan from the corrected transcript. For each passage choose what the viewer needs to see and time its reveals against the spoken words. Use the [scene selection guide](references/scene-selection.md) for real footage, a process, a mechanism, comparable figures or a set of parts. Write the chosen scenes into `episode.json` before handing off the workbench. Keep the speaker's opening words and their order.
   - **Restraint, frameless whiteboard & zero-AI-slop copy**: Leave clear screencasts and self-explanatory camera shots card-free by default; only cut in a frameless paper-and-ink whiteboard explainer (or B-roll) when the current frame cannot explain the point alone. Never use sterile box-inside-box SaaS/Notion cards, fabricated numbers, or AI buzzword filler in intros, outros, chapter slates, or knowledge cards—write plain, accurate phrasing and leave optional subtitles/notes empty when unnecessary. For 16:9 long courses, prefer dry voice over busy rhythmic BGM. See [`references/visual-grammar.md`](references/visual-grammar.md) and [`references/scene-selection.md`](references/scene-selection.md).
   - For 16:9 classic commentary (经典版) recorded with a small embedded webcam, use the [classic inset](references/scene-selection.md#classic-inset-for-169-commentary). Keep the speaker small in the upper right during explanations and hide the inset on full-screen comparisons.
   - For a [long course](references/scene-selection.md#long-course-focus), plan the overview, action and result. Enlarge the live lesson layer when viewers need to read small text or follow a precise operation. Reserve dimming alone for targets that are already legible. Keep any presenter inset fixed and visible throughout, including comparisons. This takes priority over the general webcam and spotlight styling below.
5. For desktop demonstrations use `screen-focus` with `screenFocus`. Keep the real interface visible while the viewer needs to follow an action.
     - **Subtle privacy redactions (`scene.redactions`)**: default `style: "soft-blur"` applies a feathered FFmpeg Gaussian blur (`blur: 18`, `feather: 10`, zero dashed box or mismatched tint) so unrelated personal chats, session lists, notifications, or quota cards melt invisibly into the host UI; use `style: "frost"` for a borderless glass veil or `style: "pill"` + `label` only when an explicit caption is wanted. Works on both cropped and full-frame `screen-focus` scenes.
     - **Speech-rhythm & pause tightening (before scene timing)**: after mouth-noise cleanup, scan true acoustic dead air (`5ms` RMS hop, `-44 dB` threshold) and tighten awkward pauses via 4-tier cadence: mid-phrase stumbles/hesitations → `0.067s` (2 frames, keeping `>= 26ms` tail/onset inside dead air), normal sentence breaks → `0.200s` (6 frames), major chapter/rhetorical beats → `0.300s` (9 frames), while protecting live screencast UI scroll/click frames (masked pixel diff `> 4%`). Use zero-drift in-place `10ms` cosine-squared fades + frame-quantized `30fps` concat (`0.000ms` A/V drift), emit `cut_map.json` + remapped `transcript_edited.json`, and run `subtitles.mjs align` on the remapped transcript.
     - **Word-to-visual millisecond sync**: author every scene's `from`/`to`, `items[i].at`, and `spotlightAt` directly against remapped spoken timestamps (`±0.08s`); show the subject at the start of the scene and reveal each detail when it is named; when UI chrome shifts dynamically (e.g., right panel opens or multi-line paste shifts workspace badges upward), split `screenFocus` at the exact transition frame (`zoomInSec: 0`) so `redactions` and `spotlight` track the shifted pixels with zero leaked frames.
     - **Calm editorial `screenFocus` & spotlight discipline**:
       - Warm cream studio paper (`#F8F4E8`), floating rounded screen window (`r=16`, hairline border), and **100% original screen brightness with zero dimming** on non-spotlighted clips (always convert `rgba` once at output via `scale=out_color_matrix=bt709:out_range=tv,format=yuv420p` to avoid graying white screens).
       - `spotlight` is **optional**: omit it when `focus.crop` already frames the target; only spotlight sub-regions occupying **< 40%** of the crop (`compose.mjs --check` warns above 50%). Measure every spotlight box at 1:1 resolution with `python3 "$SKILL/scripts/measure-spotlight.py"` before rendering.
       - Default `screenFocus` spotlight uses adaptive architectural L-shaped corner brackets (`theme: "light"` → `#22529A` cobalt, `theme: "dark"` → `#F5B82E` amber), hairline perimeter trace, single entrance specular glint, whisper-soft outside vignette (`dimOpacity: 0.12–0.15`), and optional minimal docked callout (`label`) — never thick solid orange QA rectangles.
       - **Opening spoiler discipline**: for comparison / PK / reveal videos, never spoil the final comparison card at the opening; open on the real trigger footage (tweet/site/app) and save the comparison verdict for the climax.
       - Sequence spotlights by actual UI state, keep zoomed `focus.crop` clear of `cameraPip.source`, and inspect raw footage for enlarged webcam / prop showcases (promote those spans to hero camera shots). See [`references/scene-selection.md`](references/scene-selection.md).

### Gate 2: Declarative `episode.json`, QA & Contact Sheet

1. Plan or align subtitles (see Standalone Subtitles below for presets). In a long course, simplifying the graphics still leaves [spoken captions](references/scene-selection.md#course-captions) on by default. Use the final edited speech timings, including speed changes. Honor explicit requests to omit captions.
   ```bash
   node "$SKILL/scripts/subtitles.mjs" plan _work/transcript.json \
     --fixes _work/fixes.json --preset h1-hannotate-soft \
     --out _work/subtitles.json --srt _work/subtitles.srt
   ```
2. Validate layout, contrast, audio license rules, and timing:
   ```bash
   node "$SKILL/scripts/compose.mjs" _work/episode.json --check
   ```
3. Optional interactive timeline preview in HyperFrames Studio:
   ```bash
   node "$SKILL/scripts/compose.mjs" _work/episode.json --project _work/hyperframes
   npx --prefix "$SKILL" hyperframes preview _work/hyperframes
   ```
4. Check raw footage finishing before rendering: `framed-ip` defaults to `"beauty": "natural"` for unretouched camera footage. When the source video already has enough in-camera or app beauty smoothing, set `"beauty": "off"` directly in `episode.json` before rendering (or pass `--no-beauty` / set `"beauty": "off"` in `.fango-cut.json` when scaffolding new episodes with `init-talking-head.mjs`) to avoid double-smoothing facial detail.
5. Check brand assets before rendering: if `framed-ip` has no explicit `mascot` (or legacy `sticker`) / `avatar` configured in `.fango-cut.json` or `episode.json`, confirm with the user whether to replace the built-in 0xFANGO demo mascot with their own artwork or disable it (`"mascot": false`, `"avatar": false` / `--no-mascot`) before producing a publishable video.
6. Render a contact sheet with real footage, subtitles, and PiP cutout for visual inspection:
   ```bash
   node "$SKILL/scripts/compose.mjs" _work/episode.json --sheet _work/sheet.jpg
   ```
   For custom Canvas animation scenes, render a strip with `scripts/render-anim.mjs --strip`. Confirm layout before full render.
7. After any recut or speed change, verify the retained speech at joins and inspect every course focus at entry, hold, result and exit against the final audio timing. Recheck affected passages after fixes. Report any unverified listening or visual checks.

### Gate 3: Audio Preview & Final Render

```bash
# 1. Fast audio-only mix preview (1-2s)
node "$SKILL/scripts/compose.mjs" _work/episode.json --audio-preview _work/audio-preview.mp3

# 2. Full render (auto-resolves to <episodeDir>/<slug>.mp4 + matching .srt)
node "$SKILL/scripts/compose.mjs" _work/episode.json --render
```

Useful render flags & defaults:
- **Voice-first clean audio (default)**: automatic SFX is **off by default** (`sfxPack: "off"`, `sfxDensity: "off"`) across portrait and landscape episodes, keeping clean normalized voice + gentle ducked BGM with zero distracting transition/UI sounds. Explicit per-scene `scene.sfx` cues still work unless `audio.sfx: false` is set.
- **Platform-ready video bitrate (default)**: final H.264 masters encode with resolution-scaled VBV ABR (`10 Mbps` target / `16 Mbps` maxrate / `20 Mbps` bufsize at 1080p) and a `1s` GOP (`-g <fps> -keyint_min <fps>`) so static-heavy screencasts avoid `< 2 Mbps` CRF bitrate collapse on short-video platforms. Override per episode via `videoEncode` (`{ mode: "abr" | "crf", bitrateKbps, maxrateKbps, bufsizeKbps, crf, gop, preset }`).
- `--dry-audio`: voice-only clean master (skip BGM/SFX, useful when finishing music in an NLE)
- Optional SFX packs (opt-in via `audio.sfxPack` or `audio.sfx: true`):
  - `"sfxPack": "tactile-explainer"`: real-recorded, pitchless physical & UI foley (`tactile/*`) with deterministic round-robin variation (`keyAt`, `enterAt`, `typeAt`, `clickAt`, `popAt`, `shutterAt`, `paperAt`, `whooshAt`)
  - `"sfxPack": "framed-editorial"` / `"landscape-screencast"` / `"broadcast-chime"`: restrained editorial cues or talking-head chimes
- `--remux-video`: lossless video copy for instant audio remix iterations
- `--alpha broll.mov`: also emit a transparent ProRes 4444 B-roll overlay

## Standalone Subcommands

### Custom-Font Subtitles (`scripts/subtitles.mjs`)

Five built-in presets in `presets/`:
- `h1-hannotate-soft`: hand-lettered style (`Hannotate SC` on macOS, SIL OFL rounded fallback cross-platform) + `Maple Mono NF CN`
- `f1-cream-round`: warm cream rounded sans + dark stroke (`Resource Han Rounded CN` / `Noto Sans CJK SC`)
- `s2-clean-shadow`: clean white sans with soft shadow, auto-switches to dark ink on light B-roll backgrounds
- `s4-top-wave`: high-contrast, single-line portrait captions for the top progress rail.
- `s3-contrast`: bold sans on a fitted translucent charcoal backing for mixed footage and diagrams. Select with `--preset s3-contrast` or `"subtitlePreset": "s3-contrast"` in an episode. Uses the portrait frame window and picture-in-picture insets by default.

```bash
# Semantic line alignment (recommended when Whisper punctuation is mechanical)
node "$SKILL/scripts/subtitles.mjs" align transcript.json lines.txt \
  --fixes fixes.json --preset s2-clean-shadow --out subtitles.json --srt subtitles.srt

# Burn in MP4 or export transparent ProRes 4444 MOV (pass --scenes for PiP avoidance)
node "$SKILL/scripts/subtitles.mjs" render talk.mp4 subtitles.json out.mp4 --preset s2-clean-shadow --scenes episode.json
node "$SKILL/scripts/subtitles.mjs" render talk.mp4 subtitles.json subtitles_alpha.mov --preset s2-clean-shadow
```

### 16:9 Screencast Semantic Focus (`scripts/screencast-focus.py`)

Static-first 1920x1080 screencast compositor with UI spotlighting, locked rounded webcam PiP, chapter pills, optional mouth-noise cleanup (`--clean-mouth-noise`), and BGM + frame-synced desktop UI interaction SFX mixing (`--audio-mix`, `--remux-audio`, `--audio-preview`). See [`references/landscape-and-audio-cleanup.md`](./references/landscape-and-audio-cleanup.md).

### Mouth-Noise & Long-Pause Cleanup (`scripts/clean-mouth-noise.py`)

Replaces lip-smacks and swallows with real sampled room tone using 30ms cosine crossfades without jump cuts (`audio-clean`), or trims long pauses (`breath-cut`).

### Living Sketchnote Knowledge Animation (`templates/sketchnote-engine.js`, `scripts/sketchnote-audit.mjs`, `scripts/render-anim.mjs`)

For concept-heavy explainers that need animated hand-drawn diagrams alongside live webcam PiP (instead of static PPT sticker slides), build deterministic `window.render(t)` + `window.auditAt(t)` HTML/Canvas scenes on top of `templates/sketchnote-engine.js` and enforce all 4 hard camera/framing invariants before full 30fps render:
1. **Locked-Camera Speaking**: `vx = vy = vz = 0` inside every `hold` shot while the speaker explains.
2. **Breath-Gap Whip Pans**: camera motion occurs strictly inside natural `0.50–0.65s` breath pauses between topics.
3. **Strict Zone Isolation + Poster Bloom**: during any speaking `hold`, only the active zone has `alpha = 1` (`0%` unrelated whiteboard bleed); all completed zones bloom together only on intentional `POSTER` pull-backs with zero PiP overlap.
4. **16:9 Landscape Zones + Mechanical Audit**: author multi-step/branching concepts as compact 16:9 horizontal layouts (never tall scrolling stacks) and pass `node "$SKILL/scripts/sketchnote-audit.mjs" <index.html> --ranges "..."` with 0 violations before rendering via `scripts/render-anim.mjs` or parallel Playwright workers.

## References

| File | Covers |
|---|---|
| [`references/visual-grammar.md`](./references/visual-grammar.md) | Layout safety zones, contrast thresholds, cold-hook pacing, audio ducking & LUFS specs, studio lighting tips |
| [`references/visual-assets-strategy.md`](./references/visual-assets-strategy.md) | Preparing illustrations and screen captures for portrait overlays |
| [`references/asset-taxonomy.md`](./references/asset-taxonomy.md) | Six semantic editing-asset bins, `mascot` vs `overlays`, cover/reference separation, and NLE/ChatCut hybrid workflow |
| [`references/landscape-and-audio-cleanup.md`](./references/landscape-and-audio-cleanup.md) | 16:9 screencast focus pipeline, speech-rhythm tightening, tactile SFX pack, and mouth-noise DSP cleanup |
| [`references/sketchnote-motion-rules.md`](./references/sketchnote-motion-rules.md) | Living Sketchnote aesthetic, 4 hard locked-camera/zone-isolation invariants, and automated framing audit |

## Verification

Run the test suite after editing scripts or themes:

```bash
npm --prefix "$SKILL" test
```

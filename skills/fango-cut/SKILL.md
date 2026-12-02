---
name: fango-cut
description: |
  End-to-end video editing pipeline for talking-head and screencast videos powered by HyperFrames, Whisper, and FFmpeg. Covers word-level transcription, mouth-noise cleanup, custom-font smart subtitles with PiP avoidance, 21 declarative HTML/Canvas themes, Apple Vision portrait framing and cutout, 16:9 screencast semantic spotlighting, and EBU R128 audio mixing.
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
  "sticker": "./brand/mascot.png",
  "avatar": "./brand/avatar.jpg"
}
```

### Built-in Demo Mascot & Usage Terms

- **Code & themes (CC BY-NC 4.0)**: all scripts, themes, frame geometry, progress bar, and motion templates in `fango-cut` are licensed under CC BY-NC 4.0 for non-commercial use. Personal study, research, and other non-commercial uses are permitted directly; commercial use (including selling, use within paid products or services, client deliverables, or internal for-profit company use) requires prior written confirmation from 0xFANGO (see repository `LICENSE`).
- **Bundled mascot artwork (0xFANGO IP)**: the default `framed-ip` mascot (`themes/framed-ip/assets/fango-sticker.png`) and avatar (`themes/framed-ip/assets/fango-avatar.jpg`) belong to the author (0xFANGO) and are bundled solely so first-time test renders work out of the box.
- **Agent rule before publishable renders**: when using `framed-ip`, check whether `.fango-cut.json` or `episode.json` explicitly configures `sticker` and `avatar`. If either is unset, ask the user before rendering a publishable cut whether they want to:
  1. Plug in their own IP mascot, logo, or avatar via `.fango-cut.json` (`sticker` / `avatar`) or CLI (`--sticker` / `--avatar`);
  2. Disable both (`--no-mascot`, or `"sticker": false` and `"avatar": false`) for a clean text-only progress bar; or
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

Add `--clean-noise` to strip lip-smacks and swallows first, `--no-beauty` (or `--beauty off`) when the raw footage already has sufficient in-camera/app beauty smoothing, `--no-mascot` (or `--sticker <path>` / `--avatar <path>`) to disable or replace the built-in `framed-ip` demo mascot, `--transcript transcript.json` to reuse existing ASR output, or `--out-dir <path>` to target a specific folder.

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
3. Pick a canvas orientation (`9:16` `portrait` 1080x1920, `16:9` `landscape` 1920x1080, or `4:3` `standard` 1440x1080) and a `framed-ip` palette (`Y1`–`Y8`, `B1` `risograph-cobalt`, or `F4` `warm-butter`: bright warm-butter graph paper `#F3DFAC` + cobalt `#2B5EA8` + persimmon `#E45222`), then plan beat templates before rendering:
   - **Speaker & depth beats**: `depthKeywords` (oversized keywords placed behind the speaker with automatic macOS Apple Vision foreground person occlusion and verbal highlight timing), `cornerNote` (corner callout pill), `cornerChars` (4-corner kinetic label), `tiltAside` (tilted talking-head aside), `splitStage` (upper pixel-exact Retina UI `image` OR live external desktop screencast `clip` (`ratio: "screen-heavy"`, macOS window chrome, feathered `redactions`, and timed `clipAnnotations` [`scanRow`, `spotlight`, `callout`]) + lower live speaker), `splitWipe` (before/after live wipe), `frostedBeat` (frosted chapter emphasis), `circleAvatar` (circular portrait + kinetic copy), `framePullback` (pulled-back viewport), `irisSignoff` (closing iris sign-off).
   - **AI demos & clean diagrams**: `visualFlow` (visual-first sticker/icon progression with 2–4 word pill labels, timed arrows/plus connectors, zero prose walls, and optional live webcam PiP), `chatMockup` (`prompt` with timed phrase underlines, `artifact` with animated PRD/spec focus, and `workbench` split chat + live preview responsive across `16:9`, `4:3`, and `9:16`), `gridFlow`, `gridStack`, `gridNote`, `gridQuote`, `gridConcept`, `floatVisual`.
   - **Landscape screencast focus**: `screenFocus` (pairs with `mode: "screen-focus"` to keep 80–85% of a landscape screencast on the real screen with crop zoom, spotlight ring, compact chapter pill, subtle feathered privacy redactions, and right-column contextual `slip` card below the webcam PiP, reserving `broll-full` for 15–20% high-impact beats).
     - **Subtle privacy redactions (`scene.redactions`)**: default `style: "soft-blur"` applies a feathered FFmpeg Gaussian blur (`blur: 18`, `feather: 10`, zero dashed box or mismatched tint) so unrelated personal chats, session lists, notifications, or quota cards melt invisibly into the host UI; use `style: "frost"` for a borderless glass veil or `style: "pill"` + `label` only when an explicit caption is wanted. Works on both cropped and full-frame `screen-focus` scenes.
     - **Speech-rhythm & pause tightening (before scene timing)**: after mouth-noise cleanup, scan true acoustic dead air (`5ms` RMS hop, `-44 dB` threshold) and tighten awkward pauses via 4-tier cadence: mid-phrase stumbles/hesitations → `0.067s` (2 frames, keeping `>= 26ms` tail/onset inside dead air), normal sentence breaks → `0.200s` (6 frames), major chapter/rhetorical beats → `0.300s` (9 frames), while protecting live screencast UI scroll/click frames (masked pixel diff `> 4%`). Use zero-drift in-place `10ms` cosine-squared fades + frame-quantized `30fps` concat (`0.000ms` A/V drift), emit `cut_map.json` + remapped `transcript_edited.json`, and run `subtitles.mjs align` on the remapped transcript.
     - **Word-to-visual millisecond sync**: author every scene's `from`/`to`, `items[i].at`, and `spotlightAt` directly against remapped spoken timestamps (`±0.08s`); ensure `items[0].at` lands within `0.15–0.30s` of `scene.from` (zero blank-canvas stall); split scenes on every semantic turn so old visuals never linger after a topic shift; when UI chrome shifts dynamically (e.g., right panel opens or multi-line paste shifts workspace badges upward), split `screenFocus` at the exact transition frame (`zoomInSec: 0`) so `redactions` and `spotlight` track the shifted pixels with zero leaked frames.
     - **Screencast precision rules**: sequence spotlights by actual UI state (highlight trigger button first → switch to dropdown/panel on the exact frame it opens; split scenes when the page scrolls or OS zoom settles); keep zoomed `focus.crop` clear of `cameraPip.source` bounds to avoid leaking a raw camera corner; use `subtitles.mjs align` with semantic Chinese line breaks rather than pause-split captions; choose upbeat knowledge-sharing BGM (~95–108 BPM) over sleepy beds and frame-lock minimal realistic SFX (`mouse-click-clean`, `loupe-zoom`, `marker-highlight`) to visible UI actions.
   - Keep 75%+ of a talking-head video on the speaker (80–85%+ real screen for landscape screencasts); insert full-screen diagrams only on genuine topic shifts.
   - Preserve the speaker's opening words and order.

### Gate 2: Declarative `episode.json`, QA & Contact Sheet

1. Plan or align subtitles (see Standalone Subtitles below for presets):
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
5. Check brand assets before rendering: if `framed-ip` has no explicit `sticker` / `avatar` configured in `.fango-cut.json` or `episode.json`, confirm with the user whether to replace the built-in 0xFANGO demo mascot with their own artwork or disable it (`"sticker": false`, `"avatar": false` / `--no-mascot`) before producing a publishable video.
6. Render a contact sheet with real footage, subtitles, and PiP cutout for visual inspection:
   ```bash
   node "$SKILL/scripts/compose.mjs" _work/episode.json --sheet _work/sheet.jpg
   ```
   For custom Canvas animation scenes, render a strip with `scripts/render-anim.mjs --strip`. Confirm layout before full render.

### Gate 3: Audio Preview & Final Render

```bash
# 1. Fast audio-only mix preview (1-2s)
node "$SKILL/scripts/compose.mjs" _work/episode.json --audio-preview _work/audio-preview.mp3

# 2. Full render (auto-resolves to <episodeDir>/<slug>.mp4 + matching .srt)
node "$SKILL/scripts/compose.mjs" _work/episode.json --render
```

Useful render flags:
- `--dry-audio`: voice-only clean master (skip BGM/SFX, useful when finishing music in an NLE)
- Clean screencast mix: set `"sfx": false` with `"bgmUnderVoiceDb": -26` in `episode.json` `audio` to keep normalized voice and a quiet BGM bed with zero transition SFX
- **Tactile-explainer 80/20 SFX pack (`"sfxPack": "tactile-explainer"`, recommended default for high-information-density tech / screencast / whiteboard explainers)**: follows the pro-creator 80/20 rule (Ali Abdaal / Fireship / 何同学 / 影视飓风) — ~80% ultra-short, pitchless real-recorded physical & UI foley (`tactile/*` with automatic round-robin variation to prevent ear fatigue: `cues.keyAt` / numbered 1-2-3 steps → `tactile/key-thock-01..04`, `cues.enterAt` → `tactile/key-space-settle`, `cues.typeAt` → `tactile/typing-burst-short` & `typing-burst-creamy`, `cues.clickAt` → `tactile/click-mouse-01..02` & `click-ui-minimal`, `cues.popAt` → `tactile/pop-dry-soft` & `pop-explainer-crisp`, `cues.shutterAt` → `tactile/shutter-focus`, `cues.paperAt` → `tactile/paper-slide-warm`, `cues.whooshAt` → `tactile/whoosh-air-micro`) + ~20% curated `variety/*` emotional accents (blended `-2.0 dB`, strictly ~8–15 hits across a 7-minute video for hooks, myth-busting, twists & key reveals), optionally paired with 2–3 surgical `0.45–0.65s` BGM breath drops (`audio.muteRanges`) on core thesis lines
- **Variety-emotion curated SFX pack (`"sfxPack": "variety-emotion"`, recommended for pure talking-head, opinion & storytelling videos)**: uses the 20-SFX variety-emotion library (`variety/*` in `audio-library/catalog.json`) to match spoken emotions rather than flat generic clicks — e.g., `cues.hookAt` (`hook-sparkle`), `cues.keyAt` / `spotlightAt` (`key-drip-eerie`, deduped `< 1.8s`), `cues.questionAt` (`question-knock`), `cues.problemAt` (`problem-dingdong`), `cues.tipAt` / `clickAt` (`tip-system-start`), `cues.exciteAt` (`excite-heartbeat`), `cues.twistAt` / `contrastAt` (`twist-spring`), `cues.attentionAt` (`attention-gong`), `cues.correctAt` / `resolveAt` (`correct-chime`), `cues.wrongAt` (`wrong-dagger`), `cues.censorAt` (`censor-beep`), `cues.breakdownAt` (`breakdown-scream`), `cues.confusedAt` (`confused-dizzy`), `cues.suspenseAt` (`suspense-waterdrop`), `cues.setupAt` (`setup-glissando`), `cues.weirdAt` (`weird-charming`), `cues.mvpAt` (`mvp-drop`), `cues.helplessAt` (`helpless-down`), `cues.shockAt` (`shock-gasp`), and `cues.ideaAt` (`idea-thinking`). Apply with restraint (~4–7 semantic emotion hits/min, zero SFX on plain A-roll jump cuts) and verify balanced `gainDb` via `--audio-preview`.
- Broadcast talking-head chimes: set `"sfxPack": "broadcast-chime"` with `"sfxDensity": "normal"` (and per-item `at` timestamps on `gridStack` / `visualFlow` items) for crisp chimes on 1-2-3 enumerations & UI spotlights, soft UI pops, and silky air whooshes (zero dry paper slaps)
- `--remux-video`: lossless video copy for instant audio remix iterations
- `--alpha broll.mov`: also emit a transparent ProRes 4444 B-roll overlay

## Standalone Subcommands

### Custom-Font Subtitles (`scripts/subtitles.mjs`)

Three built-in presets in `presets/`:
- `h1-hannotate-soft`: hand-lettered style (`Hannotate SC` on macOS, SIL OFL rounded fallback cross-platform) + `Maple Mono NF CN`
- `f1-cream-round`: warm cream rounded sans + dark stroke (`Resource Han Rounded CN` / `Noto Sans CJK SC`)
- `s2-clean-shadow`: clean white sans with soft shadow, auto-switches to dark ink on light B-roll backgrounds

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

### Canvas Animation Renderer (`scripts/render-anim.mjs`)

Renders any custom deterministic `window.render(t)` HTML/Canvas scene into MP4, GIF, or QA frame strips via HyperFrames.

## References

| File | Covers |
|---|---|
| [`references/visual-grammar.md`](./references/visual-grammar.md) | Layout safety zones, contrast thresholds, cold-hook pacing, audio ducking & LUFS specs, studio lighting tips |
| [`references/visual-assets-strategy.md`](./references/visual-assets-strategy.md) | Four-tier visual overlay strategy (typography, real screenshots, minimal concepts, HTML diagrams) |
| [`references/landscape-and-audio-cleanup.md`](./references/landscape-and-audio-cleanup.md) | 16:9 screencast focus pipeline and mouth-noise DSP cleanup usage |

## Verification

Run the test suite after editing scripts or themes:

```bash
npm --prefix "$SKILL" test
```

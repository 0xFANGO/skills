# fango-cut

> Hand raw talking-head footage or 16:9 screencasts to your AI agent and render publish-ready `.mp4` + `.srt` files via declarative JSON, HyperFrames, Whisper, and FFmpeg.

English · [简体中文](fango-cut.zh-CN.md) · [← 0xFANGO/skills](../README.md)

`fango-cut` is an end-to-end agent video editing skill focused on two production pipelines: **9:16 portrait talking-head videos** and **16:9 landscape software screencasts**. Hand it raw camera or screen footage and let one declarative pipeline handle transcription, breath/noise cleanup, portrait framing, screencast spotlighting, smart subtitles, layout QA, and loudness normalization. Open the [local editor](#edit-in-the-browser) to change a cut or correct a caption by ear.

---

## Before & After Showcase: Portrait & Landscape

### 1. Portrait 9:16 — One-Command Talking-Head Editing (`framed-ip`)

Feed `fango-cut` raw phone/camera talking-head footage (left) and render a finished, publish-ready cut with `.srt` subtitles (right):

<p align="center">
  <img src="../assets/fango-cut/before-after-portrait.gif" alt="Portrait 9:16 before and after: raw talking-head footage vs fango-cut output" width="600" />
</p>

From a unedited recording to a finished episode in one declarative pass:

- **Portrait framing & studio bezel**: Apple Vision golden-ratio face reframing and portrait segmentation replace cluttered room backgrounds with warm studio bokeh, framed inside a high-contrast editorial bezel with 8 curated palettes (`Y1`–`Y8`) and a customizable progress bar. Built-in selective beauty skips double-smoothing when source footage is already camera-retouched (`--no-beauty`).
- **Pacing and scene templates**: automatic silence/breath tightening paired with semantic beat templates (`cornerNote`, `cornerChars`, `tiltAside`, `splitStage`, `splitWipe`, `frostedBeat`, `circleAvatar`, `framePullback`, `irisSignoff`) plus clean diagram cards (`gridFlow`, `gridStack`, `gridNote`) that stay strictly inside mobile platform safe areas.
- **Portrait talking-head + desktop UI (`splitStage` + `broadcast-chime`)**: pair pixel-exact Retina UI stills (`image`) or live desktop recordings (`clip` with `crop` → `cropTo` and soft-blur `redactions`) in the upper window (`ratio: "screen-heavy"`) with word-timed `clipAnnotations` (`scanRow`, `spotlight`, `callout`) above the live speaker, backed by the `broadcast-chime` studio SFX pack for crisp 1-2-3 enumeration chimes.
- **Word-timed custom subtitles**: local `whisper.cpp` word alignment, semantic line breaks, and automatic collision avoidance around cards and overlays.
- **Mouth-noise cleanup & editorial audio mix**: DSP room-tone replacement for lip-smacks/swallows, vocal-pocket EQ, sidechain BGM ducking, and two-pass EBU R128 loudness normalization (`-14 LUFS` portrait).

### 2. Landscape 16:9 — Screencast Semantic Focus & Spotlighting

Feed `fango-cut` an uncropped 16:9 desktop screen recording (left) and render a crisp 1920×1080 tutorial video with UI spotlighting, locked webcam PiP, and chapter pills (right):

<p align="center">
  <img src="../assets/fango-cut/before-after-landscape.gif" alt="Landscape 16:9 before and after: raw desktop screencast vs fango-cut spotlight output" width="840" />
</p>

Built specifically to fix unreadable text, cluttered menus, and jarring zoom fatigue in software walkthroughs:

- **Static-first framing & eased camera glides**: strips OS menu bars and browser chrome cleanly, keeping each view rock-steady and gliding smoothly only on genuine step transitions.
- **Semantic UI spotlighting**: dims surrounding distractions and illuminates the active input box or UI panel so viewers immediately lock onto the exact interaction.
- **Locked rounded webcam PiP**: extracts the raw corner webcam into a crisp, locked rounded PiP card that never gets zoomed, clipped, or dimmed during spotlight passes, while seamlessly inpainting the original footprint.
- **Chapter pills & landscape loudness**: automatically surfaces top-left chapter badges alongside custom-font subtitles and two-pass `-16 LUFS` normalization tuned for YouTube and Bilibili.

---

## Full Capability Overview

`fango-cut` breaks video production into 6 modular stages that run end-to-end or as standalone subcommands:

| Stage | What it solves | Scripts & capabilities |
|---|---|---|
| **1. Speech transcription & term fixes** | Word-level timing and domain terminology accuracy | [`scripts/transcribe.mjs`](../skills/fango-cut/scripts/transcribe.mjs) (`whisper.cpp` / ElevenLabs) + `fixes.json` dictionary |
| **2. Vocal cleanup & breath cutting** | Strips lip-smacks/swallows and tightens dead pauses | [`scripts/clean-mouth-noise.py`](../skills/fango-cut/scripts/clean-mouth-noise.py) (sampled room-tone + 30ms cosine crossfades; `audio-clean` & `breath-cut`) |
| **3. Portrait talking-head direction** | Face reframing, bokeh cutout, palettes and timed scene layouts, safe zones | [`scripts/init-talking-head.mjs`](../skills/fango-cut/scripts/init-talking-head.mjs) + [`scripts/compose.mjs`](../skills/fango-cut/scripts/compose.mjs) + [`scripts/cutout.swift`](../skills/fango-cut/scripts/cutout.swift) |
| **4. 16:9 screencast semantic focus** | Chrome cropping, UI spotlights, locked webcam PiP, chapter pills | [`scripts/screencast-focus.py`](../skills/fango-cut/scripts/screencast-focus.py) (deterministic OpenCV + Pillow compositor) |
| **5. Custom-font smart subtitles** | Semantic line alignment, PiP/card avoidance, light/dark switching | [`scripts/subtitles.mjs`](../skills/fango-cut/scripts/subtitles.mjs) (3 presets; MP4 burn-in, ProRes 4444 alpha MOV, SRT) |
| **6. Automated QA, audio mix & render** | DOM contrast/overlap checks, license QA, EBU R128 loudness, custom HTML scenes | [`scripts/compose.mjs`](../skills/fango-cut/scripts/compose.mjs) (Playwright QA + contact sheets) + [`scripts/audio-mix.mjs`](../skills/fango-cut/scripts/audio-mix.mjs) + [`scripts/render-anim.mjs`](../skills/fango-cut/scripts/render-anim.mjs) |

### Three-Gate Quality Workflow

Instead of blindly rendering from a prompt, agents following [`skills/fango-cut/SKILL.md`](../skills/fango-cut/SKILL.md) pass three explicit gates:

1. **Gate 1 (Transcribe and storyboard)**: correct the transcript, then choose each scene from the spoken passage. Keep the speaker for a personal observation, use real footage for an action and draw a diagram when it explains a relationship. See [scene selection](../skills/fango-cut/references/scene-selection.md).
2. **Gate 2 (Automated QA & Visual Contact Sheet)**: run `--check` (DOM contrast, text overflow, safe-area bounds, audio license validation), confirm raw-footage beauty and brand mascot settings, and inspect a real-footage `sheet.jpg` contact sheet before committing to a full render.
3. **Gate 3 (Audio Preview & Final Render)**: audit a 1–2s `--audio-preview` mix before running `--render` to output final `.mp4` + `.srt`. Supports lossless `--remux-video` for instant audio re-mixes and `--dry-audio` for NLE finishing.

[Watch a packing example switch from a process diagram to measured times and package contents](../assets/fango-cut/scene-selection.gif)

---

## Install & Setup

```sh
npx skills add 0xFANGO/skills --skill fango-cut
npm --prefix .agents/skills/fango-cut install
npx --prefix .agents/skills/fango-cut playwright-chromium install chromium
```

System prerequisites:

- **Node.js 22+**
- **FFmpeg & ffprobe** on `PATH`
- **whisper.cpp** (`whisper-cli` / `whisper-cpp` + `ggml-*.bin` in `~/.cache/whisper-cpp/` or `$WHISPER_MODEL`) for local ASR, or `ELEVENLABS_API_KEY`
- **Python 3** with `numpy` + `scipy` (for mouth-noise cleanup) and `opencv-python` + `Pillow` (for 16:9 screencast focus)

---

## Quick Start

### Edit in the browser

![The prepared video beside its editable elements and three timed tracks](../assets/fango-cut/editor.webp)

```sh
SKILL=.agents/skills/fango-cut
node "$SKILL/scripts/init-talking-head.mjs" talk.mp4 --title "My episode" --edit
```

Open the local address printed in the terminal and press play to watch the edit with sound. Select a row under **片中元素** or a clip on its track to seek to that moment. The preview highlights the selected image or caption. Choose **改字** to edit a caption or **移除** to remove one occurrence of an image or sound. Use **恢复** or undo to bring it back.

The background music row covers the entire cut. Audition a library track on its own, then apply it to hear the mix with the voice. The replace action beside a sound effect changes that occurrence. The picker uses the configured local audio catalog and identifies material synced with Eagle.

The editor autosaves and previews edits directly. Choose **导出 MP4** when you need a video file. The editor renders and downloads the movie. For an existing export of the current cut, choose **下载 MP4**. The matching SRT is available from **下载字幕** in the header. Both files also live in `editor-exports/` beside `episode.json`.

Keep the source footage and editable episode with the finished MP4. Images and sound already baked into a source video require the original layers. For precomposed sources, caption edits update the SRT sidecar.

Drag a music, sound effect or caption clip to move it. Select the clip and drag either edge to adjust its duration. Extending a sound effect beyond its source loops the audio. When captions touch, dragging into a neighbor shortens it while preserving at least one frame. To reopen an episode with a finished video of that revision, pass the MP4 to the editor.

```sh
node "$SKILL/scripts/editor-server.mjs" "output/My episode/_work/episode.json" --preview "output/My episode/My episode.mp4"
```

### Talking-Head Scaffold & Render

```sh
SKILL=.agents/skills/fango-cut

# 1. Scaffold a talking-head episode (add --no-beauty if already retouched, --no-mascot to hide demo mascot)
node "$SKILL/scripts/init-talking-head.mjs" talk.mp4 --title "Ship one thing cleanly"

# 2. Validate layout, contrast, audio licenses, and timing
node "$SKILL/scripts/compose.mjs" "output/Ship one thing cleanly/_work/episode.json" --check

# 3. Inspect a visual contact sheet with real footage + subtitles
node "$SKILL/scripts/compose.mjs" "output/Ship one thing cleanly/_work/episode.json" \
  --sheet "output/Ship one thing cleanly/_work/sheet.jpg"

# 4. Fast audio mix preview + final MP4 & SRT render
node "$SKILL/scripts/compose.mjs" "output/Ship one thing cleanly/_work/episode.json" \
  --audio-preview "output/Ship one thing cleanly/_work/audio-preview.mp3"
node "$SKILL/scripts/compose.mjs" "output/Ship one thing cleanly/_work/episode.json" --render
```

### Standalone Subcommands

```sh
# Custom-font subtitles only (MP4 burn-in or ProRes 4444 alpha MOV)
node "$SKILL/scripts/subtitles.mjs" align transcript.json lines.txt --preset s2-clean-shadow --out subtitles.json --srt subtitles.srt
node "$SKILL/scripts/subtitles.mjs" render talk.mp4 subtitles.json out.mp4 --preset s2-clean-shadow

# Mouth-noise DSP cleanup without changing visual timing
python3 "$SKILL/scripts/clean-mouth-noise.py" --input raw.mp4 --output clean.mp4 --mode audio-clean

# 16:9 screencast semantic focus compositor
python3 "$SKILL/scripts/screencast-focus.py" --spec shots.json --output screencast_final.mp4

# Render any custom deterministic window.render(t) HTML/Canvas scene
node "$SKILL/scripts/render-anim.mjs" custom-scene.html --out clip.mp4
```

---

## Unified Output Directory & Configuration

Every episode lands in a single directory—publishable `.mp4` and `.srt` at the root, intermediate editing files inside `_work/` (pass `--flat` to omit `_work/`):

```text
output/Ship one thing cleanly/
├── Ship one thing cleanly.mp4   # Publishable video
├── Ship one thing cleanly.srt   # Matching subtitles
└── _work/                       # Intermediate editing files
    ├── episode.json
    ├── transcript.json
    ├── fixes.json
    ├── sheet.jpg
    ├── audio-preview.mp3
    └── assets/
```

Drop a `.fango-cut.json` file in your project root to route renders straight into your publishing folder and set your own handle, mascot, or default beauty preset:

```json
{
  "outputDir": "~/Movies/ReadyToPublish",
  "handle": "@yourhandle",
  "cta": "See you next episode",
  "beauty": "natural",
  "sticker": "./brand/mascot.png",
  "avatar": "./brand/avatar.jpg"
}
```

Set `"sticker": false` and `"avatar": false` (or pass `--no-mascot`) to hide the built-in demo mascot, or `"beauty": "off"` when your camera/app already applies beauty smoothing. Configuration precedence: CLI flags > `FANGO_CUT_*` environment variables > `.fango-cut.json` > defaults.

> **Demo mascot & usage terms**: All scripts, frame layouts, templates, and progress-bar code in `fango-cut` are licensed under [CC BY-NC 4.0](../LICENSE) for non-commercial use. Personal study, research, and other non-commercial uses are permitted directly. Any commercial use (including selling, use within paid products or services, client deliverables, or internal for-profit company use) requires prior written confirmation from 0xFANGO. The bundled `framed-ip` mascot and avatar (`themes/framed-ip/assets/`) are 0xFANGO's personal IP artwork included only so first-run demos work out of the box. Before publishing or adapting, swap in your own mascot/logo via `.fango-cut.json` or disable them with `--no-mascot` (`"sticker": false`, `"avatar": false`) for a clean text-only progress bar.

---

## Scope & Limits

- Requires local FFmpeg and Node.js 22+. Apple Vision auto-reframing and portrait cutout run on macOS; Linux and Windows run all HTML template renders, subtitles, 16:9 screencast focus, audio mixing, and rendering without Vision cutout.
- Built for automated talking-head, screencast, and explainer editing—not a replacement for multi-track nonlinear color grading or complex keyframe VFX.
- Does not bundle copyrighted fonts, music, or SFX. Point `FANGO_CUT_AUDIO_LIBRARY` or `.fango-cut.json` to your own commercial-safe audio catalog (`CC0-1.0`, `Apache-2.0`, `MIT`, or verified royalty-free; `CC-BY-NC` is automatically blocked).

---

## Standing on the Shoulders of Giants

The linked shot list, playhead and versioned exports draw on the [video-talkcraft workbench](https://github.com/Vincentwei1021/video-talkcraft/tree/a2580bc56047870ea7a292c325055c875eb3ac50/workbench).

`fango-cut` builds on work from the open-source community:

- **[HyperFrames](https://github.com/heygen-com/hyperframes)** (Apache-2.0) — deterministic HTML-to-video rendering engine and Studio timeline preview.
- **[whisper.cpp](https://github.com/ggml-org/whisper.cpp)** (MIT) — fast local word-level speech transcription.
- **[FFmpeg](https://ffmpeg.org/)** — audio/video encoding, filters, and EBU R128 loudness normalization.
- **[Playwright](https://playwright.dev/)** (Apache-2.0) & **[GSAP](https://gsap.com/)** — automated DOM layout/contrast QA and motion helpers.
- **[OpenCV](https://opencv.org/)**, **[SciPy](https://scipy.org/)**, **[NumPy](https://numpy.org/)**, and **[Pillow](https://python-pillow.org/)** — screencast semantic focus and mouth-noise DSP cleanup.
- **Apple Vision & CoreImage** — macOS face framing and portrait segmentation.
- **Open-Source CJK & Mono Fonts (SIL OFL 1.1)** — [Noto CJK](https://github.com/notofonts/noto-cjk), [Resource Han Rounded](https://github.com/CyanoHao/Resource-Han-Rounded), [LXGW Marker Gothic](https://github.com/lxgw/LxgwMarkerGothic), and [Maple Mono](https://github.com/subframe7536/maple-font).

## Tests

```sh
npm --prefix skills/fango-cut test
```

## License

Code and documentation are licensed under [CC BY-NC 4.0](../LICENSE) for non-commercial use (commercial use requires prior written confirmation from 0xFANGO). The mascot IP artwork is © 0xFANGO and replaceable via config. See [`LICENSE`](../LICENSE).

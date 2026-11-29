# fango-cut

> Hand raw talking-head footage or 16:9 screencasts to your AI agent and render publish-ready `.mp4` + `.srt` files via declarative JSON, HyperFrames, Whisper, and FFmpeg.

English · [简体中文](fango-cut.zh-CN.md) · [← 0xFANGO/skills](../README.md)

`fango-cut` is an end-to-end agent video editing skill covering **9:16 portrait talking-head videos**, **16:9 landscape software screencasts**, and **21 deterministic HTML/Canvas motion themes**. Hand it raw camera or screen footage and let one declarative pipeline handle transcription, breath/noise cleanup, portrait framing, screencast spotlighting, smart subtitles, layout QA, and broadcast-standard loudness—no manual timeline dragging required.

---

## Before & After Showcase: Portrait & Landscape

### 1. Portrait 9:16 — One-Command Talking-Head Editing

Feed `fango-cut` raw phone/camera talking-head footage (left) and render a finished, publish-ready cut with `.srt` subtitles (right):

<p align="center">
  <img src="../assets/fango-cut/before-after-portrait.gif" alt="Portrait 9:16 before and after: raw talking-head footage vs fango-cut output" width="600" />
</p>

From a `2:43` unedited recording to a `2:24` finished episode in one declarative pass:

- **Portrait framing & studio bezel**: Apple Vision golden-ratio face reframing and portrait segmentation replace cluttered room backgrounds with warm studio bokeh, framed inside a high-contrast editorial bezel with a customizable progress bar. Built-in selective beauty skips double-smoothing when source footage is already camera-retouched.
- **Pacing & declarative layout switches**: automatic silence/breath tightening (`2:43 -> 2:24`) paired with semantic beat templates (`tiltAside`, `cornerNote`, `splitStage`, `frostedBeat`) that stay strictly inside mobile platform safe areas.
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

### 3. 21 Built-In HTML/Canvas Motion & Diagram Themes

When a talking-head video or walkthrough needs an animated diagram, comparison card, or visual cutaway, `fango-cut` ships 21 themes (3 core video chassis + 18 motion graphics and diagram themes) rendered deterministically via [HyperFrames](https://github.com/heygen-com/hyperframes):

| Living Screencast | Swiss Motion | Paper Popup |
|---|---|---|
| <img src="../assets/fango-cut/previews/living-screencast.gif" alt="living-screencast preview" width="260" /> | <img src="../assets/fango-cut/previews/swiss-motion.gif" alt="swiss-motion preview" width="260" /> | <img src="../assets/fango-cut/previews/paper-popup.gif" alt="paper-popup preview" width="260" /> |

Browse all 21 themes, selection guidelines, and live GIF previews in [`docs/fango-cut-themes.md`](fango-cut-themes.md).

---

## Full Capability Overview

`fango-cut` breaks video production into 6 modular stages that run end-to-end or as standalone subcommands:

| Stage | What it solves | Scripts & capabilities |
|---|---|---|
| **1. Speech transcription & term fixes** | Word-level timing and domain terminology accuracy | [`scripts/transcribe.mjs`](../skills/fango-cut/scripts/transcribe.mjs) (`whisper.cpp` / ElevenLabs) + `fixes.json` dictionary |
| **2. Vocal cleanup & breath cutting** | Strips lip-smacks/swallows and tightens dead pauses | [`scripts/clean-mouth-noise.py`](../skills/fango-cut/scripts/clean-mouth-noise.py) (sampled room-tone + 30ms cosine crossfades; `audio-clean` & `breath-cut`) |
| **3. Portrait talking-head direction** | Face reframing, bokeh cutout, platform safe zones, beat layouts | [`scripts/init-talking-head.mjs`](../skills/fango-cut/scripts/init-talking-head.mjs) + [`scripts/compose.mjs`](../skills/fango-cut/scripts/compose.mjs) + [`scripts/cutout.swift`](../skills/fango-cut/scripts/cutout.swift) |
| **4. 16:9 screencast semantic focus** | Chrome cropping, UI spotlights, locked webcam PiP, chapter pills | [`scripts/screencast-focus.py`](../skills/fango-cut/scripts/screencast-focus.py) (deterministic OpenCV + Pillow compositor) |
| **5. Custom-font smart subtitles** | Semantic line alignment, PiP/card avoidance, light/dark switching | [`scripts/subtitles.mjs`](../skills/fango-cut/scripts/subtitles.mjs) (3 presets; MP4 burn-in, ProRes 4444 alpha MOV, SRT) |
| **6. Automated QA, audio mix & render** | DOM contrast/overlap checks, license QA, EBU R128 loudness | [`scripts/compose.mjs`](../skills/fango-cut/scripts/compose.mjs) (Playwright QA + contact sheets) + [`scripts/audio-mix.mjs`](../skills/fango-cut/scripts/audio-mix.mjs) |

### Three-Gate Quality Workflow

Instead of blindly rendering from a prompt, agents following [`skills/fango-cut/SKILL.md`](../skills/fango-cut/SKILL.md) pass three explicit gates:

1. **Gate 1 (Transcribe & Storyboard)**: transcribe actual spoken audio and apply terminology fixes first; keep 75%+ of talking-head runtime on the speaker and insert overlays only on real topic shifts.
2. **Gate 2 (Automated QA & Visual Contact Sheet)**: run `--check` (DOM contrast, text overflow, safe-area bounds, audio license validation), confirm raw-footage beauty and brand mascot settings, and inspect a real-footage `sheet.jpg` contact sheet before committing to a full render.
3. **Gate 3 (Audio Preview & Final Render)**: audit a 1–2s `--audio-preview` mix before running `--render` to output final `.mp4` + `.srt`. Supports lossless `--remux-video` for instant audio re-mixes and `--dry-audio` for NLE finishing.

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

### Talking-Head Scaffold & Render

```sh
SKILL=.agents/skills/fango-cut

# 1. Scaffold a talking-head episode (add --no-beauty if already retouched, --no-mascot to hide demo mascot)
node "$SKILL/scripts/init-talking-head.mjs" talk.mp4 --title "Ship one thing cleanly"

# 2. Validate layout, contrast, audio licenses, and timing
node "$SKILL/scripts/compose.mjs" "output/Ship one thing cleanly/_work/episode.json" --check

# 3. Inspect a visual contact sheet with real footage + subtitles
node "$SKILL/scripts/compose.mjs" "output/Ship one thing cleanly/_work/episode.json"   --sheet "output/Ship one thing cleanly/_work/sheet.jpg"

# 4. Fast audio mix preview + final MP4 & SRT render
node "$SKILL/scripts/compose.mjs" "output/Ship one thing cleanly/_work/episode.json"   --audio-preview "output/Ship one thing cleanly/_work/audio-preview.mp3"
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

> **Demo mascot & derivative use**: All scripts, 21 themes, frame layouts, and progress-bar code are MIT-licensed and free to fork, remix, or use commercially. The bundled `framed-ip` mascot and avatar (`themes/framed-ip/assets/`) are 0xFANGO's personal IP artwork included only so first-run demos work out of the box—before publishing or remixing, swap in your own mascot/logo via `.fango-cut.json` or disable them with `--no-mascot` (`"sticker": false`, `"avatar": false`) for a clean text-only progress bar.

---

## Scope & Limits

- Requires local FFmpeg and Node.js 22+. Apple Vision auto-reframing and portrait cutout run on macOS; Linux and Windows run all HTML/Canvas themes, subtitles, 16:9 screencast focus, audio mixing, and rendering without Vision cutout.
- Built for automated talking-head, screencast, and explainer editing—not a replacement for multi-track nonlinear color grading or complex keyframe VFX.
- Does not bundle copyrighted fonts, music, or SFX. Point `FANGO_CUT_AUDIO_LIBRARY` or `.fango-cut.json` to your own commercial-safe audio catalog (`CC0-1.0`, `Apache-2.0`, `MIT`, or verified royalty-free; `CC-BY-NC` is automatically blocked).

---

## Standing on the Shoulders of Giants

`fango-cut` builds on work from the open-source community:

- **[HyperFrames](https://github.com/heygen-com/hyperframes)** (Apache-2.0) — deterministic HTML-to-video rendering engine and Studio timeline preview.
- **[whisper.cpp](https://github.com/ggml-org/whisper.cpp)** (MIT) — fast local word-level speech transcription.
- **[FFmpeg](https://ffmpeg.org/)** — audio/video encoding, filters, and EBU R128 loudness normalization.
- **[Playwright](https://playwright.dev/)** (Apache-2.0) & **[GSAP](https://gsap.com/)** — automated DOM layout/contrast QA and motion helpers.
- **[OpenCV](https://opencv.org/)**, **[SciPy](https://scipy.org/)**, **[NumPy](https://numpy.org/)**, and **[Pillow](https://python-pillow.org/)** — screencast semantic focus and mouth-noise DSP cleanup.
- **Apple Vision & CoreImage** — macOS face framing and portrait segmentation.
- **Open-Source CJK & Mono Fonts (SIL OFL 1.1)** — [Noto CJK](https://github.com/notofonts/noto-cjk), [Resource Han Rounded](https://github.com/CyanoHao/Resource-Han-Rounded), [LXGW Marker Gothic](https://github.com/lxgw/LxgwMarkerGothic), and [Maple Mono](https://github.com/subframe7536/maple-font).
- **[Lemo-Opuscar](https://github.com/lemomo-ai/lemo-opuscar)** — editorial pacing and physical-media visual inspiration for video direction (all rules and code in this repository are authored independently).

## Tests

```sh
npm --prefix skills/fango-cut test
```

## License

Code and documentation are MIT; default demo mascot and showcase media are © 0xFANGO and replaceable via config. See [`LICENSE`](../LICENSE).

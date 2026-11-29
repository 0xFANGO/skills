# fango-cut

> Edit talking-head and screencast videos end-to-end with HyperFrames, Whisper, custom-font subtitles, 21 themes, and FFmpeg.

English · [简体中文](README.zh-CN.md) · [← 0xFANGO/skills](../../README.md)

`fango-cut` turns raw talking-head footage or 16:9 software screencasts into finished `.mp4` and `.srt` files from declarative JSON and HTML/Canvas themes—no timeline dragging required.

## Showcase

Feed `fango-cut` raw talking-head footage (left) and render a finished, publish-ready cut + `.srt` subtitles (right) from one declarative pipeline:

<p align="center">
  <img src="../../assets/fango-cut-before-after.gif" alt="Before and after comparison: raw talking-head footage vs fango-cut output" width="600" />
</p>

From a `2:43` raw camera recording to a `2:24` finished episode in one pass:

- **Framing & studio look**: golden-ratio face reframing, portrait segmentation with warm studio background bokeh, editorial frame bezel, and an animated progress bar.
- **Pacing & layout switches**: automatic breath/silence tightening (`2:43 -> 2:24`) plus declarative scene templates (`tiltAside`, `cornerNote`, `splitStage`, `frostedBeat`) without touching a timeline.
- **Custom-font subtitles**: local `whisper.cpp` word-level timing, semantic line breaks, and automatic layout avoidance.
- **Audio cleanup & mix**: mouth-noise DSP cleanup, vocal-pocket EQ, sidechain BGM ducking, and two-pass EBU R128 loudness normalization (`-14 LUFS` portrait / `-16 LUFS` landscape).

When an episode also needs animated diagrams or B-roll inserts, `fango-cut` includes 21 built-in HTML/Canvas themes rendered deterministically via [HyperFrames](https://github.com/heygen-com/hyperframes) — browse all 21 previews in [`THEMES.md`](THEMES.md).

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

## Quick Start

```sh
SKILL=.agents/skills/fango-cut

# 1. Scaffold a talking-head episode (writes _work/episode.json, transcript.json, fixes.json)
#    Pass --no-beauty when raw footage already has sufficient in-camera/app beauty smoothing
node "$SKILL/scripts/init-talking-head.mjs" talk.mp4 --title "Ship one thing cleanly"

# 2. Validate layout, contrast, and timing
node "$SKILL/scripts/compose.mjs" "output/Ship one thing cleanly/_work/episode.json" --check

# 3. Inspect a visual contact sheet with real footage + subtitles
node "$SKILL/scripts/compose.mjs" "output/Ship one thing cleanly/_work/episode.json"   --sheet "output/Ship one thing cleanly/_work/sheet.jpg"

# 4. Render final MP4 + SRT directly to the episode root
node "$SKILL/scripts/compose.mjs" "output/Ship one thing cleanly/_work/episode.json" --render
```

## Unified Output Directory

By default, each episode lands in `./output/<episode>/`:

```text
output/Ship one thing cleanly/
├── Ship one thing cleanly.mp4   # Publishable video
├── Ship one thing cleanly.srt   # Matching subtitles
└── _work/                       # Intermediate editing files (omit with --flat)
    ├── episode.json
    ├── transcript.json
    ├── fixes.json
    ├── sheet.jpg
    └── assets/
```

To route renders straight into your working or publishing folder (and set your own handle, mascot, or default beauty mode), drop a `.fango-cut.json` file in your project root:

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

Set `"sticker": false` and `"avatar": false` to hide the built-in demo mascot, or `"beauty": "off"` when your camera/app already applies beauty smoothing. Configuration precedence: CLI flags > `FANGO_CUT_*` environment variables > `.fango-cut.json` > defaults.

## What It Includes

- **Talking-head compositor** (`scripts/compose.mjs`, `scripts/init-talking-head.mjs`): 21 built-in themes in [`THEMES.md`](THEMES.md), Playwright DOM contrast & safe-zone QA, Apple Vision face framing & cutout (`scripts/cutout.swift`), and HyperFrames Studio preview.
- **Custom-font subtitle pipeline** (`scripts/subtitles.mjs`, `presets/`): Whisper word-level timing, semantic line alignment (`align`), automatic PiP avoidance, light/dark background switching, MP4 burn-in, ProRes 4444 alpha MOV, and SRT export.
- **16:9 screencast semantic focus** (`scripts/screencast-focus.py`): static-first spotlighting, smooth shot gliding, locked rounded webcam PiP, and chapter pills.
- **Mouth-noise DSP cleanup** (`scripts/clean-mouth-noise.py`): replaces lip-smacks and swallows with real sampled room tone via 30ms cosine crossfades (`audio-clean`) or trims long pauses (`breath-cut`).
- **Editorial audio mixer** (`scripts/audio-mix.mjs`): vocal-pocket EQ, gentle sidechain ducking, commercial-license QA (blocks `CC-BY-NC`), and two-pass EBU R128 normalization (`-14 LUFS` portrait / `-16 LUFS` landscape).

## Scope & Limits

- Requires local FFmpeg and Node.js 22+. Apple Vision auto-reframing and portrait cutout run on macOS; other platforms run all HTML/Canvas themes, subtitles, audio mixing, and rendering without Vision cutout.
- Not a replacement for multi-track nonlinear color grading or complex keyframe VFX.
- Does not bundle copyrighted fonts, music, or SFX. Bring your own commercial-safe audio catalog (`CC0-1.0`, `Apache-2.0`, `MIT`, or verified royalty-free) via `FANGO_CUT_AUDIO_LIBRARY` or `.fango-cut.json`.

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

Code and documentation are MIT; default demo mascot assets are © 0xFANGO and replaceable via config. See [`../../LICENSE`](../../LICENSE).

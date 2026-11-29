# fango-cut

> Edit talking-head and screencast videos end-to-end with HyperFrames, Whisper, custom-font subtitles, 21 themes, and FFmpeg.

`fango-cut` turns raw talking-head footage or 16:9 software screencasts into finished `.mp4` and `.srt` files from declarative JSON and HTML/Canvas themes—no timeline dragging required.

<p align="center">
  <img src="../../assets/fango-cut-before-after.gif" alt="Before and after comparison: raw talking-head footage vs fango-cut output" width="560" />
</p>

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
node "$SKILL/scripts/init-talking-head.mjs" talk.mp4 --title "Ship one thing cleanly"

# 2. Validate layout, contrast, and timing
node "$SKILL/scripts/compose.mjs" output/"Ship one thing cleanly"/_work/episode.json --check

# 3. Inspect a visual contact sheet with real footage + subtitles
node "$SKILL/scripts/compose.mjs" output/"Ship one thing cleanly"/_work/episode.json \
  --sheet output/"Ship one thing cleanly"/_work/sheet.jpg

# 4. Render final MP4 + SRT directly to the episode root
node "$SKILL/scripts/compose.mjs" output/"Ship one thing cleanly"/_work/episode.json --render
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

To route renders straight into your publishing folder (and set your own handle/mascot), drop a `.fango-cut.json` file in your project root:

```json
{
  "outputDir": "~/Movies/ReadyToPublish",
  "handle": "@yourhandle",
  "cta": "See you next episode",
  "sticker": "./brand/mascot.png",
  "avatar": "./brand/avatar.jpg"
}
```

Set `"sticker": false` and `"avatar": false` to hide the built-in demo mascot. Configuration precedence: CLI flags > `FANGO_CUT_*` environment variables > `.fango-cut.json` > defaults.

## What It Includes

- **Talking-head compositor** (`scripts/compose.mjs`, `scripts/init-talking-head.mjs`): 21 built-in themes in [`THEMES.md`](THEMES.md), Playwright DOM contrast & safe-zone QA, Apple Vision face framing & cutout (`scripts/cutout.swift`), and HyperFrames Studio preview.
- **Custom-font subtitle pipeline** (`scripts/subtitles.mjs`, `presets/`): Whisper word-level timing, semantic line alignment (`align`), automatic PiP avoidance, light/dark background switching, MP4 burn-in, ProRes 4444 alpha MOV, and SRT export.
- **16:9 screencast semantic focus** (`scripts/screencast-focus.py`): static-first spotlighting, smooth shot gliding, locked rounded webcam PiP, and chapter pills.
- **Mouth-noise DSP cleanup** (`scripts/clean-mouth-noise.py`): replaces lip-smacks and swallows with real sampled room tone via 30ms cosine crossfades (`audio-clean`) or trims long pauses (`breath-cut`).
- **Editorial audio mixer** (`scripts/audio-mix.mjs`): vocal-pocket EQ, gentle sidechain ducking, commercial-license QA (blocks `CC-BY-NC`), and two-pass EBU R128 normalization (`-14 LUFS` portrait / `-16 LUFS` landscape).

## What It Doesn't Do

- Not a replacement for multi-track nonlinear color grading or complex keyframe VFX.
- Does not bundle copyrighted music, sound effects, or commercial fonts (bring your own CC0/MIT/royalty-free audio catalog via `FANGO_CUT_AUDIO_LIBRARY`).

## Tests

```sh
npm --prefix skills/fango-cut test
```

## License

Code and documentation are MIT; default demo mascot assets are © 0xFANGO and replaceable via config. See [`../../LICENSE`](../../LICENSE).

<p align="center">
  <img src="assets/fango-mascot.png" alt="0xFANGO mascot" width="132" />
</p>

<h1 align="center">0xFANGO/skills</h1>

<p align="center">
  Agent skills for video editing and open-source project maintenance — built for Claude Code, Codex, and Agent Skills clients.
</p>

<p align="center">
  English · <a href="README.zh-CN.md">简体中文</a>
</p>

---

## Install

Install all skills or pick one with the [Agent Skills CLI](https://github.com/vercel-labs/skills) (works with Claude Code, Codex, Cursor, GitHub Copilot, and compatible clients):

```sh
# Install all skills
npx skills add 0xFANGO/skills

# Or install a single skill
npx skills add 0xFANGO/skills --skill fango-cut
npx skills add 0xFANGO/skills --skill open-source-polish
```

**Claude Code Plugin Marketplace:**

```text
/plugin marketplace add 0xFANGO/skills
/plugin install fango-cut@0xFANGO-skills
/plugin install open-source-polish@0xFANGO-skills
```

**Or let your agent install it:**

```text
Read https://github.com/0xFANGO/skills/blob/main/index.json and install the skills I need.
```

> Agents browsing this repository can read [`index.json`](index.json) first for machine-readable metadata.

### Staying up to date

```sh
npx skills update
```

---

## Skills

| What you want to do | Skill | Install | Docs |
|---|---|---|---|
| Edit talking-head or screencast videos end-to-end (ASR, mouth-noise cleanup, 21 themes, custom subtitles, audio mix, MP4/SRT render) | [`fango-cut`](skills/fango-cut/SKILL.md) | `npx skills add 0xFANGO/skills --skill fango-cut` | [README](skills/fango-cut/README.md) · [Themes](skills/fango-cut/THEMES.md) |
| Audit and polish an open-source repository as a first-time visitor (README, API, CI, releases, community files, slop check) | [`open-source-polish`](skills/open-source-polish/SKILL.md) | `npx skills add 0xFANGO/skills --skill open-source-polish` | [README](skills/open-source-polish/README.md) · [Checklist](skills/open-source-polish/references/checklist.md) |

---

## Showcase: `fango-cut`

`fango-cut` ships 21 built-in themes (3 core video chassis + 18 motion graphics and diagram themes) rendered deterministically via [HyperFrames](https://github.com/heygen-com/hyperframes) and FFmpeg. Preview samples below are generated directly from [`skills/fango-cut/themes/`](skills/fango-cut/themes/):

| Living Screencast | Swiss Motion | Paper Popup |
|---|---|---|
| <img src="skills/fango-cut/docs/previews/living-screencast.gif" alt="living-screencast preview" width="260" /> | <img src="skills/fango-cut/docs/previews/swiss-motion.gif" alt="swiss-motion preview" width="260" /> | <img src="skills/fango-cut/docs/previews/paper-popup.gif" alt="paper-popup preview" width="260" /> |

| Risograph | Iso Infographic | Sketchnote |
|---|---|---|
| <img src="skills/fango-cut/docs/previews/risograph.gif" alt="risograph preview" width="260" /> | <img src="skills/fango-cut/docs/previews/iso-infographic.gif" alt="iso-infographic preview" width="260" /> | <img src="skills/fango-cut/docs/previews/sketchnote.gif" alt="sketchnote preview" width="260" /> |

Browse all 21 themes and previews in [`skills/fango-cut/THEMES.md`](skills/fango-cut/THEMES.md).

### Minimal `fango-cut` workflow

After installing `fango-cut`, install its local Node runtime once (`hyperframes`, `gsap`, `playwright-chromium`):

```sh
npm --prefix .agents/skills/fango-cut install
npx --prefix .agents/skills/fango-cut playwright-chromium install chromium
```

Then scaffold, validate, inspect, and render from your project directory:

```sh
SKILL=.agents/skills/fango-cut

node "$SKILL/scripts/init-talking-head.mjs" talk.mp4 --title "Ship one thing cleanly"
node "$SKILL/scripts/compose.mjs" "output/Ship one thing cleanly/_work/episode.json" --check
node "$SKILL/scripts/compose.mjs" "output/Ship one thing cleanly/_work/episode.json" --sheet "output/Ship one thing cleanly/_work/sheet.jpg"
node "$SKILL/scripts/compose.mjs" "output/Ship one thing cleanly/_work/episode.json" --render
```

### Unified Output Directory

Every episode uses one directory—publishable `.mp4` and `.srt` at the root, intermediate editing files inside `_work/`. Drop a `.fango-cut.json` in your content repo to send finished videos directly to your publishing folder and configure your own handle/mascot:

```json
{
  "outputDir": "~/Movies/ReadyToPublish",
  "handle": "@yourhandle",
  "cta": "See you next episode",
  "sticker": "./brand/mascot.png",
  "avatar": "./brand/avatar.jpg"
}
```

Set `"sticker": false` and `"avatar": false` to omit the built-in demo mascot.

---

## Scope & Limits

- `fango-cut` requires local FFmpeg and Node.js 22+. Apple Vision auto-reframing and portrait cutout run on macOS; other platforms run all HTML/Canvas themes, subtitles, audio mixing, and rendering without Vision cutout.
- `fango-cut` does not bundle copyrighted fonts, music, or SFX. Bring your own commercial-safe audio catalog (`CC0-1.0`, `Apache-2.0`, `MIT`, or verified royalty-free) via `FANGO_CUT_AUDIO_LIBRARY`.
- `open-source-polish` is documentation and workflow guidance only; it does not run automated code changes without your confirmation.

---

## Standing on the Shoulders of Giants

These skills build on work from the open-source community:

- **[HyperFrames](https://github.com/heygen-com/hyperframes)** (Apache-2.0) — deterministic HTML-to-video rendering engine and Studio timeline preview powering `fango-cut`.
- **[whisper.cpp](https://github.com/ggml-org/whisper.cpp)** (MIT) — fast local word-level speech transcription.
- **[FFmpeg](https://ffmpeg.org/)** — audio/video encoding, filters, and EBU R128 loudness normalization.
- **[Playwright](https://playwright.dev/)** (Apache-2.0) & **[GSAP](https://gsap.com/)** — automated DOM layout/contrast QA and motion helpers.
- **[OpenCV](https://opencv.org/)**, **[SciPy](https://scipy.org/)**, **[NumPy](https://numpy.org/)**, and **[Pillow](https://python-pillow.org/)** — screencast semantic focus and mouth-noise DSP cleanup.
- **Apple Vision & CoreImage** — macOS face framing and portrait segmentation.
- **Open-Source CJK & Mono Fonts (SIL OFL 1.1)** — [Noto CJK](https://github.com/notofonts/noto-cjk), [Resource Han Rounded](https://github.com/CyanoHao/Resource-Han-Rounded), [LXGW Marker Gothic](https://github.com/lxgw/LxgwMarkerGothic), and [Maple Mono](https://github.com/subframe7536/maple-font).
- **[Lemo-Opuscar](https://github.com/lemomo-ai/lemo-opuscar)** — editorial pacing and physical-media visual inspiration for video direction (all rules and code in this repository are authored independently).
- **`open-source-polish` references** — practices credited by topic with links in [`skills/open-source-polish/references/sources.md`](skills/open-source-polish/references/sources.md).

---

## Commercial Collaboration

All code and skill documentation in this repository are open-source under MIT. For commercial collaboration—including custom brand video themes, team/enterprise agent skill workflows, tailored content production pipelines, or commercial licensing of the Fango mascot artwork—reach out directly:

- Email: [silencerichard@163.com](mailto:silencerichard@163.com)
- GitHub: [@0xFANGO](https://github.com/0xFANGO)

---

## Related

- [`0xFANGO/codex-zen`](https://github.com/0xFANGO/codex-zen) — bounded two-agent engineering and editing workflow for Codex and ChatGPT.
- [`0xFANGO/fetchy`](https://github.com/0xFANGO/fetchy) — save social videos to a local folder (browser extension, CLI, Node API).
- [`0xFANGO/agent-inbox`](https://github.com/0xFANGO/agent-inbox) — notifications and session jumping for Claude Code and Codex.

## License

Code and documentation are licensed under the [MIT License](LICENSE). The creator mascot artwork (`assets/fango-mascot.png` and default demo assets in `skills/fango-cut/themes/framed-ip/assets/`) is © 0xFANGO for repository showcase and demo use; see the Artwork Notice in [LICENSE](LICENSE).

---

Maintained by [0xFANGO](https://github.com/0xFANGO)

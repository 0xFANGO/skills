<p align="center">
  <img src="assets/fango-mascot.png" alt="0xFANGO mascot" width="132" />
</p>

<h1 align="center">0xFANGO/skills</h1>

<p align="center">
  Fango's skills collection.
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
npx skills add 0xFANGO/skills --skill fango-taste
npx skills add 0xFANGO/skills --skill open-source-polish
```

**Claude Code Plugin Marketplace:**

```text
/plugin marketplace add 0xFANGO/skills
/plugin install fango-cut@0xFANGO-skills
/plugin install fango-taste@0xFANGO-skills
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
| Edit 9:16 talking-head or 16:9 screencast videos end-to-end (ASR, mouth-noise cleanup, `framed-ip` chassis, UI spotlighting, smart subtitles, audio mix, MP4/SRT render) | [`fango-cut`](skills/fango-cut/SKILL.md) | `npx skills add 0xFANGO/skills --skill fango-cut` | [Guide & Showcase](docs/fango-cut.md) · [中文](docs/fango-cut.zh-CN.md) |
| Build high-taste web pages with 10 measured website presets, reusable CSS tokens, signature micro-interactions, and an online visual Taste Atlas | [`fango-taste`](skills/fango-taste/SKILL.md) | `npx skills add 0xFANGO/skills --skill fango-taste` | [Taste Atlas](https://0xfango.github.io/skills/) · [Guide](docs/fango-taste.md) · [中文](docs/fango-taste.zh-CN.md) |
| Audit and polish an open-source repository as a first-time visitor (README, API, CI, releases, community files, slop check) | [`open-source-polish`](skills/open-source-polish/SKILL.md) | `npx skills add 0xFANGO/skills --skill open-source-polish` | [README](skills/open-source-polish/README.md) · [Checklist](skills/open-source-polish/references/checklist.md) |

### About `fango-cut`

[Open the local editor to adjust audio and caption timing and export the cut](docs/fango-cut.md#edit-in-the-browser)

`fango-cut` turns raw **9:16 talking-head footage** or **16:9 software screencasts** into publish-ready `.mp4` + `.srt` files via declarative JSON, HyperFrames, Whisper, and FFmpeg—combining our `framed-ip` portrait chassis (timed scene templates, Apple Vision reframing & bokeh), 16:9 semantic UI spotlighting with locked webcam PiP, mouth-noise DSP cleanup, custom-font subtitles, and EBU R128 loudness normalization.

- Full capability breakdown, **portrait & landscape before/after comparisons**, and setup guide: **[`docs/fango-cut.md`](docs/fango-cut.md)** ([简体中文](docs/fango-cut.zh-CN.md))

> Showcase media (`assets/`) and long-form guides (`docs/`) live outside `skills/` so installing `fango-cut` only downloads lightweight runtime files without the preview media.

---

### About `fango-taste`

[Browse the online Fango Taste Atlas](https://0xfango.github.io/skills/) · [Try the live Demo](https://0xfango.github.io/skills/example/podcast.html) · [v2 Component & Motion Showcase](https://0xfango.github.io/skills/showcase.html)

`fango-taste` distills 10 live Chromium-measured and REA-dissected websites—HUMAN.md, Trevor Noah, LAX SPACE, ITom, Felix Rieseberg, Lando Norris, Charles Leclerc, Rauno Freiberg, Linear, and Daylight Computer—into reusable CSS presets (`templates/presets/<slug>.css`, `templates/tokens.css`), accessible primitives (`templates/components.css`), original motion/layer recreation recipes, an online visual gallery with 1:1 pan/zoom canvases, and an **Absorb** CLI (`$fango-taste absorb <url>`) powered by `--rea`.

- Built with upstream tools: [morluto/rea](https://github.com/morluto/rea) (`rea-agents` / `reverse-engineer-anything`, MIT) for deep runtime reverse engineering, and [ibelick/skills](https://github.com/ibelick/skills) (`extract-taste`, MIT) for the 1:1 pan/zoom canvas format.
- Full guide, REA craft matrix, and install commands: **[`docs/fango-taste.md`](docs/fango-taste.md)** ([简体中文](docs/fango-taste.zh-CN.md))
---

## Commercial Collaboration

Code and skill documentation in this repository are licensed for non-commercial use under [CC BY-NC 4.0](LICENSE). Personal study, research, and other non-commercial uses are permitted directly. Any commercial use (including selling, use within paid products or services, client deliverables, or internal for-profit company use) or commercial licensing requires prior written confirmation from 0xFANGO. For commercial licensing, custom brand video themes, team agent skill workflows, or tailored content production pipelines, reach out directly:

- Email: [silencerichard@163.com](mailto:silencerichard@163.com)
- GitHub: [@0xFANGO](https://github.com/0xFANGO)

---

## License

Code and documentation are licensed under [CC BY-NC 4.0](LICENSE) for non-commercial use. The mascot IP artwork is © 0xFANGO. See [LICENSE](LICENSE).

---

Maintained by [0xFANGO](https://github.com/0xFANGO)

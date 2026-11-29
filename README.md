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
| Edit 9:16 talking-head or 16:9 screencast videos end-to-end (ASR, mouth-noise cleanup, 21 themes, smart subtitles, audio mix, MP4/SRT render) | [`fango-cut`](skills/fango-cut/SKILL.md) | `npx skills add 0xFANGO/skills --skill fango-cut` | [Guide & Showcase](docs/fango-cut.md) · [中文](docs/fango-cut.zh-CN.md) · [21 Themes](docs/fango-cut-themes.md) |
| Audit and polish an open-source repository as a first-time visitor (README, API, CI, releases, community files, slop check) | [`open-source-polish`](skills/open-source-polish/SKILL.md) | `npx skills add 0xFANGO/skills --skill open-source-polish` | [README](skills/open-source-polish/README.md) · [Checklist](skills/open-source-polish/references/checklist.md) |

### About `fango-cut`

`fango-cut` turns raw **9:16 talking-head footage** or **16:9 software screencasts** into publish-ready `.mp4` + `.srt` files via declarative JSON, HyperFrames, Whisper, and FFmpeg—covering portrait framing & background bokeh, breath/mouth-noise cleanup, 16:9 UI spotlighting & locked webcam PiP, custom-font subtitles, 21 built-in motion themes, and EBU R128 loudness normalization.

- Full capability breakdown, **portrait & landscape before/after comparisons**, and setup guide: **[`docs/fango-cut.md`](docs/fango-cut.md)** ([简体中文](docs/fango-cut.zh-CN.md))
- Visual preview gallery for all 21 built-in themes: **[`docs/fango-cut-themes.md`](docs/fango-cut-themes.md)**

> Showcase media (`assets/`) and long-form guides (`docs/`) live outside `skills/` so installing a skill only downloads lightweight runtime files (~1.8 MB for `fango-cut`, zero preview GIF bloat).

---

## Commercial Collaboration

All code and skill documentation in this repository are open-source under MIT. For commercial collaboration—including custom brand video themes, team agent skill workflows, tailored content production pipelines, or commercial licensing of the Fango mascot artwork—reach out directly:

- Email: [silencerichard@163.com](mailto:silencerichard@163.com)
- GitHub: [@0xFANGO](https://github.com/0xFANGO)

---

## License

Code and documentation are licensed under the [MIT License](LICENSE). The creator mascot artwork and showcase media (`assets/fango-mascot.png`, `assets/fango-cut/before-after-portrait.gif`, `assets/fango-cut/before-after-landscape.gif`, and default demo assets in `skills/fango-cut/themes/framed-ip/assets/`) are © 0xFANGO for repository showcase and demo use; see the Artwork Notice in [LICENSE](LICENSE).

---

Maintained by [0xFANGO](https://github.com/0xFANGO)

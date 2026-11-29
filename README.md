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
| Edit talking-head or screencast videos end-to-end (ASR, mouth-noise cleanup, 21 themes, custom subtitles, audio mix, MP4/SRT render) | [`fango-cut`](skills/fango-cut/SKILL.md) | `npx skills add 0xFANGO/skills --skill fango-cut` | [README](skills/fango-cut/README.md) · [中文](skills/fango-cut/README.zh-CN.md) · [Themes](skills/fango-cut/THEMES.md) |
| Audit and polish an open-source repository as a first-time visitor (README, API, CI, releases, community files, slop check) | [`open-source-polish`](skills/open-source-polish/SKILL.md) | `npx skills add 0xFANGO/skills --skill open-source-polish` | [README](skills/open-source-polish/README.md) · [Checklist](skills/open-source-polish/references/checklist.md) |

Each skill is self-contained inside its own directory under `skills/` with dedicated documentation, setup instructions, and attribution.

---

## Commercial Collaboration

All code and skill documentation in this repository are open-source under MIT. For commercial collaboration—including custom brand video themes, team agent skill workflows, tailored content production pipelines, or commercial licensing of the Fango mascot artwork—reach out directly:

- Email: [silencerichard@163.com](mailto:silencerichard@163.com)
- GitHub: [@0xFANGO](https://github.com/0xFANGO)

---

## License

Code and documentation are licensed under the [MIT License](LICENSE). The creator mascot artwork and showcase media (`assets/fango-mascot.png`, `assets/fango-cut-before-after.gif`, `assets/fango-cut-landscape-before-after.gif`, and default demo assets in `skills/fango-cut/themes/framed-ip/assets/`) are © 0xFANGO for repository showcase and demo use; see the Artwork Notice in [LICENSE](LICENSE).

---

Maintained by [0xFANGO](https://github.com/0xFANGO)

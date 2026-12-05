# AGENTS.md

Public agent skills collection maintained by 0xFANGO. Merging to `main` publishes directly to `npx skills add 0xFANGO/skills` and the Claude Code Plugin Marketplace.

## Repository Layout

- `skills/<name>/`: Self-contained skill runtime (`SKILL.md`, `agents/openai.yaml`, `references/`, `scripts/`, `templates/`, `themes/`). Keep each skill lightweight and symlink-free.
  - `skills/fango-cut/`: 9:16 talking-head and 16:9 screencast editing pipeline (HyperFrames, Whisper, FFmpeg, local browser timeline editor).
  - `skills/open-source-polish/`: First-time visitor audit and packaging guide for open-source repositories.
- `assets/` and `docs/`: Showcase media and long-form guides kept outside `skills/` so skill installs stay small.
- `index.json` and `.claude-plugin/marketplace.json`: Machine-readable skill catalogs that must stay in sync with `skills/`.
- `scripts/validate-repo.mjs`: Structural, manifest, and public-hygiene validator.

## Validation & Tests

Run both checks before opening a pull request (matching `.github/workflows/ci.yml`):

```sh
node scripts/validate-repo.mjs
npm --prefix skills/fango-cut test
```

If `skills/fango-cut` dependencies are not installed locally, run `npm --prefix skills/fango-cut ci` (and `npx --prefix skills/fango-cut playwright-chromium install chromium` when browser QA tests are needed).

## Authoring Rules

- Keep `skills/<name>/SKILL.md` under 500 lines with valid YAML frontmatter (`name` matching the directory and `description`); move deep details into `skills/<name>/references/`.
- Never place symlinks, preview GIFs/videos, API keys, personal local paths, copyrighted fonts, or private repository references inside `skills/` or any tracked file.
- When adding, renaming, or removing a skill, update `skills/<name>/SKILL.md`, `index.json`, `.claude-plugin/marketplace.json`, `README.md`, and `README.zh-CN.md` together.

## Release & Licensing

- All changes go through pull requests against `main` with green CI; do not push directly to `main`.
- Code and documentation are licensed under CC BY-NC 4.0 (`LICENSE`). Do not introduce dependencies or assets with incompatible licenses.

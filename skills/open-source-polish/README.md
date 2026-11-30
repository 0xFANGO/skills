# open-source-polish

> Audit and polish an open-source repository as a first-time visitor across README, API, releases, CI, and community files.

It has the agent walk through a project as a first-time visitor, list what gets in the way, and fix it in order of impact: doesn't run, can't be understood, looks unmaintained, inconsistent details.

## Install

Using the [Agent Skills CLI](https://github.com/vercel-labs/skills) (Claude Code, Codex, Cursor, Copilot, and compatible clients):

```sh
npx skills add 0xFANGO/skills --skill open-source-polish
```

Or paste this to your agent:

```text
Read https://github.com/0xFANGO/skills/blob/main/index.json and install open-source-polish for me.
```

## Staying up to date

```sh
npx skills update
```

## Usage

Ask for it by name, or describe the task:

```text
Use open-source-polish to get this repository ready for open source.
```

The agent reads `SKILL.md` and loads only the reference file needed for the task at hand.

## Contents

| File | Covers |
|---|---|
| `SKILL.md` | Principles, first-visitor walkthrough, rules, delivery |
| `references/positioning.md` | One-line description, naming and trademarks, repository page, README first screen, badges, launch |
| `references/docs.md` | README structure, examples, API reference format, generated and tested docs, FAQ, translations, screenshots, wording, project status, docs for agents |
| `references/code-and-api.md` | Public API and CLI design, error messages, package contents, telemetry, tests, conventions, deprecation, configuration files, secure defaults, accessibility and i18n, benchmarks, agent skills, models and datasets |
| `references/release.md` | Versioning, support policy, release cadence, older majors and backports, pre-publish checks, signing, release notes, migrations and codemods, archiving |
| `references/maintaining.md` | Community files, third-party notices, contribution terms, issue and PR intake, reviews, declining requests, security reports, moderation, maintainer boundaries, governance, succession, sponsorship |
| `references/github.md` | Repository settings, rulesets, security settings, publishing from CI, supply chain, `.github/` templates, workflow hygiene, Discussions |
| `references/distribution.md` | Install paths, several projects, write-ups, listings, docs site analytics |
| `references/checklist.md` | Pre-launch and pre-release audit, including the slop check |
| `references/sources.md` | People, projects, and specifications the practices come from, with links |
| `agents/openai.yaml` | Display metadata for Codex |

## Sources

Practices drawn from specific people and projects are credited in [`references/sources.md`](references/sources.md). Credit is not endorsement.

## License

Licensed under [CC BY-NC 4.0](../../LICENSE) for non-commercial use (commercial use requires prior written confirmation from 0xFANGO). See [`../../LICENSE`](../../LICENSE).

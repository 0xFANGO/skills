---
name: open-source-polish
description: Polish and package an open-source project so it looks and works like a maintained product. Covers positioning and naming, the repository page, README and API docs, package contents, versioning and releases, community files, and pre-launch checks. Use when preparing a project for open source, before a release, or when tightening up an existing project.
---

# Open-source polish

People decide whether to use a project within a minute of opening the repository. After that, every install, option lookup, bug report, and upgrade either confirms that first impression or undoes it. This skill is about making each of those steps work.

## Principles

1. One sentence describes the project, and the same sentence appears in the GitHub About field, the package description, and the first line of the README. If you can't write that sentence, the scope is too broad.
2. Show the result before explaining usage. The first screen of the README has a screenshot, a command with its output, or a line of code with its return value.
3. State the limits. Say what the project doesn't do, when the reader doesn't need it, and how it differs from alternatives. If another tool is a better fit for some users, say so.
4. Keep the core small. When a feature request doesn't belong in the core, it can become a separate package or plugin listed under Related. Decline quickly, give the reason and a workaround, and document declined requests so they don't come back.
5. Be consistent. Use the same README structure, API doc format, release note format, and community files across projects. Maintainer time is the scarcest resource, so move repetitive work into templates, CI, and release tooling.
6. Evidence over decoration. Every claim in the repository is something a reader can check: a command to run, a file to open, a link to a primary source. A number without a way to reproduce it, a score without the rubric and the raw data, a quote without a source, a badge without a live service, and a section that would read the same in any other project all come out. Looking maintained is not the goal. Being maintained, and showing it, is.

For anything the reference files don't cover, decide from these.

## Start as a first-time visitor

Before changing anything, go through the real project the way a new user would, and note where you get stuck:

1. Repository page: About text, homepage link, topics.
2. README, first screen only: is it clear what this is and what it produces?
3. Install: do the commands work as written? Are prerequisites listed?
4. Smallest example: does the output match what the README says?
5. One option: can you find its type, default, and behavior on invalid input?
6. Getting help: where do questions and bug reports go, and what is asked for?
7. Latest release: version number, release notes, and the files actually published.

What you find is the work list. Fix it in this order: doesn't run, can't be understood, looks unmaintained, inconsistent details.

## References

Files in this skill, by task:

| Task | Read |
|---|---|
| Positioning, naming, trademarks, repository page, README first screen, badges, launch | positioning.md |
| README body, examples, API docs, generated and tested docs, FAQ, translations, screenshots, project status, docs for agents | docs.md |
| Public API and CLI design, error messages, package contents, telemetry, tests, commit conventions, configuration files, secure defaults, accessibility and i18n, benchmarks, agent skills, models and datasets | code-and-api.md |
| Version numbers, support policy, release cadence, backports to older majors, release process, signing, release notes, breaking changes, codemods, deprecation, archiving | release.md |
| Community files, third-party notices, contribution terms (DCO, CLA), issue and PR intake, labels, reviews, declining requests, security reports and advisories, moderation, maintainer boundaries, governance, succession, sponsorship | maintaining.md |
| Repository settings, rulesets, security settings, publishing from CI, supply chain, `.github/` templates, workflow hygiene | github.md |
| Install paths, several projects, write-ups, listings, docs site analytics | distribution.md |
| Pre-launch and pre-release audit | checklist.md |

To prepare an existing project for open source, do the walkthrough, go through checklist.md, then read the files that match the gaps.

## Rules

- The target repository wins. Its language, tooling, formatting, templates, and conventions take precedence over anything here. Tool names in these files are examples.
- Stay in scope. If the user asks for a README fix, fix the README and list other problems separately.
- Don't invent facts. Install commands, supported versions, download counts, stars, testimonials, license conclusions, and support commitments must match the real repository and registry. If the package isn't published, document how to run it from source.
- This skill writes nothing it cannot back. If the project has nothing to show yet, the README says what works today and what does not, instead of filling the space.
- Write plainly. Use short sentences, specific verbs, and examples instead of adjectives. Leave out marketing words ("powerful", "elegant", "seamless", "blazing fast"), decorative emoji, badge walls, and sections that exist only to look complete. Write in the project's primary language.
- Public actions need authorization. Pushing, publishing, tagging releases, commenting, closing issues, and changing repository settings follow the user's existing permissions. Writing a draft doesn't authorize sending it.

## Delivery

Lead with the changed files or the work list. Then say what changed, what you verified and how, and what is still open. Don't tick checks you didn't run, and don't describe unbuilt features as existing.

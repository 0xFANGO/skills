# Positioning and first impression

Most visitors judge a project from the repository page and the top of the README. This file covers what those should say.

## The one-line description

- Start with a verb and name the thing it acts on: "Convert SVG icons to React components", not "A modern, high-performance icon solution".
- Leave out "simple", "powerful", "elegant", and "fast". Let the example show it.
- Use the same sentence in three places: the GitHub About field, the package description (`description` in `package.json`, or the equivalent in `pyproject.toml`, `Cargo.toml`, and so on), and the line under the README title. When you change one, change all three.
- If the sentence won't come, the project is probably doing too much. Narrow it to one use case that stands on its own, or split it.
- The one-line description is the only tagline. No aphorisms in quotation marks, and no "not X, it's Y" or "不是 X，是 Y" openers.

## Naming

Renaming later is expensive, so settle the name before launch.

- Check the package registry, GitHub, and trademarks for conflicts.
- Avoid generic words like `utils` or `helper` that search engines bury.
- Pick something easy to spell, say, and remember. Keep CLI names short and make sure they don't shadow common system commands.
- A name that hints at what the project does, or how it works, helps. It is easier to remember and works as the title of a write-up. It isn't required.
- Name related packages consistently, such as `foo`, `foo-cli`, and `eslint-plugin-foo`.
- The code license doesn't cover the name or logo; Apache-2.0 says so explicitly in section 6. If the name matters to the author, a short `TRADEMARKS.md` can say how others may use it: modified builds and forks use a different name, and "for foo" or "compatible with foo" is fine. Registering a trademark is a legal step the author decides on.

## Repository page

- About: the one-line description, a homepage link (docs site or registry page), and 3 to 8 topics using words people actually search for.
- Social preview image (Settings → Social preview): shown when the link is shared. Use a sharp image or leave the default.
- License: the `LICENSE` file should be detected by GitHub so the license appears in the sidebar.
- Turn off Wiki, Projects, and Discussions if you don't use them. Empty tabs make a project look abandoned.
- Keep a clear default branch, delete stale branches, and record each release under Releases.

## The top of the README

The part visible without scrolling should tell the reader what the project is, what using it looks like, and whether it fits their case.

- Title and the one-line description.
- A logo is optional. If you use one, make it readable in both light and dark mode, for example with `<picture>` and `prefers-color-scheme`.
- Show the output, matched to the project type:
  - UI: a screenshot or a short, small GIF.
  - Library: a few lines of code with the result in a comment.
  - CLI: a command and its output, or a short terminal recording.
- Badges: a single row under the description. See the next section.
- Highlights are optional. If you include them, write 3 to 5 concrete capabilities or comparisons ("No dependencies", "Supports request cancellation"), not adjectives.
- A count in a highlight ("40 presets") links to the list a reader can count. A performance claim links to a `benchmarks/` directory with the inputs and the command that reproduces it.
- If a tool generated most of the repository, say so on the first screen, and say what the author verified by hand.
- Leave out the author's biography, follower counts, and media mentions. The project earns trust on its own. A third-party mention, if any, is one line with a link to the primary source, not a callout box.

## Badges

A badge reports a fact about the project's current state. A badge that shows "failing" or "unknown" makes a project look abandoned, so each one has to be backed by something real.

- Default set: version, CI status, and license, each only when it exists. No published package means no version badge; no CI means no build badge.
- Add others when there's a fact behind them and readers care: coverage from a real report, a docs site, a chat or forum link. Five at most. Leave out download counts used as decoration, "made with love", and badges for tools the reader doesn't interact with.
- Remove self-issued badges that report what the author asserts rather than what a service measures, such as "Standard", "Compatible", "Made with X", or "Listed", and star-history charts.
- Use Shields.io for all of them, with the same `style` and a fixed order: version, CI, then the rest, license last. Keep the same set and order across your projects.
- Optional logos come from Simple Icons through the Shields `logo` parameter (for example `?logo=npm`). Use them on every badge in the row or on none.
- Every badge links to its source: version to the registry page, CI to the workflow, license to `LICENSE`. Give each one alt text that names it.
- Only use badges whose data comes from a live service. Don't hard-code a version into a static badge, and remove badges from services that have shut down or no longer cover the project. Before publishing, check that every badge renders and shows the right value.

```md
[![npm version](https://img.shields.io/npm/v/foo)](https://www.npmjs.com/package/foo)
[![CI](https://img.shields.io/github/actions/workflow/status/owner/foo/ci.yml?branch=main)](https://github.com/owner/foo/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/owner/foo)](LICENSE)
```

Replace `foo`, `owner`, the workflow file, and the branch with the project's real values. Other registries have equivalent Shields endpoints (`pypi/v/…`, `crates/v/…`).

## Why, and why not

- Why it exists: name the problem with the current approach. A direct comparison works well: "Compared to plain `fetch`, it adds retries, timeouts, and JSON handling."
- Alternatives: when obvious competitors exist, compare them in a table using facts a reader can verify. Don't disparage them. If another project suits some readers better, say so.
- When the reader doesn't need it: if the runtime or platform already covers the simple case, say that. For basic terminal colors, for example, recent Node.js versions ship `util.styleText`.
- Non-goals: list what the project won't support ("Monorepos are not supported"). A short "Non-goals" or "Why not" section prevents a lot of poorly fitting issues.

## Growing into a family

- Put the core logic in a library. Make the CLI, editor plugins, and web UI thin wrappers that are released separately.
- Link them to each other in a Related section at the end of each README.
- Ship integrations where users already work, such as editors, design tools, launchers, and browsers, but only when someone needs them.
- Many large projects keep a "third-party extensions" or ecosystem list in their README. When you build an integration for one, add it there.

## Launch

- Announce only after the README works end to end, at least one version is published, and the issue tracker is ready. First visitors who find something half-finished rarely come back.
- Choose channels by audience: Show HN, relevant subreddits, V2EX, Juejin, X, relevant awesome lists, upstream ecosystem lists.
- Write a separate post for each channel. Open with whose problem it solves, include a demo, then link the repository.
- Don't buy stars, mass-message people, or advertise in other projects' issues.
- Posting is a public action. Draft the posts and let the author decide whether and where to publish them.

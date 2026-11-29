# API and package

To a user, the public API, the CLI flags, and the published package are the product's interface.

## Designing the public API

- Write the calling code first, as it would appear in the README. If the example is awkward, the API is wrong.
- Choose defaults so that most people can call it without options.
- Every export, option, and flag is a long-term commitment. Adding one is easy; removing one is a breaking change. Add options for needs that actually exist, and not for things users can already do by combining what's there.
- Name things accurately. Use one word for one concept across the project. An option that sets container width shouldn't be called `scale`. Before renaming an existing option, check who calls it and plan for compatibility.
- Offer one recommended way to do each thing. Two entry points for the same job confuse both the docs and the users.
- When wrapping another library, keep its capabilities and types. Derive types from upstream instead of copying them, and don't export internals for convenience.

## Errors and feedback

- An error message says what was wrong, what was received, and what to do:

  ```text
  Expected `concurrency` to be a number from 1 and up, got `0` (number)
  ```

- Don't swallow errors. Write, parse, export, and network failures must reach the caller. Falling back silently is only acceptable for cosmetic problems, such as an invalid display color.
- CLI basics: errors go to stderr with a non-zero exit code, `--help` includes examples, `--version` works, and color and animation are disabled when `NO_COLOR` is set or output isn't a TTY.
- Long-running work should be cancelable (`AbortSignal` in JavaScript, or the platform's equivalent) and report progress, or at least when it starts and finishes.

## What goes in the package

- Use an allowlist: `files` in npm, or the equivalent in other ecosystems. Ship what's needed at runtime, not tests, screenshots, or drafts. Check the result with `npm pack --dry-run` or the equivalent before publishing.
- Declare entry points: `exports`, type entry, `bin`.
- Declare runtime requirements such as `engines` or `python_requires`, and test the minimum you declare. CI should cover at least the oldest and newest supported versions. Passing on the newest version only says nothing about older ones.
- Keep dependencies few. If the runtime already does the job, don't add a dependency; each one adds install size and attack surface. Separate runtime and dev dependencies.
- Fill in metadata: description (the same sentence as the About field), `repository`, `homepage`, `bugs`, `keywords`, `license`, and `funding` if you accept sponsorship.
- Types are part of the API. Publish declarations for TypeScript projects, and consider a hand-written `.d.ts` for JavaScript ones. Test them with tsd, `expectTypeOf`, or similar, including checks that incorrect usage fails to compile.

## Telemetry

Only for projects that send usage or crash data anywhere.

- Off by default. The user turns it on with a setting, or answers a prompt that defaults to no.
- Document, in one place linked from the README, each field collected, when it's sent, where it goes, and how long it's kept.
- Don't collect file paths, arguments, environment variables, hostnames, or anything that identifies a person or their code.
- Provide a command or setting to turn it off again, and also honor the `DO_NOT_TRACK=1` environment variable that some tools recognize.
- A telemetry failure never delays the program or changes its output or exit code.
- Adding telemetry or collecting a new field goes in the release notes.

## Tests

- Name tests after behavior: "never runs more tasks than the concurrency limit", "returns an empty array for empty input".
- Cover edges: empty input, a single item, invalid values, cancellation, large input, and Windows paths and line endings if you claim cross-platform support.
- When fixing a bug, first write a test that reproduces it and confirm it fails.
- Assert on observable results. Don't reimplement the algorithm in the test to compute the expected value.
- Follow the project's existing coverage threshold. Don't impose one.
- A test that fails only sometimes is a bug, in the test or in the code. Reproduce it by running it in a loop, and check the usual causes: timing and timeouts, state shared between tests, test order, the network, time zones, and randomness without a fixed seed.
- Don't hide flaky tests with automatic retries. If one blocks unrelated pull requests and can't be fixed right away, skip it with a link to an issue that tracks the fix, and remove the skip in the pull request that fixes it.

## Shared conventions

- Use `.editorconfig` for indentation and encoding, and `.gitattributes` (for example `* text=auto eol=lf`) for line endings. Without them, a Windows contributor's first change can rewrite every line of a file.
- Build paths with the platform's path API rather than string concatenation.
- Commit the formatter and linter configuration and run them in CI. Don't hand-format, and don't reformat code unrelated to the change.
- If the project uses a commit convention (Conventional Commits or its own list of types), check it with a script in a commit hook and in CI, and apply the same convention to pull request titles. With squash merging, the PR title becomes the commit on the default branch.

## Compatibility and deprecation

- Batch breaking changes into major releases and make them in one go, rather than breaking a little in every minor.
- Deprecate in two steps: emit a runtime warning and mark it in the docs with the replacement, then remove it in the next major.
- If other projects call your API (plugins, extensions), check how they use it before changing it.
- When many projects build on yours, run their test suites against your default branch before a release (ecosystem CI), so a change that breaks them is found before users find it.

## Configuration files

Only for projects that read configuration.

- Use one documented precedence, highest first: command-line flags, environment variables, project config file, user config file, defaults.
- Put user config where the platform expects it: `$XDG_CONFIG_HOME/<name>/` (default `~/.config/<name>/`) on Linux, and the platform's config directory on macOS and Windows. Don't add new dotfiles to the home directory.
- If the project searches for a config file, say where it searches, in which order, and where it stops (for example, at the repository root). Provide a way to print which file was loaded and the resolved values.
- Prefix environment variables with the project name (`FOO_TOKEN`), and list them all in the docs.
- Reject unknown keys with an error that names the key and the file, so a typo doesn't fail silently.

## Secure defaults

- A server listens on `127.0.0.1` by default. Listening on all interfaces is an explicit choice.
- No default passwords or shared keys. Generate secrets on first run, or refuse to start until one is set.
- Files that hold secrets are created readable only by their owner (mode `0600` on Unix).
- Config examples and docs use obvious placeholders (`YOUR_TOKEN`), never values that look real.
- Validate input where it enters: CLI arguments, config files, network requests, and file contents. Use the safe parser for untrusted data (for example `yaml.safe_load`, not `yaml.load`).
- Run subprocesses with an argument list, not a string passed to a shell.
- TLS verification stays on. An option that turns off a protection says so in its name (`--insecure`) and prints a warning when used.

## Accessibility and internationalization

Only for projects with a UI.

- Aim for WCAG 2.2 level AA: every action works with the keyboard, focus is visible, controls have accessible names, text contrast is at least 4.5:1 (3:1 for large text), and meaning doesn't depend on color alone.
- Respect `prefers-reduced-motion` and the user's text size.
- Test with an automated checker such as axe and with one screen reader. Automated checks find only part of the problems.
- Keep user-facing strings out of code, in message files. Don't build sentences by concatenating fragments; use a message format that handles plurals and word order (ICU MessageFormat or the platform's equivalent).
- Format dates, numbers, and currencies with the locale (`Intl` in JavaScript). Check the layout with long translations and right-to-left text if you support those languages.

## Scores and benchmarks

- A number is a measurement only when the inputs, the method, and the raw results are in the repository and a reader can rerun them. Keep them in `benchmarks/` with the command, the machine, and the date.
- Compare against alternatives with their recommended settings, and publish the comparison script with the results.
- A model grading a model's output is a self-report. Label it as one, with the rubric, the inputs, and the raw grader output, or leave it out.

## Agent skills and prompt-based projects

Only for projects whose product is a prompt, an agent skill, or an agent configuration.

- `SKILL.md` (or the main prompt file) is the public API. The `name` and `description` decide when an agent loads it; the description says what the skill does and when to use it.
- Keep `SKILL.md` short and move detail into reference files it links to. Follow the published length guidance for skills (for Claude Agent Skills, a `SKILL.md` body under 500 lines).
- Tests are evaluation prompts with expected outputs or checks, committed to the repository and run in CI, held to the same standard as tests for code.
- Version the skill and write release notes like any other package.

## Models and datasets

Only for projects that publish model weights or datasets.

- Publish a model card: intended use and uses that are out of scope, training data, evaluation data and results, known limitations and biases, and the license. Hugging Face model cards use a README with YAML metadata at the top.
- Publish a dataset card: where the data came from, how it was collected and cleaned, what personal data it contains and how that was handled, and the license.
- State the license of the code, the weights, and the data separately. A code license doesn't automatically cover weights or data, and many model licenses are not open-source licenses. Say which one applies, without labeling it more open than it is.
- Evaluation numbers follow the rules in "Scores and benchmarks": inputs, method, and raw results the reader can rerun.

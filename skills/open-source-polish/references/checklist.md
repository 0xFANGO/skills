# Launch and release checklist

Use this to find gaps. Not every item applies to every project; skip the ones that don't, and know why you skipped them. The other files in this skill explain each item.

## Before going public

- [ ] No keys, tokens, or passwords in the current files or the git history. Scan with gitleaks, trufflehog, or GitHub secret scanning. Rotate anything that was ever committed; removing it from history isn't enough.
- [ ] No personal data, internal hostnames or paths, or customer information, including in screenshots and test fixtures.
- [ ] Icons, fonts, images, and test data can be redistributed publicly.
- [ ] If the project was written for or during a job, the employer or contract allows open-sourcing it.
- [ ] A license is chosen and is compatible with dependency and asset licenses.
- [ ] Vendored or bundled third-party code ships with its license and copyright notices, and any Apache-2.0 `NOTICE` attributions are carried forward.
- [ ] How contributions are licensed is decided (project license, DCO, or CLA) and stated in `contributing.md`.
- [ ] Commit author emails are fine to publish. If not, switch to the GitHub noreply address.
- [ ] If the name or logo needs protecting, how others may use it is written down.

## First impression

- [ ] The one-line description is identical in the About field, the package description, and the README.
- [ ] The name doesn't conflict with an existing package, a well-known GitHub project, or a trademark.
- [ ] About has a homepage link and 3 to 8 topics.
- [ ] The social preview image is sharp, or left as the default.
- [ ] Unused Wiki, Projects, and Discussions tabs are turned off.
- [ ] The README has no author biography, follower count, or press callout, and no self-issued badges or star-history chart.

## README

- [ ] The first screen shows what the project is and what it produces.
- [ ] The install command works. If the package isn't published, the README explains how to run from source.
- [ ] The first example runs when pasted and matches its stated output.
- [ ] Every option lists its type and default.
- [ ] It says what the project doesn't do, or when you don't need it.
- [ ] All links resolve, and images render on both GitHub and the registry page.
- [ ] Badges come from Shields.io in one style, each backed by a real package, workflow, or license, each linked to its source, and all rendering correctly.
- [ ] License is stated, and Related lists sibling projects if there are any.

## Package and release

- [ ] Published files come from an allowlist, and a dry run shows the expected contents.
- [ ] Entry points, type declarations, and `bin` are declared and tested.
- [ ] The minimum runtime version is declared and covered by CI.
- [ ] Metadata is complete: description, repository, homepage, bugs URL, keywords, license.
- [ ] Two-factor authentication is on for the registry account, and provenance is enabled where available.
- [ ] Version, tag, and GitHub release match, and the release has user-facing notes.
- [ ] A clean install from the registry runs the first example.
- [ ] Telemetry, if any, is off by default and each collected field is documented.
- [ ] Supported major versions are stated, if older majors still get fixes.

## Quality

- [ ] CI runs tests and linting on pull requests and the default branch.
- [ ] Formatter and linter configuration is committed.
- [ ] `.editorconfig` and `.gitattributes` are present.
- [ ] Public types are tested, where applicable.
- [ ] CI covers every platform the project claims to support.
- [ ] Examples in `examples/`, if any, run in CI.
- [ ] Flaky tests are fixed or skipped with a linked issue, not hidden by retries.
- [ ] CI checks links, spelling, and markdown (for example lychee, cspell, markdownlint), and reports unused exports and dependencies where a tool exists (knip in JavaScript).
- [ ] Every performance claim has a `benchmarks/` directory with inputs, the command, and raw results.
- [ ] Generated docs (CLI `--help` in the README) are checked against a fresh run in CI.

## Repository

- [ ] Merge settings and rulesets for the default branch and release tags are in place.
- [ ] Secret scanning with push protection is on.
- [ ] Issue forms and `config.yml` route bugs, features, and questions.
- [ ] Actions are pinned to commit SHAs, permissions are minimal, and workflows pass actionlint and zizmor.
- [ ] Publishing uses trusted publishing from an environment with a required reviewer.

## Community

- [ ] `LICENSE`, `contributing.md`, and `security.md` exist.
- [ ] A code of conduct with a real contact, if you use one.
- [ ] Issues and PRs have templates or written guidance, and usage questions have a place to go.
- [ ] GitHub private vulnerability reporting and dependency alerts are enabled.
- [ ] `security.md` says what happens after a report: reply, fix, coordinated disclosure, credit.
- [ ] Labels in use have descriptions, and unused default labels are deleted.
- [ ] `FUNDING.yml` is present if sponsorship is accepted.

## Slop check

- [ ] A skeptical reader can verify every claim on the first screen in five minutes.
- [ ] Deleting every adjective and every number from the README doesn't change its meaning. If it does, those words were carrying claims that need a link.
- [ ] No section would read the same in a different project.
- [ ] Every score or grade has its rubric, inputs, and raw results in the repository, and says who or what produced it.
- [ ] No badge reports something the author asserted about their own project.
- [ ] The first example is real input and real committed output, with the command that produced it.
- [ ] Repository count matches maintenance capacity. Sibling repositories from one template are consolidated or justified.
- [ ] If a tool generated most of the repository, the first screen says so, and says what the author verified by hand.

## After launch

- [ ] Announcements are written per channel and approved by the author.
- [ ] Early issues are read for patterns, and recurring questions go into the docs or FAQ.
- [ ] Integrations are listed in the upstream project's ecosystem list.

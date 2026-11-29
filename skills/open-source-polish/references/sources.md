# Sources

Practices in this skill that come from specific people, projects, or specifications, with a link to where each one is described. They are restated in this skill's own words. Credit here is not endorsement: none of these people or projects are involved with this skill.

## Maintaining

- Anthony Fu, "Why Reproductions are Required": requiring a minimal reproduction for bug reports. https://antfu.me/posts/why-reproductions-are-required
- Mitchell Hashimoto and contributors, Ghostty: reports start as discussions and become issues once confirmed; disclosure of AI use. https://github.com/ghostty-org/ghostty/blob/main/CONTRIBUTING.md, https://github.com/ghostty-org/ghostty/blob/main/AI_POLICY.md
- Daniel Stenberg and contributors, curl: AI use in security reports must be disclosed and verified, and fabricated reports lead to a ban. https://github.com/curl/curl/blob/master/docs/CONTRIBUTE.md
- curl: `KNOWN_BUGS`, `TODO`, and `THANKS`. https://curl.se/docs/knownbugs.html, https://curl.se/docs/todo.html, https://curl.se/docs/thanks.html
- all-contributors: a bot-maintained table that credits non-code contributions. https://allcontributors.org/
- Contributor Covenant 2.1, including its enforcement guidelines. https://www.contributor-covenant.org/version/2/1/code_of_conduct/
- Developer Certificate of Origin. https://developercertificate.org/
- GitHub Terms of Service, section D.6, "Contributions Under Repository License". https://docs.github.com/en/site-policy/github-terms/github-terms-of-service
- GitHub Docs, interaction limits. https://docs.github.com/en/communities/moderating-comments-and-conversations/limiting-interactions-in-your-repository
- GitHub Docs, successors for personal account repositories. https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-personal-account-on-github/managing-access-to-your-personal-repositories/maintaining-ownership-continuity-of-your-personal-accounts-repositories
- Open Collective. https://opencollective.com/
- GitHub Sponsors. https://docs.github.com/en/sponsors

## Security

- GitHub Docs, repository security advisories. https://docs.github.com/en/code-security/security-advisories/working-with-repository-security-advisories/about-repository-security-advisories
- Google Project Zero, vulnerability disclosure policy. https://googleprojectzero.blogspot.com/p/vulnerability-disclosure-policy.html
- curl, vulnerability disclosure policy. https://curl.se/dev/vuln-disclosure.html

## Documentation

- Daniele Procida, Diátaxis: tutorials, how-to guides, reference, explanation. https://diataxis.fr/
- Simon Willison, generating `--help` in a README with cog. https://til.simonwillison.net/python/cog-to-update-help-in-readme
- Simon Willison, "Documentation unit tests". https://simonwillison.net/2018/Jul/28/documentation-unit-tests/
- Ned Batchelder, cog. https://github.com/nedbat/cog
- AGENTS.md. https://agents.md/
- llms.txt. https://llmstxt.org/

## Code and API

- Vue: commit message convention checked by a script. https://github.com/vuejs/core/blob/main/.github/commit-convention.md
- Vite: running downstream projects' tests against the main branch. https://github.com/vitejs/vite-ecosystem-ci
- Bun: benchmarks kept in the repository. https://github.com/oven-sh/bun/tree/main/bench
- XDG Base Directory Specification. https://specifications.freedesktop.org/basedir-spec/latest/
- WCAG 2.2. https://www.w3.org/TR/WCAG22/
- Anthropic, skill authoring best practices. https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices
- Hugging Face, model cards and dataset cards. https://huggingface.co/docs/hub/model-cards, https://huggingface.co/docs/hub/datasets-cards
- Mitchell et al., "Model Cards for Model Reporting". https://arxiv.org/abs/1810.03993
- Gebru et al., "Datasheets for Datasets". https://arxiv.org/abs/1803.09010

## Release

- Changesets. https://github.com/changesets/changesets
- towncrier. https://github.com/twisted/towncrier
- Next.js codemods. https://nextjs.org/docs/app/guides/upgrading/codemods
- React codemods. https://github.com/reactjs/react-codemod
- Vue 3 migration build. https://v3-migration.vuejs.org/migration-build.html
- Cargo `rust-version`. https://doc.rust-lang.org/cargo/reference/rust-version.html
- Node.js release schedule. https://nodejs.org/en/about/previous-releases
- curl release cycle. https://curl.se/dev/release-procedure.html
- npm trusted publishing and provenance. https://docs.npmjs.com/trusted-publishers
- PyPI Trusted Publishing. https://docs.pypi.org/trusted-publishers/
- Reproducible Builds, `SOURCE_DATE_EPOCH`. https://reproducible-builds.org/docs/source-date-epoch/

## Repository configuration and CI

- Josh Goldberg, create-typescript-app: knip, cspell, markdownlint, and lychee in CI. https://github.com/JoshuaKGoldberg/create-typescript-app
- knip. https://knip.dev/
- cspell. https://cspell.org/
- markdownlint. https://github.com/DavidAnson/markdownlint
- lychee. https://github.com/lycheeverse/lychee
- actionlint. https://github.com/rhysd/actionlint
- zizmor. https://github.com/zizmorcore/zizmor
- GitHub Docs, security hardening for GitHub Actions. https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions
- GitHub Docs, rulesets. https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/managing-rulesets-for-a-repository
- GitHub Docs, issue forms. https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-issue-forms
- GitHub Docs, automatically generated release notes. https://docs.github.com/en/repositories/releasing-projects-on-github/automatically-generated-release-notes
- GitHub Docs, Dependabot options, including `cooldown`. https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference
- Renovate `minimumReleaseAge`. https://docs.renovatebot.com/configuration-options/#minimumreleaseage
- pnpm `minimumReleaseAge`. https://pnpm.io/settings#minimumreleaseage

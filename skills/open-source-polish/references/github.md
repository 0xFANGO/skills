# GitHub repository configuration

Repository settings and the `.github/` directory decide how a project looks, how changes get in, and how safely it publishes. This file gives the target state and the command or file that reaches it.

Changing repository settings is a public action. Show the commands, and run them only with the user's authorization. Replace `OWNER/REPO` and the example values with the real ones.

## Repository settings

Recent versions of `gh` set most of these with `gh repo edit`; to turn a setting off, use `--flag=false`.

- About, homepage, and topics. Use the one-line description, and 3 to 8 topics people search for:

  ```sh
  gh repo edit OWNER/REPO \
    --description "Convert SVG icons to React components" \
    --homepage https://example.com \
    --add-topic svg,react,icons
  ```

- Tabs: turn off what you don't use, for example `gh repo edit OWNER/REPO --enable-wiki=false --enable-projects=false`.
- Merging: squash only, the pull request title as the commit title, the head branch deleted after merge, auto-merge allowed. Combined with a PR title convention, this keeps the default branch history readable.

  ```sh
  gh repo edit OWNER/REPO \
    --enable-squash-merge --squash-merge-commit-message pr-title-description \
    --enable-merge-commit=false --enable-rebase-merge=false \
    --delete-branch-on-merge --enable-auto-merge
  ```

## Rulesets

- Default branch: require a pull request, require the CI status checks to pass, and block force pushes and deletion.
- A sole maintainer can't approve their own pull requests. Set required approvals to 0, or add yourself to the bypass list, so the rule doesn't block every change.
- Release tags: a tag ruleset for `v*` that blocks updates and deletion, so a published tag can't move.
- Settings → Rules → Rulesets can export a ruleset as JSON and import it again. Commit the exported files (for example under `.github/rulesets/`) so the rules can be reviewed and reapplied to other repositories.

## Security settings

- Private vulnerability reporting: `gh api -X PUT repos/OWNER/REPO/private-vulnerability-reporting`.
- Dependabot alerts and security updates:

  ```sh
  gh api -X PUT repos/OWNER/REPO/vulnerability-alerts
  gh api -X PUT repos/OWNER/REPO/automated-security-fixes
  ```

- Secret scanning with push protection, which blocks pushes that contain known token formats: `gh repo edit OWNER/REPO --enable-secret-scanning --enable-secret-scanning-push-protection`.
- Code scanning, where CodeQL supports the language: `gh api -X PATCH repos/OWNER/REPO/code-scanning/default-setup -f state=configured`.

## Publishing from CI

- Publish from a workflow with trusted publishing (OIDC) instead of a long-lived registry token. npm, PyPI, and other registries support it. The publish job needs `permissions: id-token: write`.
- On npm, trusted publishing from GitHub Actions adds provenance automatically for public repositories.
- Run the publish job in a GitHub Environment (`environment: release`) with a required reviewer, so every publish waits for a person to approve it. Limit the environment to release tags.

## Supply chain

- Commit the lockfile, and install from it in CI without updating it: `npm ci`, `pnpm install --frozen-lockfile`, `uv sync --locked`, or the equivalent.
- Delay new dependency versions by a few days. Hijacked releases are often found and pulled within that time. Dependabot has `cooldown`, Renovate and pnpm have `minimumReleaseAge`.
- Keep GitHub Actions versions updated by the same bot as the packages.

## The `.github/` directory

### Issue forms

Use issue forms (`.github/ISSUE_TEMPLATE/*.yml`) instead of markdown templates. A form can make fields required.

```yaml
# .github/ISSUE_TEMPLATE/bug.yml
name: Bug report
description: Something doesn't work as documented.
labels: [bug]
body:
  - type: input
    id: version
    attributes:
      label: Version
    validations:
      required: true
  - type: input
    id: reproduction
    attributes:
      label: Reproduction
      description: Link to a minimal repository or playground that shows the bug.
    validations:
      required: true
  - type: textarea
    id: result
    attributes:
      label: Expected and actual result
    validations:
      required: true
  - type: checkboxes
    id: checks
    attributes:
      label: Checks
      options:
        - label: I searched existing issues.
          required: true
```

`config.yml` turns off blank issues and sends questions elsewhere:

```yaml
# .github/ISSUE_TEMPLATE/config.yml
blank_issues_enabled: false
contact_links:
  - name: Questions
    url: https://github.com/OWNER/REPO/discussions
    about: Ask usage questions in Discussions.
```

Add `pull_request_template.md` with three questions: what problem the change solves, how it works, and how it was tested.

### Generated release notes

`release.yml` groups GitHub's generated release notes by label. Dependabot labels its pull requests `dependencies` by default, so excluding that label drops dependency bumps.

```yaml
# .github/release.yml
changelog:
  exclude:
    labels: [dependencies]
  categories:
    - title: Breaking
      labels: [breaking]
    - title: New
      labels: [enhancement]
    - title: Fixes
      labels: [bug]
    - title: Other
      labels: ["*"]
```

The generated notes are a draft. Edit them for users before publishing.

### Dependency updates

```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
    cooldown:
      default-days: 7
```

Renovate (`renovate.json`) is the alternative; it also updates Actions. Use one bot, not both.

### Other files

- `CODEOWNERS` requests reviews from the owners of the paths a pull request touches. It matters once there are several maintainers.
- `labeler.yml`, with the `actions/labeler` workflow, labels pull requests by the paths they change, which feeds the categories in `release.yml`.
- `FUNDING.yml` lists only sponsorship accounts that exist and accept money.

## Workflows

- Pin third-party actions to a full commit SHA, with the version in a comment: `uses: actions/checkout@<sha> # v4.2.2`. Dependabot and Renovate update both.
- Declare `permissions: contents: read` at the top of each workflow, and grant more only to the job that needs it.
- Pass `persist-credentials: false` to `actions/checkout` unless the job pushes.
- Don't put untrusted values such as `${{ github.event.issue.title }}` directly in a `run:` script. Pass them through `env:` and quote the variable.
- Don't check out and run pull request code in a `pull_request_target` workflow. It runs with the repository's secrets.
- Lint workflows in CI with actionlint (syntax and types) and zizmor (security).

## Discussions

- Enable Discussions only if someone answers there.
- Keep the categories that fit: Q&A (answers can be marked), Ideas, Announcements (only maintainers can post), Show and tell. Delete the others.
- Link Discussions from `config.yml` so questions don't arrive as issues.

## Checks

- [ ] About, homepage, and topics are set, and unused tabs are off.
- [ ] Merge settings, the default branch ruleset, and the release tag ruleset are in place.
- [ ] Private vulnerability reporting, Dependabot alerts, and secret scanning with push protection are on.
- [ ] Publishing uses trusted publishing from an environment with a required reviewer.
- [ ] Issue forms, `config.yml`, and a pull request template exist.
- [ ] Actions are pinned to SHAs, permissions are minimal, and workflows pass actionlint and zizmor.

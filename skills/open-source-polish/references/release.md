# Versioning and releases

When upgrading, users want to know what changed and whether anything will break. Version numbers and release notes answer those two questions.

## Version numbers

Follow Semantic Versioning: major for breaking changes, minor for new features, patch for fixes.

These are breaking changes and are easy to miss:

- Removing or renaming an export, option, or CLI flag.
- Changing a default or an output format.
- Raising the minimum runtime version, for example `engines` going from Node.js 18 to 20.
- Changing the module format, for example from CommonJS to ESM only.
- Upgrading a dependency in a way that changes behavior users can see.

Also:

- In 0.x, still call out breaking changes in every release, and move to 1.0 once the API settles. Staying on 0.x for years tells users anything can break at any time.
- Publish pre-releases such as `2.0.0-beta.1` under a separate tag (a dist-tag on npm) so they don't become the default install.

## Support policy

- State which runtime versions the project supports, for how long, and when the minimum rises. Tying it to the runtime's own schedule is the simplest policy, for example "Node.js versions that are in active or maintenance LTS".
- Declare the minimum in package metadata (`engines`, `requires-python`, `rust-version`) and test it in CI.
- Raising the minimum is a breaking change: do it in a major release, and announce it in the release before.

## Release cadence

- Releasing on a fixed schedule (for example every eight weeks) lets users plan upgrades and lets contributors know when a change ships. Publish the schedule and keep the dates.
- Releasing when there is something to release is also fine. Don't promise a cadence you won't keep.
- Security fixes don't wait for the schedule.

## Older major versions

- Decide which major versions still get fixes, and say so in `security.md` or the README, for example as a "Supported versions" table. For a small project, a workable default is that only the latest major gets fixes, and the previous major gets security fixes for a stated period after the new one ships.
- Backport by cherry-picking the fix from the default branch onto a maintenance branch such as `v1.x`, and release from that branch.
- On npm, publish a backport under a dist-tag other than `latest`, such as `npm publish --tag release-1`, so it doesn't become the default install. npm rejects tags that parse as version ranges, such as `v1`.
- The release notes of a backport name the major version line and link the original fix.

## Before publishing

Script these checks or use a release tool (np, release-it, changesets, semantic-release, or whatever the project already uses):

- You're on the release branch, the working tree is clean, and it's in sync with the remote.
- Dependencies are reinstalled and the full test suite and build pass.
- The list of files to publish has nothing extra and nothing missing.
- The version number, git tag, and GitHub release match.
- Release tags are signed (`git tag -s`, with a GPG or SSH key), and published build artifacts have attestations GitHub or the registry can verify (npm provenance, `actions/attest-build-provenance`, Sigstore).
- Where others need to check that published binaries or distribution packages match the source, make builds reproducible: pin the toolchain, and take timestamps from `SOURCE_DATE_EPOCH` instead of the clock.
- A dry run is possible, and a failed publish can be rolled back (for example, by deleting the unpublished tag).
- Two-factor authentication is on for the registry account, and provenance or trusted publishing (npm provenance, PyPI Trusted Publishing) is enabled where available.

Publishing is a public action and needs the user's authorization.

## Release notes

Release notes are for users, not a dump of the commit log.

- Group entries by impact: Breaking, New, Improvements, Fixes.
- Start each entry with a verb, describe the change as users see it, and link the PR or commit.
- Leave out internal refactors, CI changes, and minor dependency bumps, or fold them into one line.
- Give every breaking change a migration snippet, using a diff block to show before and after.
- Thank outside contributors by @-mentioning them.
- Pick one place as the record, either GitHub Releases or `CHANGELOG.md`. If you keep both, make one link to the other instead of duplicating content.
- End with a compare link (`v1.2.0...v1.3.0`).
- Write the entry when the change is made, not at release time: each pull request adds a changeset or changelog fragment (`.changeset/`, `changelog.d/`, or what the project's tool uses), and the release tool combines them. Changesets and towncrier work this way.

Example:

````md
### Breaking

- Require Node.js 20 (a1b2c3d)
- Rename the `retry` option to `retries` (#123)

  ```diff
  - client(url, {retry: 2})
  + client(url, {retries: 2})
  ```

### Fixes

- Don't run `afterResponse` hooks after a request times out (#130)

Thanks to @someone for contributing.

**Full changelog**: v3.4.0...v4.0.0
````

## Large migrations

Migrations that affect many users, such as a module format change, a package rename, or a rewrite, deserve their own guide:

- Open with one sentence that says what changed, then the one command that does most of the migration, if there is one.
- Ship a codemod for mechanical changes such as renames and changed call signatures, and say what it doesn't handle.
- For changes too large for a codemod, consider a compatibility build that keeps the old behavior and warns on each use, so users can migrate one part at a time.
- List the options: upgrade, use a transitional approach, or stay on the previous major.
- Answer the questions specific tools and frameworks raise in an FAQ, once.
- Link the guide from the README, the release notes, and, where possible, the error message users will hit.

## Deprecation, handover, and archiving

- When you stop maintaining a project, say so at the top of the README and name an alternative. Mark the package deprecated in the registry (`npm deprecate`) and archive the repository. If someone wants to take over, transfer the repository or point to the active fork.
- For hosted services such as a CDN or public API, announce the shutdown date and the reason (cost, for example) well in advance, and explain how to migrate.
- Keep the stated status accurate. An unmaintained project shouldn't look maintained.

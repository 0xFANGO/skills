# Maintaining

How issues and pull requests are handled decides whether people keep using a project and contributing to it. Maintainer time is the limiting factor, so the aim is to get the right requests in the right form and answer them quickly.

## Community files

Place these in the repository root or in `.github/`:

- `LICENSE` is required before going public. The author chooses the license. Explain the differences between MIT, Apache-2.0, GPL, and others if asked, but don't choose for them. Check that dependency and asset licenses are compatible.
- `contributing.md` covers development setup, how to run the tests, commit conventions, which contributions are welcome, and that large changes start with an issue. It can say plainly that maintainer time is limited, for example "Don't open a pull request you don't plan to finish" or "Proposing a solution is more useful than asking a question".
- `security.md` explains how to report a vulnerability privately (GitHub private vulnerability reporting or an email address) and asks people not to use public issues for it.
- `code_of_conduct.md`: the Contributor Covenant is the common choice. Fill in a real contact.
- `FUNDING.yml`, only if you have a way to accept sponsorship.
- Optional: a `THANKS` file, or a contributors table maintained by a bot such as all-contributors, to credit contributions that aren't code, such as reports, docs, design, and triage.

If you maintain several repositories, put shared community files in a `.github` repository on your account. GitHub uses them as defaults for every repository, and each repository only needs its own exceptions.

## Third-party notices

- Code copied or vendored into the repository keeps its license and copyright notice.
- A build that bundles dependencies, such as a single-file bundle or a statically linked binary, distributes them. Ship their license and copyright notices with it, collected in a `THIRD_PARTY_NOTICES` file or a `licenses/` directory.
- If an Apache-2.0 dependency you redistribute has a `NOTICE` file, carry its attribution notices into your own `NOTICE` file.
- Dependencies that the package manager installs separately carry their own licenses.

## Contribution terms

Decide how contributions are licensed before the first outside pull request is merged. The author decides; explain the options if asked, and state the choice in `contributing.md`.

- None. Contributions come in under the project's own license ("inbound = outbound"). GitHub's Terms of Service say this for repositories that contain a license notice. This is enough for most small projects.
- DCO (Developer Certificate of Origin). Contributors certify that they have the right to submit each commit by adding a `Signed-off-by` line with `git commit -s`. A CI check or GitHub App fails the pull request if a commit lacks it. There is no agreement to sign.
- CLA (Contributor License Agreement). Contributors sign an agreement, usually through a bot on their first pull request. A CLA can grant the rights needed to relicense the project later. It also turns away some contributors. Companies and foundations often require one; single maintainers rarely need one.

## Intake

- Bugs and feature requests go to issues. Send usage questions to Discussions or another support channel, and say so in the README or `contributing.md`.
- Issue templates should ask only for what's needed to act: version, reproduction steps, expected and actual result. An "I searched existing issues" checkbox cuts down on duplicates. A very small project can skip templates and describe this in `contributing.md`.
- Require a minimal reproduction for bug reports: a small repository, or a link to an online playground, that shows the bug and nothing else. Provide a starter template for it, and a short note in the docs on why reproductions are required, linked from the issue form. Ask once; if none arrives, close the issue and say it will be reopened when one is added.
- An alternative for projects with many reports: everything starts as a discussion, and a maintainer converts it to an issue once the bug is confirmed or the feature accepted. The issue tracker then holds only actionable work. Say so in `contributing.md`, and turn off blank issues.
- PR templates ask what problem the change solves, how it works, and how it was tested. Checkboxes must be ticked truthfully.
- Ask contributors to enable "Allow edits from maintainers" so you can push small fixes yourself.
- Keep the label set small, and give each label a description; GitHub shows it in the label picker. GitHub's defaults (`bug`, `documentation`, `duplicate`, `enhancement`, `good first issue`, `help wanted`, `invalid`, `question`, `wontfix`) are enough for most projects. Delete the ones you don't use. Larger projects group labels by prefix, such as `type: bug`, `status: needs reproduction`, and `priority: high`. Add priority labels only if someone works from them.
- Use `good first issue` with care. It attracts newcomers and also low-effort PRs. Decide based on how much review the project can absorb.
- State a position on AI-generated contributions in `contributing.md` if you have one. Common rules: contributors disclose which tool they used and how much of the work it did; the contributor must understand and be able to explain every line they submit; reports are written by the reporter, not pasted from a tool. If a project requires disclosure of AI assistance, disclose it.
- Security reports found with AI tools: require reporters to say so, and to verify the finding themselves before sending it. State what happens to fabricated reports, for example that the reporter is banned.

## Handling issues and pull requests

- Check scope first. If a request is out of scope, explain why and close it promptly. Leaving it open without an answer is worse than a clear no.
- When declining, give the reason and an alternative. For example: "This would add a second way to do the same thing, which makes both the docs and the behavior harder to explain. You can get this with `client.extend({...})` in your own code." Close it as not planned, and if the request recurs, add it to the declined-requests section of the docs.
- For large changes in an unsettled direction, agree on the API and naming before anyone writes tests and docs. Merging a smaller first version and extending it based on feedback is often the better path.
- In review, thank the contributor, describe the problem, say what you compared against, and explain how to reproduce it locally. Fix trivial things such as formatting, typos, and image compression yourself and merge, instead of asking for another round.
- When someone points out a mistake, acknowledge it and fix it: "Good catch. Fixed, and added a test."
- Write the answers you give repeatedly once: no reproduction, duplicate, usage question, out of scope. GitHub saved replies (in your account settings) are per user; for several maintainers, keep the texts in a file in the repository or the shared `.github` repository. Add one sentence about the specific issue each time you use one.
- If the core doesn't take outside pull requests, say so at the top of `contributing.md`, and point to what is welcome instead: issues, reproductions, and derivative projects. Changes to the core start as issues, and adopted ideas are credited in the commit.
- Grow the ecosystem through an index instead of merging everything into the core. Derivative projects stay in their own repositories and keep their own stars. List each one in a `COMMUNITY.md` with one line, after it passes a check a maintainer can reproduce, such as installing it and running its example.
- Discourage "+1" and "any update?" comments. Point people to reactions, and ask specific questions when you need more information.
- Automate repeated checks. Run tests and linting on every PR, let a bot handle dependency updates, and write a script or check for problems that keep recurring. Be careful with stale bots, which also close real bugs.

## Security reports

- `security.md` says what happens after a private report: who reads it, when the reporter hears back, how the fix and disclosure are coordinated, and whether reporters are credited. Give times only if you can keep them.
- Coordinate disclosure: the fix ships before the details are public. Agree on a date with the reporter. Many projects and researchers use 90 days from the report as the upper limit; Google Project Zero's policy is an example. The date moves earlier if the vulnerability is already being exploited.
- On GitHub, work in a draft repository security advisory. It gives a private thread with the reporter, a temporary private fork for the fix, and a button to request a CVE ID, which GitHub assigns.
- Publish the advisory when the fixed version is released. List the affected and patched version ranges exactly, because dependency scanners read them. Once GitHub reviews the advisory into its Advisory Database, Dependabot alerts projects that depend on an affected version, in the ecosystems it supports.
- If older major versions still get security fixes, release all of them at the same time.
- Credit the reporter in the advisory, unless they ask not to be named.

## Moderation

- Lock a thread that has turned heated or off-topic, and give the reason when GitHub asks for one. Hide off-topic or abusive comments instead of deleting them, so the record stays.
- During a flood, such as a post that went viral, set a temporary interaction limit (24 hours to 6 months) that restricts comments to prior contributors or collaborators.
- Block accounts that harass, and report spam and abuse to GitHub.
- Enforce the code of conduct in steps, and write down each decision privately: a correction, then a warning, then a temporary ban, then a permanent ban. The Contributor Covenant's enforcement guidelines describe these steps.
- Locking, hiding, blocking, and banning are public actions. Propose them and let the maintainer decide.

## Maintainer boundaries

- The license says the software comes "as is". The project owes nobody features, support, or a response time.
- Pick the hours you spend on the project, and keep notifications to the repositories and threads you act on.
- Say when you are away, for example in a pinned issue or the README, instead of letting the queue look ignored.
- Close what you won't do. A short, clear no costs less than an open issue you keep revisiting.
- If the project grows past what you can maintain, say so, and ask for co-maintainers, narrow the scope, or archive it.

## Governance

Small projects with one maintainer need none of this. Once several people share decisions:

- `MAINTAINERS.md` lists who has commit, release, and admin rights, and how to reach them.
- `GOVERNANCE.md` says how decisions are made (for example, consensus among maintainers, with a named person who decides when consensus fails), how people become maintainers, and how they step down.
- Large changes go through a written proposal (an RFC) in a dedicated repository or directory, with a comment period and a recorded decision. Use it only for changes that are hard to reverse.
- Changing governance is itself a decision under the current rules. Draft it; the maintainers adopt it.

## Succession

- Give a second person admin rights on the repository and owner rights on the registry package (`npm owner add`, or PyPI collaborators). Document who holds the domain, the docs hosting, and any secrets the release needs.
- For repositories on a personal account, name a successor (Settings → Account → Successor settings), who can manage the repositories if the owner no longer can.
- Write the release process down, so someone else can run it.
- When handing over, transfer the repository rather than asking users to move to a fork, so links and stars carry over.

## Sponsorship and commercial options

- GitHub Sponsors is attached to a person's or an organization's GitHub account. Open Collective holds money for a group through a fiscal host and publishes every expense. Pick the one that matches who receives the money.
- Sponsor tiers only promise what you can deliver. A name or logo in a sponsors section, below the README's first screen, is easy to keep. Promised support hours or prioritized issues are a contract.
- Commercial options include paid support, a hosted version, and dual licensing (the code under an open-source license and, for payment, under a commercial one). Dual licensing needs the right to relicense every contribution, which usually means a CLA from the start.
- These are business and legal decisions. Explain the options; the author decides, with legal advice where money is involved.

## Tone

- Short, specific, and polite. Answer first, then explain.
- Skip long pleasantries, and don't reply with a bare "Done". Say what changed and what the result is; if you can't make a change, say what prevents it.
- Answer each review comment where it was made, instead of pasting the same summary under every one.

## Limits

- Don't promise response times you can't keep, and don't write "We reply within 24 hours" in the docs.
- High-traffic projects can ask contributors to review others' PRs before their own gets reviewed, so the queue keeps moving.
- Hosted services can publish usage and running costs and explain where sponsorship money goes.
- In an organization, give at least two people admin access so the project doesn't stall when one person disappears.
- Commenting, closing issues, editing labels, merging, publishing security advisories, requesting CVE IDs, and changing repository settings are public actions and follow the user's existing permissions. Draft replies and advisories and let the maintainer decide.

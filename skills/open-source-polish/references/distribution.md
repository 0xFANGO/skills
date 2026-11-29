# Distribution

After launch, a project keeps reaching people through how it is installed, what is written about it, and how other projects link to it. This file covers what keeps that going without adding repositories or noise.

## Install paths

- Give two ways in: one command, and one sentence the user can paste to an agent ("Read the README at https://github.com/OWNER/REPO and install it for me"). Test both.
- When the project runs in several hosts or runtimes, give an install matrix: one row per host, with the exact command and where the files end up.
- Add a "Staying up to date" section: the command that updates an existing install, and where release notes are published.

## Several projects

- Keep one entry repository. Its README is a table indexed by what the user wants to do, not by product name, and each row links to the project and its install command.
- Add a machine-readable manifest to the entry repository (for example `index.json`, with name, one-line description, repository, and install command per project), and tell agents in the README to read it first.
- One repository per real tool: something with its own users, its own maintenance, and its own reason to change. Generated variants and templates belong in `examples/` of the repository they came from.
- Cadence comes from versions and real cases, not from new repositories.

## Write-ups

- Each release can get one write-up built on a real case: the original input, the real output, and the command that produced it.
- The write-up links the repository. The repository links the write-up with one line under Related.
- Make the project's own assets with the project, such as the hero image, the demo, or the docs site, and say which command and input produced them. Output the project made of itself, with the command shown, is evidence a reader can check.

## The author

- The author's channel is one line at the bottom of the README. Biography, follower counts, and other projects stay on the profile page.

## Listings

- Submit to awesome lists and upstream ecosystem pages only when the project meets their criteria, and follow their contribution rules.
- Use registry keywords that match the GitHub topics.

## Docs site analytics

- If the docs site collects analytics, use a tool that doesn't set tracking cookies or build profiles of individual visitors, such as Plausible, GoatCounter, or Umami.
- Say on the site what is collected. Don't add third-party advertising or social tracking scripts to documentation.

## Public actions

Posting, submitting to lists, and publishing write-ups are public actions. Draft them and let the author decide whether and where to publish.

## Checks

- [ ] Install by command and by agent sentence both work, and every host in the install matrix is tested.
- [ ] The README says how to update an existing install.
- [ ] Each repository is a real tool; generated variants live in `examples/`.
- [ ] Assets made with the project show the command and input that produced them.
- [ ] The author's channel is one line at the bottom of the README.

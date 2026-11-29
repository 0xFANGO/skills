# README and documentation

Documentation should get people to a working result quickly and let them answer their own questions afterwards.

## One structure

A common README order:

1. Title and one-line description
2. Demo or highlights
3. Install
4. Usage: one small, runnable example with its expected output
5. API, CLI options, or configuration
6. Advanced usage, tips, or recipes
7. FAQ
8. Related
9. Contributing, license, maintainers

Drop sections you don't need. Across projects by the same author, keep the same order, so a reader who knows one README can find things in all of them.

Small projects can keep everything in the README. When the API grows, move the reference to `docs/` or a docs site and keep install, the first example, and links in the README.

Once docs leave the README, sort each page into one of four kinds and don't mix them on one page (the Diátaxis framework):

- Tutorials: a lesson that takes a newcomer from nothing to a working result.
- How-to guides: steps for one task a user already has in mind.
- Reference: every option, command, and return value, in a fixed format.
- Explanation: why the project works the way it does, and the trade-offs.

The README is not a changelog or a press page. "What's new" sections, version callouts, and announcements go to Releases, with one link from the README.

## Examples

- The first example does one thing, runs when pasted, and shows the result in a comment:

  ```js
  slugify('Déjà Vu!');
  //=> 'deja-vu'
  ```

- Each later example introduces one new thing and says when you'd need it.
- Package names, import paths, and option names must match the current release. Update README examples in the same PR that changes the API, and run them if you can.
- If an example needs credentials, a service, or specific data, say so. Don't include tokens that look real.
- When there are more examples than fit the README, put them in `examples/`, one directory each. Each one runs on its own, starts with a line that says what it shows and the command to run it, and imports the package by its published name (through the workspace or a local link), not from `src/`.
- Run every example in CI, so an API change that breaks one fails the build. Keep `examples/` out of the published package.
- An example is real input and the real output it produced, committed to the repository, with the command that produced it and the date. A transcript of a model describing its own output is not an example.
- Replace a numbered list of principles with one worked example when the list has no example. Keep a principle list only when each item names a behavior that could be violated.

## API reference

Give each function a heading with its signature, and each option its own block in a fixed format:

```md
### slugify(string, options?)

#### options

Type: `object`

##### separator

Type: `string`\
Default: `'-'`

The string used to join words.
```

- For each option, state the type, default, unit, valid range, what happens when it's omitted or invalid, and which option wins when two conflict. A type signature doesn't say these things.
- If an option only applies in one mode, say so at the start of its entry.
- Document return values, thrown errors, and emitted events.
- Use the same text in code comments (JSDoc, docstrings) and in the README, so editor tooltips show the docs.
- Generate the CLI `--help` block in the README from the real CLI instead of copying it by hand, for example with cog, and fail CI when the committed README differs from a fresh run.
- Add documentation tests: a test that lists every option, command, or plugin hook from the code and fails when one has no entry in the docs.
- Define each option's behavior in one place and link to it from elsewhere. Duplicated descriptions drift apart.

## FAQ and declined requests

- Only include questions people have actually asked. Recurring errors are the most useful: quote the exact error message, then the fix.
- For requests you've decided not to implement, keep a section that gives the reason and shows how to get the same result with what exists. Link to it the next time the request comes in.

## Translations

- Write the main README in the language of the main audience. A project by a Chinese author aimed at an international audience can use English as the main README with a `readme.zh-CN.md`, each linking to the other at the top.
- Translations go stale. Translate only stable content, or note which version a translation covers. If you can't keep two in sync, maintain one.
- Machine translations of the README of a single-file project aren't worth shipping. Readers can run the translation themselves.
- In Chinese docs, keep established technical terms such as Promise and hook in English. Follow the project's existing convention on spacing between Chinese and Latin text.

## Screenshots and GIFs

- Capture the current version, and replace images when the UI changes.
- Provide light and dark variants, or use a background that works in both.
- Keep GIFs to a few seconds and a few MB. Link to a video for anything longer.
- Store images where they won't end up in the published package, or exclude them from the package file list.
- Label diagrams and mockups as such. Don't present them as real output.

## Wording

- Describe behavior with verbs: returns, throws, ignores, skips.
- One idea per sentence. Prefer an example over an adjective.
- Cut filler openings, repeated feature lists, "just" and "simply" (it may not be simple for a newcomer), and emoji that carry no information.
- When behavior depends on version, say which version introduced it.
- Leave out phrases that read as generated, in what you write and in what you find: "it's not just X, it's Y", "think of it as", "imagine", "seamlessly", "effortlessly", "one-click", "redefines", and in Chinese "不是 X，是 Y", "一键", "最强", "重新定义", "颠覆". Also leave out chains of long dashes.

## Project status

- Say what is known to be broken and what is planned. A `KNOWN_BUGS` file, a `TODO` file, or a roadmap issue works; pick one and keep it current.

## Docs for agents

- `AGENTS.md` in the repository root gives coding agents the build, test, and lint commands and the conventions a contributor needs. Keep it short and keep it true; it is read as instructions.
- A docs site can publish `/llms.txt`: a markdown index of the docs with one line per page, so an agent can find the right page without crawling the site.

## Before you hand it over

Follow the README from scratch: does it install, does the example produce the stated output, do the links open, and does the README render correctly on the registry page (images, relative links)? If you couldn't run something, say so in the delivery.

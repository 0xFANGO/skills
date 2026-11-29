# Contributing

Contributions are welcome under the repository's [MIT License](LICENSE).

## Before opening a pull request

1. Keep each skill self-contained under `skills/<name>/` with no symlinks inside `skills/`.
2. Keep `SKILL.md` focused on the trigger description, workflow, and pointers; place detailed references under `skills/<name>/references/`.
3. Never commit API keys, personal file paths, copyrighted fonts, or non-commercial (CC-BY-NC) assets or prose.
4. Run repository validation and tests before submitting:

```sh
node scripts/validate-repo.mjs
npm --prefix skills/fango-cut test
```

## Updating catalog metadata

When adding, renaming, or removing a skill, update:

- `skills/<name>/SKILL.md`
- `.claude-plugin/marketplace.json`
- `index.json`
- `README.md` and `README.zh-CN.md`

## Licensing of contributions

By submitting a pull request, you agree that your contributions are licensed under the MIT License in [LICENSE](LICENSE).

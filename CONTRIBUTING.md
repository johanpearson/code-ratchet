# Contributing

1. Run `pnpm install`, then `pnpm check` before you open a pull request. It runs lint, typecheck and tests, builds the package, and runs the built CLI on this repo. No file may score lower than on `main`, and new files must score 10.
2. Give the pull request a [Conventional Commit](https://www.conventionalcommits.org/) title, such as `fix: ...`, `feat: ...` or `feat!: ...` for a breaking change. Pull requests are squash-merged, and release-please reads the titles to choose the next version and write the changelog.

## Layout

The repo is a pnpm workspace:

- `packages/cli-js`: the `code-ratchet` npm package, which scores JavaScript and TypeScript.
- `packages/vscode`: the VS Code extension. It reads the CLI's JSON output and imports nothing from it.
- `schema/output.schema.json`: the JSON output's contract, shared by both. It is copied into the npm package when it is packed, along with the root README.

One release versions all of them together.

## Changing a rule

A change to a rule or a limit changes scores in every project that upgrades. Use `feat!:` for it, so it gets its own minor version before 1.0 and a major version after, and describe the effect in the pull request.

## Changing the JSON output

`--format json` is a contract with other tools, such as the VS Code extension. [`schema/output.schema.json`](schema/output.schema.json) states it, and the tests check the output against it. Change the schema in the same pull request. Adding an optional property is fine. A change that could break a reader (removing or renaming a property, or changing its type or meaning) bumps `schemaVersion` and is a `feat!:`.

## Screenshots

`docs/images/vscode.png` is taken by a script. On Windows, run `pnpm build`, then `pnpm --filter code-ratchet-vscode screenshot`. It opens VS Code on a small demo repo, edits a file a few times so the Overview has a trend, arranges the window and saves the picture. It takes about half a minute. Other windows may cover it, but don't move or resize it. Retake it when the extension's look changes.

## Releasing

Releases are automatic. release-please keeps a release pull request open. Merging it tags the version, and CI publishes to npm through trusted publishing, after approval in the `npm` environment.

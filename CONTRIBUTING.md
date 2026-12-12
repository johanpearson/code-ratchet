# Contributing

1. Run `pnpm install`, then `pnpm check` before you open a pull request. It runs lint, typecheck and tests, builds the package, and runs the built CLI on this repo. No file may score lower than on `main`, and new files must score 10.
2. Give the pull request a [Conventional Commit](https://www.conventionalcommits.org/) title, such as `fix: ...`, `feat: ...` or `feat!: ...` for a breaking change. Pull requests are squash-merged, and release-please reads the titles to choose the next version and write the changelog.

## Layout

The repo is a pnpm workspace:

- `packages/cli-js`: the `code-ratchet` npm package, which scores JavaScript and TypeScript.
- `packages/cli-dotnet`: the `code-ratchet` .NET tool, which scores C#. Same options, config file, exit codes and JSON as the npm package.
- `packages/vscode`: the VS Code extension. It reads the CLI's JSON output and imports nothing from it.
- `packages/conformance`: black-box tests that any code-ratchet CLI must pass, whatever language it scores. They make small git repos and check the exit codes, the JSON output against the schema, and how the ratchet compares files with the base.
- `schema/output.schema.json`: the JSON output's contract, shared by all of them. It is copied into the npm package when it is packed, along with the root README.

One release versions both CLIs and the extension together.

## Conformance tests

`pnpm check` runs them against the built npm CLI. To run them against another CLI, give its command and the language profile it scores, from `packages/conformance/src/languages.ts`. For the .NET CLI, install the packed tool somewhere first:

```sh
cd packages/cli-dotnet
dotnet pack src/CodeRatchet -c Release -o /tmp/nupkg
dotnet tool install code-ratchet --version 0.4.0 --tool-path /tmp/tools --add-source /tmp/nupkg
CONFORMANCE_CLI=/tmp/tools/code-ratchet CONFORMANCE_LANGUAGE=csharp pnpm --filter code-ratchet-conformance test
```

They test behaviour that every implementation shares, not scores: a file with a finding must score below 10, but not by a given amount. A behaviour change that every CLI should follow belongs here; one that only concerns how a language is scored belongs in that CLI's own tests.

## The .NET CLI

It needs the .NET 10 SDK. `pnpm check` leaves it out, so you can work on the rest without .NET; CI checks it in its own job. In `packages/cli-dotnet`, run `dotnet format --verify-no-changes` and `dotnet test` before you open a pull request.

It parses C# with Roslyn's syntax tree only, without compiling, so a file is scored on its own. Its rules, limits and penalties are the npm CLI's, measured on C#'s constructs, and are to be tuned for C#. Where the two differ, the code says why: for instance, only `&&` and `||` count towards cognitive complexity, as in Sonar's C# rules, and test files are left out of the parameter-type rules, since an xUnit theory takes strings and numbers by design. Cohesion is measured per class rather than per module, with test methods counting as one member and a file counting its least cohesive class. Duplication sizes are counted in syntax-tree nodes with wrapper nodes such as argument lists seen through, so a limit means about as much code as in the npm CLI.

## Changing a rule

A change to a rule or a limit changes scores in every project that upgrades. Use `feat!:` for it, so it gets its own minor version before 1.0 and a major version after, and describe the effect in the pull request.

## Changing the JSON output

`--format json` is a contract with other tools, such as the VS Code extension. [`schema/output.schema.json`](schema/output.schema.json) states it, and the tests check the output against it. Change the schema in the same pull request. Adding an optional property is fine. A change that could break a reader (removing or renaming a property, or changing its type or meaning) bumps `schemaVersion` and is a `feat!:`.

## Screenshots

`docs/images/vscode.png` is taken by a script. On Windows, run `pnpm build`, then `pnpm --filter code-ratchet-vscode screenshot`. It opens VS Code on a small demo repo, edits a file a few times so the Overview has a trend, arranges the window and saves the picture. It takes about half a minute. Other windows may cover it, but don't move or resize it. Retake it when the extension's look changes.

## Releasing

Releases are automatic. release-please keeps a release pull request open. Merging it tags the version, and CI publishes to npm through trusted publishing, after approval in the `npm` environment. The same release publishes the .NET tool to NuGet, also through trusted publishing, after approval in the `nuget` environment, and attaches the `.nupkg` and the `.vsix` to the GitHub release.

### Setting up NuGet publishing

The `nuget` job is skipped until this is done, once, by the repository owner:

1. **nuget.org**: sign in at [nuget.org](https://www.nuget.org) and check that the `code-ratchet` package id is still free.
2. **Trusted publishing policy**: on nuget.org, open your account menu, then **Trusted Publishing**, and add a policy for repository owner `johanpearson`, repository `code-ratchet`, workflow file `release-please.yml` and environment `nuget`.
3. **GitHub environment**: in this repository's **Settings → Environments**, add an environment named `nuget`, with yourself as a required reviewer, as for `npm`.
4. **Username**: in **Settings → Secrets and variables → Actions → Variables**, add a repository variable `NUGET_USER` with your nuget.org username. It is not a secret: the job exchanges the workflow's identity for a short-lived API key.

The next release then publishes the tool. No API key is stored anywhere.

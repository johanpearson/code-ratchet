# Contributing

1. Run `pnpm install`, then `pnpm check` before you open a pull request. It runs lint, typecheck and tests, builds the package, and runs the built CLI on this repo. No file may score lower than on `main`, and new files must score 10.
2. Give the pull request a [Conventional Commit](https://www.conventionalcommits.org/) title, such as `fix: ...`, `feat: ...` or `feat!: ...` for a breaking change. Pull requests are squash-merged, and release-please reads the titles to choose the next version and write the changelog.

## Layout

The repo is a pnpm workspace:

- `packages/cli-js`: the `code-ratchet` npm package, which scores JavaScript and TypeScript.
- `packages/cli-dotnet`: the `code-ratchet` .NET tool, which scores C#. Same options, config file, exit codes and JSON as the npm package.
- `packages/vscode`: the VS Code extension. It reads the CLI's JSON output and imports nothing from it.
- `packages/conformance`: black-box tests that any code-ratchet CLI must pass, whatever language it scores. They make small git repos and check the exit codes, the JSON output against the schema, and how the ratchet compares files with the base.
- `schema/output.schema.json`: the JSON output's contract, shared by all of them. It is copied into the npm package when it is packed, and packed into the .NET tool.

One release versions both CLIs and the extension together.

## READMEs

Each package ships its own README, and the root README is the repository's front page:

- `README.md`: what code-ratchet is, for any language, and the reference shared by both CLIs: options, exit codes, the config file, `exclude`, `code-ratchet-ignore` and the rule ids.
- `packages/cli-js/README.md`: the npm package's page on npmjs.com.
- `packages/cli-dotnet/README.md`: the .NET tool's page on nuget.org.
- `packages/vscode/README.md`: the extension's README, in the `.vsix`.

A package README is read on its registry, where links relative to the repo don't work: link to GitHub and show pictures from `raw.githubusercontent.com` with full URLs. Keep each one about its package, and link to the root README for what they share.

## Conformance tests

`pnpm check` runs them against the built npm CLI. To run them against another CLI, give its command and the language profile it scores, from `packages/conformance/src/languages.ts`. For the .NET CLI, install the packed tool somewhere first:

```sh
cd packages/cli-dotnet
dotnet pack src/CodeRatchet -c Release -o /tmp/nupkg
dotnet tool install code-ratchet --version "$(dotnet msbuild src/CodeRatchet -getProperty:Version)" --tool-path /tmp/tools --add-source /tmp/nupkg
CONFORMANCE_CLI=/tmp/tools/code-ratchet CONFORMANCE_LANGUAGE=csharp pnpm --filter code-ratchet-conformance test
```

They test behaviour that every implementation shares, not scores: a file with a finding must score below 10, but not by a given amount. A behaviour change that every CLI should follow belongs here; one that only concerns how a language is scored belongs in that CLI's own tests.

## The .NET CLI

It needs the .NET 10 SDK. `pnpm check` leaves it out, so you can work on the rest without .NET; CI checks it in its own job. In `packages/cli-dotnet`, run `dotnet format --verify-no-changes` and `dotnet test` before you open a pull request.

It parses C# with Roslyn's syntax tree only, without compiling, so a file is scored on its own. Its rules are the npm CLI's, measured on C#'s constructs, with limits and penalties tuned for C# on open-source C# libraries and their tests. Where the two differ, the code says why. In short:

- Only `&&` and `||` count towards cognitive complexity, as in Sonar's C# rules, and `throw` adds no path to cyclomatic complexity, so a guard clause counts once.
- Code under `#if` is measured, parsed with the symbols a file's conditions mostly test for set.
- Function and file lengths count code lines, not blank or comment-only ones: a function is long from 70 of them, a file from 1000.
- Nested blocks count every branch, loop, `catch` or `switch` body that holds another control structure, not only top-level statements.
- Constructors may take five parameters, and lambdas, whose parameters their delegate type sets, are left out of the parameter count.
- Test files are left out of the parameter-type rules, since an xUnit theory takes strings and numbers by design; primitive parameters fire above half of the typed parameters.
- Cohesion is measured per class rather than per module, with test methods counting as one member and a file counting its least cohesive class, and only in files with 40 named functions or more. A file has too many functions from 75.
- File complexity needs its branches spread over three functions or more.
- Duplication sizes are counted in syntax-tree nodes with wrapper nodes such as argument lists seen through, so a limit means about as much code as in the npm CLI; a copied function is reported from 8 code lines, and a copied block from 5 lines, only when its original is in another function. In test files, a function of 12 lines or more that repeats an earlier one with small changes (most of its lines in the same order and most of its tokens shared) is a copy too.
- A file whose types are all marked `[GeneratedCode]` is not scored, as with generated names and `auto-generated` headers.
- Penalties are lower for the rules that fire together on one complex method (cognitive complexity, nesting depth, nested blocks, a long function's heavier band and hub functions), so it is not charged in full once for each. Cyclomatic complexity keeps the npm CLI's penalty. Copies, primitive parameters, file complexity and repeated assertions also cost less.
- A long file, too many functions, a function with too many parameters and low cohesion cost the same however far past the limit, so growing a file or function that is already flagged does not fail the ratchet.

## Changing a rule

A change to a rule or a limit changes scores in every project that upgrades. Use `feat!:` for it, so it gets its own minor version before 1.0 and a major version after, and describe the effect in the pull request.

## Changing the JSON output

`--format json` is a contract with other tools, such as the VS Code extension. [`schema/output.schema.json`](schema/output.schema.json) states it, and the tests check the output against it. Change the schema in the same pull request. Adding an optional property is fine. A change that could break a reader (removing or renaming a property, or changing its type or meaning) bumps `schemaVersion` and is a `feat!:`.

## Screenshots

`docs/images/vscode.png` and `docs/images/vscode-csharp.png` are taken by a script. On Windows, run `pnpm build`, then `pnpm --filter code-ratchet-vscode screenshot` for the TypeScript picture, or `pnpm --filter code-ratchet-vscode screenshot csharp` for the C# one, which also needs the .NET 10 SDK: it packs the .NET tool from this checkout and installs it in the demo repo. The script opens VS Code on a small demo repo (`packages/vscode/test/e2e/demo-*.ts`), edits a file a few times so the Overview has a trend, arranges the window and saves the picture. It takes about a minute. Other windows may cover it, but don't move or resize it. Retake them when the extension's look changes.

## Releasing

Releases are automatic. release-please keeps a release pull request open. Merging it tags the version, and CI publishes to npm through trusted publishing, after approval in the `npm` environment. The same release publishes the .NET tool to NuGet, also through trusted publishing, after approval in the `nuget` environment, and attaches the `.nupkg` and the `.vsix` to the GitHub release.

### Setting up NuGet publishing

The `nuget` job is skipped until this is done, once, by the repository owner:

1. **nuget.org**: sign in at [nuget.org](https://www.nuget.org) and check that the `code-ratchet` package id is still free.
2. **Trusted publishing policy**: on nuget.org, open your account menu, then **Trusted Publishing**, and add a policy for repository owner `johanpearson`, repository `code-ratchet`, workflow file `release-please.yml` and environment `nuget`.
3. **GitHub environment**: in this repository's **Settings → Environments**, add an environment named `nuget`, with yourself as a required reviewer, as for `npm`.
4. **Username**: in **Settings → Secrets and variables → Actions → Variables**, add a repository variable `NUGET_USER` with your nuget.org username. It is not a secret: the job exchanges the workflow's identity for a short-lived API key.

The next release then publishes the tool. No API key is stored anywhere.

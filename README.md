# code-ratchet

`code-ratchet` scores each JavaScript and TypeScript file in a git repo from 1 to 10. It fails when a change makes a file's score lower than it was on `main`, or adds a file that scores below 10.

You don't record a baseline: `main` is the record. Each change is compared with the commit where its branch left `main`. Scores can only go up or stay the same, and you can fix the files below 10 one at a time.

## Install

```sh
npm install --save-dev --save-exact code-ratchet
```

Pin an exact version. A new version can change how files score. A version bump stays fair, because both sides of each comparison are scored by the same version. The scores of new files and the `--list` output can still change.

## Use

```sh
npx code-ratchet          # check the files changed since the branch left origin/main
npx code-ratchet --list   # also list every file below the threshold, worst first
npx code-ratchet --format json     # one JSON document, for other tools
npx code-ratchet --format github   # GitHub Actions annotations on the PR diff, then the text report
```

The exit code is 0 when no file got worse, 1 when a file got worse or a new file is below the threshold, and 2 when the tool cannot run: an unknown option, a missing base ref or an invalid config file.

Each failure names the file, its score, and each finding with its line, rule and penalty:

```text
src/engine.ts scores 8.4, down from 8.7 on main
  src/engine.ts:595  cognitive-complexity  decideApproval: cognitive complexity 46 (limit 15)  (−2.05)
```

The tool also prints a score for the whole codebase: the mean file score weighted by lines, the plain mean and the number of files at 10, with source and tests counted separately. Nothing fails on this figure. It is there so you can see progress.

### In CI

The comparison needs `main`'s history. In GitHub Actions, check out the full history:

```yaml
- uses: actions/checkout@v4
  with:
    fetch-depth: 0
- run: npx code-ratchet --format github
```

With `--format github`, each finding in a failing file also shows as an annotation on the pull request's changed lines.

### JSON output

`--format json` prints one document. `schemaVersion` changes only when a change could break a reader.

```json
{
  "schemaVersion": 1,
  "passed": false,
  "base": "origin/main",
  "mergeBase": "4f2c1e…",
  "threshold": 10,
  "files": [
    {
      "path": "src/engine.ts",
      "score": 8.4,
      "baseScore": 8.7,
      "passed": false,
      "problem": "scores 8.4, down from 8.7 on main",
      "findings": [{ "rule": "cognitive-complexity", "line": 595, "message": "…", "penalty": 2.05 }]
    }
  ],
  "below": [{ "path": "src/engine.ts", "score": 8.4 }],
  "codebase": { "source": { "files": 120, "weighted": 9.8, "mean": 9.9, "atTen": 117 }, "tests": { "…": "…" } }
}
```

`files` holds every changed file that was scored. `baseScore` is `null` for a new file. `below` holds every scored file in the repo below the threshold, worst first. With `--list`, `codebaseAtBase` holds the codebase figures at the merge base.

### As a library

The package also exports the scorer, for editor extensions and other tools:

```ts
import { DEFAULT_CONFIG, scoreSource, type RepoPath } from "code-ratchet";

const result = scoreSource({ path: "src/a.ts" as RepoPath, text }, DEFAULT_CONFIG.files);
// result: { score: 9.6, findings: [{ rule, line, message, penalty }] }, or undefined for a generated file
```

It also exports `runRatchet`, `loadConfig`, `parseConfig`, `checkChanges`, `formatReport`, `toJson` and their types. Anything else is internal.

### Configure

Every setting is optional. Put the ones you want to change in a `code-ratchet.config.json` file at the repo root:

```json
{
  "roots": ["apps", "packages", "scripts"],
  "source": "\\.(ts|tsx|mjs)$",
  "test": "(^|/)(test|e2e)/|\\.(test|spec)\\.[a-z]+$",
  "threshold": 10,
  "base": "origin/main"
}
```

| Setting | Default | Meaning |
|---|---|---|
| `roots` | `["."]`: the whole repo | Folders to score, relative to the repo root. Only files that git tracks, or untracked files that git does not ignore, are scored. |
| `source` | `.ts .tsx .mts .cts .js .jsx .mjs .cjs` | A regular expression for the files to score. `.d.ts` files are never scored. |
| `test` | `test/`, `tests/`, `e2e/`, `__tests__/`, `*.test.*`, `*.spec.*` | A regular expression for the files that count as tests. Some rules apply only to tests, and duplicate search is less strict in tests. |
| `threshold` | `10` | The score a new file must reach, from 1 to 10. |
| `base` | `origin/main` | The ref to compare with. The `RATCHET_BASE` environment variable overrides it. |

If the file has an unknown key, an invalid pattern or broken JSON, the tool stops with exit code 2.

A file that has an `@generated` comment in its first five lines is not scored.

## How a file is scored

A file starts at 10. Each rule that fires adds a penalty, and the score is `1 + 9·e^(−total/12)`. Small penalties come off almost one for one. A very bad file approaches 1 but never reaches it, so it still shows progress as you improve it. Only a file with no findings scores 10.

| Rule | Fires when |
|---|---|
| cognitive-complexity | a function's cognitive complexity is over 15 |
| cyclomatic-complexity | a function's cyclomatic complexity is 9 or more. A named function includes the closures inside it. `throw` and each `?.` chain add a path; `??` does not. |
| long-function | a function is over 50 lines (heavier over 80), or a named function spans over 70 lines including its nested functions |
| nesting-depth | control structures are nested more than 3 deep |
| too-many-parameters | a function has more than 4 parameters |
| nested-blocks | one function has two or more separate blocks nested two deep |
| compound-condition | a branch condition has 2 or more `&&`, `\|\|` or `??` |
| string-parameters | over half of a file's parameters are typed `string`, and there are at least 6 of them |
| primitive-parameters | over 40% of a file's typed parameters are a bare `string`, `number`, `boolean` or `bigint`, and there are at least 4 of them |
| file-complexity | a file's functions have over 25 branches in total, with a mean cyclomatic complexity of 4 or more |
| long-file | a file is over 400 lines |
| function-count | a file has over 30 named functions |
| hub-function | a function is over 50 lines, has cognitive complexity over 15, is nested 3 or more deep, and is used by 2 or more other functions in the file |
| hub-file | a file is over 400 lines, has over 15 named functions, and has at least one hub function |
| unrelated-groups | a module's functions form more than one group that shares no names or state (LCOM4 over 1) |
| duplicate-code | a function or a run of statements repeats earlier code in the file once names and literal values are blanked out, or a function has the same outline and size as an earlier one |
| long-assertion-run | tests only: a run of over 6 consecutive `expect` statements |
| repeated-assertions | tests only: a run of 3 or more `expect` statements repeats an earlier run with only literal values changed |

The rule limits are fixed. They define what a score means, so they are not configurable.

## Develop

```sh
pnpm install
pnpm check   # lint, typecheck, tests, build, then run the built CLI on this repo
```

`pnpm ratchet` runs the CLI from source. See [CONTRIBUTING.md](CONTRIBUTING.md) for pull request titles and releases.

## Licence

MIT

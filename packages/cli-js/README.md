# code-ratchet

`code-ratchet` scores each JavaScript and TypeScript file in a git repo from 1 to 10. A file with no findings scores 10. In CI, it fails when a change makes a file score lower than it did on `main`, or adds a file that scores below 10.

You don't keep a baseline file: each change is compared with the commit where its branch left `main`. So scores can only go up, and you can fix the files below 10 one at a time.

On a pull request, `--format github` puts each finding on the diff, at its line:

![A GitHub pull request's Files changed tab: a check failure annotation on line 20 of src/badge.ts reads "nesting-depth (−0.40): colourFor: nested 4 deep (limit 3)", above four nested if statements](https://raw.githubusercontent.com/johanpearson/code-ratchet/main/docs/images/github-annotation.png)

The [VS Code extension](https://github.com/johanpearson/code-ratchet/blob/main/packages/vscode/README.md) shows the same findings while you edit, at their lines, with the file's score in the status bar.

![VS Code with the code-ratchet extension: the Overview shows the codebase score, 9.72, in a red ring, 0.06 below main, with its trend and how the files score; the Files list shows a file that got worse; a function's nesting finding shows in a hover; and the status bar shows the codebase score and the file's score, 9.7, down from 10 on main](https://raw.githubusercontent.com/johanpearson/code-ratchet/main/docs/images/vscode.png)

C# has its own version, the [.NET tool](https://www.nuget.org/packages/code-ratchet), with the same options, config file and output.

## Install

```sh
npm install --save-dev --save-exact code-ratchet
```

Pin the exact version, because a new version can change scores.

## Use

```sh
npx code-ratchet                   # check the files changed since the branch left origin/main
npx code-ratchet --list            # also list every file below 10, worst first
npx code-ratchet --format json     # the same results as JSON, for other tools
npx code-ratchet --format github   # GitHub Actions annotations on the pull request diff
npx code-ratchet --file src/a.ts   # score just these files against the base, changed or not
```

A failing file is reported with each finding's line and rule:

```text
src/engine.ts scores 8.4, down from 8.7 on main
  src/engine.ts:595  cognitive-complexity  decideApproval: cognitive complexity 46 (limit 15)  (−2.05)
```

The JSON output follows `schema/output.schema.json`, which ships in the package. A change that could break a reader bumps its `schemaVersion`.

It exits with:
- **0** when no file got worse
- **1** when a file got worse, or a new file is below 10
- **2** when it can't run: an unknown option, a missing base ref, or an invalid config file

The findings cover long or complex functions, deep nesting, long parameter lists, large files, duplicated code, and long or repeated runs of assertions in tests. The [rules table](https://github.com/johanpearson/code-ratchet#rules) lists each rule's id.

## Configure

Every setting is optional. Put the ones you want to change in a `code-ratchet.config.json` file at the repo root:

```json
{
  "roots": ["src", "scripts"],
  "exclude": ["src/legacy/**", "**/*.stories.tsx"],
  "threshold": 10,
  "base": "origin/main"
}
```

| Setting | Default |
|---|---|
| `roots`: folders to score | the whole repo (the files git tracks) |
| `source`: a regular expression for the files to score | `.ts .tsx .mts .cts .js .jsx .mjs .cjs`; `.d.ts` files are never scored |
| `test`: a regular expression for the files that count as tests | `test/`, `tests/`, `e2e/`, `__tests__/`, `*.test.*`, `*.spec.*` |
| `exclude`: glob patterns for files to leave out, with `**`, `*` and `?` | none |
| `rules`: [rules to turn off](https://github.com/johanpearson/code-ratchet#turn-rules-off), such as `{ "primitive-parameters": "off" }` or `{ "duplicate-code": { "tests": "off" } }` | every rule on |
| `threshold`: the score a new file must reach | `10` |
| `base`: the ref to compare with (`RATCHET_BASE` overrides it) | `origin/main` |

Files with an `@generated` comment in their first five lines are skipped, and so are installed packages and files that git ignores.

To accept a finding, put a comment with the rule id and a reason right above the function. The finding then costs nothing, but stays in the output with its reason:

```ts
// code-ratchet-ignore long-function: a lookup table generated from the spec, see #123
export function mapAll(...) { ... }
```

`code-ratchet-ignore-file <rule>: <reason>` accepts a rule for the whole file. See [Leave files out](https://github.com/johanpearson/code-ratchet#leave-files-out) and [Accept a finding](https://github.com/johanpearson/code-ratchet#accept-a-finding) for the details.

## In CI

The check needs `main`'s history, so check out with `fetch-depth: 0`. Install your dependencies first, so `npx` runs the version pinned in your `package.json`:

```yaml
- uses: actions/checkout@v7
  with:
    fetch-depth: 0
- uses: actions/setup-node@v7
  with:
    node-version: 24
- run: npm ci
- run: npx code-ratchet --format github
```

### Badge

`--format badge` prints a [shields.io endpoint badge](https://shields.io/badges/endpoint-badge) for the codebase score: the source files' score, weighted by lines. Publish it from CI on each push to `main`. This job keeps it in a `badges` branch that holds just that file:

```yaml
badge:
  if: github.ref == 'refs/heads/main'
  runs-on: ubuntu-latest
  permissions:
    contents: write
  steps:
    - uses: actions/checkout@v7
      with:
        fetch-depth: 0
    - uses: actions/setup-node@v7
      with:
        node-version: 24
    - run: npm ci
    - run: npx code-ratchet --format badge > "$RUNNER_TEMP/code-ratchet.json"
    - run: |
        git switch --orphan badges
        cp "$RUNNER_TEMP/code-ratchet.json" .
        git add code-ratchet.json
        git -c user.name="github-actions[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" commit -m "Update badge"
        git push --force origin badges
```

Then add the badge to your README, with your own owner and repo:

```markdown
![code-ratchet](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/OWNER/REPO/badges/code-ratchet.json)
```

The badge is green from 9.5, yellow-green from 9, yellow from 8, orange from 7, and red below that. It shows `10` only when every source file scores 10.

## As a library

```ts
import { DEFAULT_CONFIG, scoreSource, type RepoPath } from "code-ratchet";

const result = scoreSource({ path: "src/a.ts" as RepoPath, text }, DEFAULT_CONFIG.files);
// { score: 9.6, findings: [{ rule, line, message, penalty }] }
```

## In VS Code

The [code-ratchet extension](https://github.com/johanpearson/code-ratchet/blob/main/packages/vscode/README.md) scores each file when you open it and when it changes on disk, and runs the project's own installed `code-ratchet`. Download `code-ratchet.vsix` from a [release](https://github.com/johanpearson/code-ratchet/releases) and install it with **Extensions → … → Install from VSIX…**.

Without the extension, a task can put all findings in the Problems panel. Add this task to `.vscode/tasks.json`, then run it with **Terminal → Run Task… → code-ratchet**.

```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "code-ratchet",
      "type": "shell",
      "command": "npx code-ratchet --list",
      "group": "test",
      "presentation": { "reveal": "silent", "clear": true },
      "problemMatcher": {
        "owner": "code-ratchet",
        "source": "code-ratchet",
        "severity": "warning",
        "fileLocation": ["relative", "${workspaceFolder}"],
        "pattern": {
          "regexp": "^\\s+(\\S.*?):(\\d+)\\s{2}([a-z-]+)\\s{2}(.*)$",
          "file": 1,
          "line": 2,
          "code": 3,
          "message": 4
        }
      }
    }
  ]
}
```

It shows the findings in files that got worse, or in new files below 10. The workspace folder must be the repo root.

## Licence

MIT

# code-ratchet

[![code-ratchet](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjohanpearson%2Fcode-ratchet%2Fbadges%2Fcode-ratchet.json)](https://github.com/johanpearson/code-ratchet)

`code-ratchet` scores each file in a git repo from 1 to 10. A file with no findings scores 10. In CI, it fails when a change makes a file score lower than it did on `main`, or adds a file that scores below 10.

You don't keep a baseline file: each change is compared with the commit where its branch left `main`. So scores can only go up, and you can fix the files below 10 one at a time.

On a pull request, each finding is shown on the diff, at its line:

![A GitHub pull request's Files changed tab: a check failure annotation on line 20 of src/badge.ts reads "nesting-depth (−0.40): colourFor: nested 4 deep (limit 3)", above four nested if statements](docs/images/github-annotation.png)

In VS Code, the extension shows the same findings while you edit, with the file's and the codebase's scores:

![VS Code with the code-ratchet extension on a C# project: the Overview shows the codebase score, 9.68, in a red ring, 0.06 below main, with its trend and how the files score; the Files list shows Invoice.cs, which got worse, with its two findings; a hover on the Total method shows them; and the status bar shows the file's score, 9.67, down from 10 on main](docs/images/vscode-csharp.png)

## Get it

| For | Install | Read |
|---|---|---|
| JavaScript and TypeScript | `npm install --save-dev --save-exact code-ratchet` | [the npm package](packages/cli-js/README.md) |
| C# | `dotnet tool install code-ratchet` | [the .NET tool](packages/cli-dotnet/README.md) |
| VS Code | `code-ratchet.vsix` from a [release](https://github.com/johanpearson/code-ratchet/releases) | [the extension](packages/vscode/README.md) |

The npm package and the .NET tool take the same options, read the same config file, exit with the same codes and print the same JSON. One release versions all three together. Pin the exact version, because a new version can change scores.

## Use

```sh
npx code-ratchet                   # or: dotnet code-ratchet
```

| Option | What it does |
|---|---|
| none | Check the files changed since the branch left `origin/main` |
| `--list` | Also list every file below 10, worst first, and the codebase figures at the base |
| `--format json` | The same results as JSON, for other tools |
| `--format github` | GitHub Actions annotations on the pull request diff |
| `--format badge` | A [shields.io endpoint badge](https://shields.io/badges/endpoint-badge) for the codebase score |
| `--file <path>` | Score just these files against the base, changed or not |

A failing file is reported with each finding's line and rule:

```text
src/engine.ts scores 8.4, down from 8.7 on main
  src/engine.ts:595  cognitive-complexity  decideApproval: cognitive complexity 46 (limit 15)  (−2.05)
```

It exits with:
- **0** when no file got worse
- **1** when a file got worse, or a new file is below 10
- **2** when it can't run: an unknown option, a missing base ref, or an invalid config file

It also prints the codebase score: the source files' scores weighted by lines, and the tests' apart. It is for watching progress; the check is per file.

## Configure

Every setting is optional. Put the ones you want to change in a `code-ratchet.config.json` file at the repo root:

```json
{
  "roots": ["src"],
  "exclude": ["src/legacy/**", "**/Migrations/**"],
  "threshold": 10,
  "base": "origin/main"
}
```

| Setting | Default |
|---|---|
| `roots`: folders to score | the whole repo (the files git tracks) |
| `source`: a regular expression for the files to score | the language's files: [npm](packages/cli-js/README.md#configure), [.NET](packages/cli-dotnet/README.md#configure) |
| `test`: a regular expression for the files that count as tests | the language's test folders and names |
| `exclude`: glob patterns for files to leave out | none |
| `rules`: rules to turn off | every rule on |
| `threshold`: the score a new file must reach | `10` |
| `base`: the ref to compare with (`RATCHET_BASE` overrides it) | `origin/main` |

Files that git ignores, installed packages and generated files are never scored.

### Leave files out

`exclude` takes glob patterns, matched against paths from the repo root. An excluded file is not scored anywhere: not in CI, not in `--list` or the codebase score, and not in the editor.

| Pattern | Matches |
|---|---|
| `**` | any number of folders, as a whole path segment |
| `*` | any characters except `/` |
| `?` | one character except `/` |

A pattern matches a whole path, or a folder and everything in it, so `src/legacy`, `src/legacy/` and `src/legacy/**` mean the same, and a leading `./` is the repo root. Patterns are case-sensitive.

A file moved out of an excluded folder counts as new, so it must reach the threshold. `[…]`, `{…}` and `!` are not supported, and a config that uses them fails with exit code 2.

### Turn rules off

When a team disagrees with a rule across the board, turn it off in `rules`, everywhere or for one kind of file:

```json
{
  "rules": {
    "primitive-parameters": "off",
    "duplicate-code": { "tests": "off" },
    "long-function": { "source": "off" }
  }
}
```

A rule that is off reports nothing, and is off at the base too, so turning one off never fails the check. A rule id that doesn't exist fails with exit code 2. Limits can't be changed, so scores mean the same in every project. For a single finding you accept, use a comment instead.

### Accept a finding

When a finding is right but you accept it, say so in the code, with a reason. Put the comment right above the function: only blank lines, other comments, attributes and decorators may come between. A doc comment (`///` or `/** … */`) works too.

```ts
// code-ratchet-ignore long-function: a lookup table generated from the spec, see #123
export function mapAll(...) { ... }
```

```csharp
// code-ratchet-ignore too-many-parameters: DI constructor
public CartService(...)
```

The comment covers that function's own findings, not those of functions nested in it, such as the tests inside a `describe` callback. A comment can name several rules: `code-ratchet-ignore nesting-depth, nested-blocks: why`.

To accept a rule for the whole file, use `code-ratchet-ignore-file`, best at the top of the file. Rules about the whole file (`long-file`, `function-count`, `file-complexity`, `hub-file`, `unrelated-groups`, `string-parameters` and `primitive-parameters`) can only be accepted this way.

A suppressed finding costs no points, but it doesn't disappear: it stays in the JSON output with `"suppressed": true` and its reason, the editor shows it as a hint, and the codebase figures count it, as in `(4 finding(s) suppressed)`. A comment without a rule id or a reason, with a rule id that doesn't exist, naming a rule about the whole file without `-file`, or with no function right below it is itself an `invalid-suppression` finding.

### Rules

These are the rule ids, for `code-ratchet-ignore` and in the output. Each finding's message gives the limit it passed.

| Rule | Finds |
|---|---|
| `long-function` | a function with too many lines |
| `cognitive-complexity` | a function that is hard to follow: branches, weighted by how deep they are |
| `cyclomatic-complexity` | a function with too many paths through it |
| `nesting-depth` | control structures nested too deep |
| `nested-blocks` | several separate blocks in one function that each nest deeply |
| `too-many-parameters` | a function with too many parameters |
| `compound-condition` | a condition with too many `&&`, `\|\|` or `??` |
| `string-parameters` | a file whose functions mostly take strings |
| `primitive-parameters` | a file whose functions mostly take built-in types instead of its own |
| `duplicate-code` | a function or block that repeats another with only names or values changed |
| `long-file` | a file with too many lines |
| `function-count` | a file with too many functions |
| `file-complexity` | a file with many branches spread over its functions |
| `hub-function` | a long, complex, deeply nested function that other functions depend on |
| `hub-file` | a large file built around a hub function |
| `unrelated-groups` | a file or class whose functions fall into unrelated groups |
| `long-assertion-run` | in tests, a long run of assertions in a row |
| `repeated-assertions` | in tests, a run of assertions that repeats another with only values changed |
| `invalid-suppression` | a `code-ratchet-ignore` comment that can't be used |

Limits are tuned per language, so the same rule may allow a longer C# method than a JavaScript function.

## In CI

The check needs `main`'s history, so check out with `fetch-depth: 0`. Then, on GitHub Actions:

```yaml
- uses: actions/checkout@v7
  with:
    fetch-depth: 0
- run: npm ci && npx code-ratchet --format github          # or, for C#:
- run: dotnet tool restore && dotnet code-ratchet --format github
```

Each package's README has the full job, and a job that publishes the codebase score as a badge.

## JSON output

`--format json` prints what [`schema/output.schema.json`](schema/output.schema.json) describes, whatever the language. It ships in both packages. A change that could break a reader bumps its `schemaVersion`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

MIT

# code-ratchet for VS Code

Shows [code-ratchet](https://github.com/johanpearson/code-ratchet) findings in the editor while you work, for JavaScript, TypeScript and C#.

![VS Code with the code-ratchet extension: the Overview shows the codebase score, 9.72, in a red ring, 0.06 below main, with its trend and how the files score; the Files list shows a file that got worse; a function's nesting finding shows in a hover; and the status bar shows the codebase score and the file's score, 9.7, down from 10 on main](https://raw.githubusercontent.com/johanpearson/code-ratchet/main/docs/images/vscode.png)

- Each finding is shown at its line. Files that got worse than on the base, or new files below 10, get warnings. Other files below 10 get information markers. A finding the project accepted with a `code-ratchet-ignore` comment is a hint, with its reason.
- The status bar shows the codebase score, with an arrow when it is lower or higher than on the base, and the open file's score, with its score on the base when that is different. Click the codebase score to open the Overview, and the file's score to open the Problems panel.
- A file is scored when you open it and each time you save it.
- The code-ratchet icon in the activity bar opens two views. **Overview** shows the codebase score as a ring, how it compares with the base, its trend over the last runs, and how many files score 10, pass, or fall below the threshold. The ring pulses red when a file gets worse or the score falls, and green when it gets better.
- **Files** groups the files: **Got worse**, **Improved** (changed files that score higher than on the base), and **Below 10**, worst first. Expand a file to see its findings, and click one to go to its line. The icon counts the files that got worse.
- In the Explorer, files that got worse are marked ▼ in red and files that improved ▲ in green, and so are the folders that hold them.
- Files are rescored when they change on disk, whatever changed them: a save, a git checkout, or a tool run in the terminal. Build output that git ignores is skipped. A few seconds later the whole repo is scored again, so the codebase score catches up.

## Requirements

The project must have code-ratchet installed. The extension runs the project's own copy, so it scores with the same version and `code-ratchet.config.json` as CI.

- **JavaScript and TypeScript**: the npm package (`npm install --save-dev code-ratchet`), with `node` on the PATH.
- **C#**: the .NET tool in the repo's tool manifest (`dotnet tool install code-ratchet`), with `dotnet` on the PATH. The extension finds it through the nearest manifest, `dotnet-tools.json` or `.config/dotnet-tools.json`, as `dotnet` does.

A project with both gets both: each file is scored by its language's CLI, and the Overview and Files views show the whole repo, with one codebase score weighted by lines across both.

## Install

Download `code-ratchet.vsix` from a [release](https://github.com/johanpearson/code-ratchet/releases). Then, in VS Code, open the Extensions view, choose **…** → **Install from VSIX…**, and select the file.

## Settings

| Setting | Default | |
|---|---|---|
| `codeRatchet.runOnSave` | `true` | Score files when they are saved or change on disk |
| `codeRatchet.nodePath` | `node` | The Node.js executable |
| `codeRatchet.cliPath` | empty | Path to code-ratchet's `dist/cli.js`, for JavaScript and TypeScript; empty uses the project's `node_modules/code-ratchet`. C# files always use the .NET tool in the tool manifest, when there is one |
| `codeRatchet.dotnetPath` | `dotnet` | The dotnet executable, for the .NET tool |

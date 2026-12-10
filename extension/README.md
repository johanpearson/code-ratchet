# code-ratchet for VS Code

Shows [code-ratchet](https://github.com/johanpearson/code-ratchet) findings in the editor while you work.

![The sidebar lists the files below 10, a function's nesting finding shows in a hover, and the status bar shows the file's score](https://raw.githubusercontent.com/johanpearson/code-ratchet/main/docs/images/vscode.png)

- Each finding is shown at its line. Files that got worse than on the base, or new files below 10, get warnings. Other files below 10 get information markers.
- The status bar shows the file's score, and its score on the base when that is different. Click it to open the Problems panel.
- A file is scored when you open it and each time you save it.
- The code-ratchet icon in the activity bar opens the **Scores** view. It shows the codebase score next to its score on the base, then groups the files: **Got worse**, **Improved** (changed files that score higher than on the base), and **Below 10**, worst first. Expand a file to see its findings, and click one to go to its line. The icon counts the files that got worse.
- Files are rescored when they change on disk, whatever changed them: a save, a git checkout, or a tool run in the terminal. Build output that git ignores is skipped.

## Requirements

The project must have `code-ratchet` installed (`npm install --save-dev code-ratchet`), and `node` must be on the PATH. The extension runs the project's own copy, so it scores with the same version and `code-ratchet.config.json` as CI.

## Install

Download `code-ratchet.vsix` from a [release](https://github.com/johanpearson/code-ratchet/releases). Then, in VS Code, open the Extensions view, choose **…** → **Install from VSIX…**, and select the file.

## Settings

| Setting | Default | |
|---|---|---|
| `codeRatchet.runOnSave` | `true` | Score files when they are saved or change on disk |
| `codeRatchet.nodePath` | `node` | The Node.js executable |
| `codeRatchet.cliPath` | empty | Path to code-ratchet's `dist/cli.js`; empty uses the project's `node_modules/code-ratchet` |

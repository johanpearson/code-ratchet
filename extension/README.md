# code-ratchet for VS Code

Shows [code-ratchet](https://github.com/johanpearson/code-ratchet) findings in the editor while you work.

![The sidebar lists the files below 10, a function's nesting finding shows in a hover, and the status bar shows the file's score](https://raw.githubusercontent.com/johanpearson/code-ratchet/main/docs/images/vscode.png)

- Each finding is shown at its line. Files that got worse than on the base, or new files below 10, get warnings. Other files below 10 get information markers.
- The status bar shows the file's score, and its score on the base when that is different. Click it to open the Problems panel.
- A file is scored when you open it and each time you save it.
- The code-ratchet icon in the activity bar opens a list of the files below 10, worst first, with the files that got worse on top. Expand a file to see its findings, and click one to go to its line. The list shows the codebase score, and the icon counts the files that got worse. It refreshes after you save, or with the refresh button.

## Requirements

The project must have `code-ratchet` installed (`npm install --save-dev code-ratchet`), and `node` must be on the PATH. The extension runs the project's own copy, so it scores with the same version and `code-ratchet.config.json` as CI.

## Install

Download `code-ratchet.vsix` from a [release](https://github.com/johanpearson/code-ratchet/releases). Then, in VS Code, open the Extensions view, choose **…** → **Install from VSIX…**, and select the file.

## Settings

| Setting | Default | |
|---|---|---|
| `codeRatchet.runOnSave` | `true` | Score a file each time it is saved |
| `codeRatchet.nodePath` | `node` | The Node.js executable |
| `codeRatchet.cliPath` | empty | Path to code-ratchet's `dist/cli.js`; empty uses the project's `node_modules/code-ratchet` |

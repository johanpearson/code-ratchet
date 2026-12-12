// Notices JavaScript, TypeScript and C# files changing on disk, from any source: a save, a git
// checkout, a formatter run in the terminal, or another tool. A burst of changes comes as one call.
import * as vscode from "vscode";

export interface DiskChanges {
	/** Files created or changed, by absolute path. */
	changed: string[];
	/** A file was deleted, so the list must be rebuilt. */
	deleted: boolean;
}

const PATTERN = "**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,cs}";
/** Dependencies and build output: node_modules, and .NET's bin and obj. */
const SKIPPED = /[\\/](node_modules|\.git|bin|obj)[\\/]/;
/** Long enough to gather a checkout's changes, short enough to feel immediate after a save. */
const DELAY_MS = 300;

export function watchScoredFiles(onChanges: (changes: DiskChanges) => void): vscode.Disposable {
	const watcher = vscode.workspace.createFileSystemWatcher(PATTERN);
	const changed = new Set<string>();
	let deleted = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const flush = () => {
		const changes = { changed: [...changed], deleted };
		changed.clear();
		deleted = false;
		onChanges(changes);
	};
	const note = (uri: vscode.Uri, gone: boolean) => {
		if (SKIPPED.test(uri.fsPath)) return;
		if (gone) deleted = true;
		else changed.add(uri.fsPath);
		clearTimeout(timer);
		timer = setTimeout(flush, DELAY_MS);
	};
	return vscode.Disposable.from(
		watcher,
		watcher.onDidChange((uri) => note(uri, false)),
		watcher.onDidCreate((uri) => note(uri, false)),
		watcher.onDidDelete((uri) => note(uri, true)),
		{ dispose: () => clearTimeout(timer) },
	);
}

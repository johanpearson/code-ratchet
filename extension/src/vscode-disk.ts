// What to rescore when files change on disk: open files for their editors, closed ones for the
// sidebar, and the whole list when there are too many to patch or a file was deleted.
import * as vscode from "vscode";
import { ignoredPaths } from "./git.ts";
import { check, type RunnerSettings } from "./runner.ts";
import type { RatchetTree } from "./vscode-sidebar.ts";
import type { DiskChanges } from "./vscode-watch.ts";

/** More closed files than this changed at once (a checkout, say): rebuild the whole list. */
const MAX_PATCHED = 20;

export interface DiskHost {
	settings(): RunnerSettings;
	checkDocument(document: vscode.TextDocument): Promise<void>;
	report(error: unknown): void;
	tree: RatchetTree;
}

/** The changed paths git doesn't ignore, so build output doesn't count. */
async function relevantPaths(folder: string, changes: DiskChanges): Promise<Set<string>> {
	const ignored = await ignoredPaths({ cwd: folder, paths: changes.changed });
	return new Set(changes.changed.filter((path) => !ignored.has(path)));
}

/** Takes the open documents out of `paths` and returns them. */
function takeOpen(paths: Set<string>): vscode.TextDocument[] {
	const open = vscode.workspace.textDocuments.filter((doc) => paths.has(doc.uri.fsPath));
	for (const document of open) paths.delete(document.uri.fsPath);
	return open;
}

async function rescoreClosed(host: DiskHost, folder: string, paths: Set<string>): Promise<void> {
	if (paths.size > MAX_PATCHED) return host.tree.refresh();
	if (paths.size === 0) return;
	const result = await check({ cwd: folder, files: [...paths] }, host.settings());
	host.tree.update(result.files);
}

export async function onDisk(host: DiskHost, changes: DiskChanges): Promise<void> {
	const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (!folder) return;
	try {
		const paths = await relevantPaths(folder, changes);
		await Promise.all(takeOpen(paths).map((document) => host.checkDocument(document)));
		if (changes.deleted) return host.tree.refresh();
		await rescoreClosed(host, folder, paths);
		// The codebase score needs every file's size, so only a whole-repo run updates it.
		host.tree.refreshSoon();
	} catch (error) {
		host.report(error);
	}
}

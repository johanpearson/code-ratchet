// Marks in the Explorer: the files that got worse in red, those that improved in green, and the
// folders that hold them.
import { join } from "node:path";
import * as vscode from "vscode";
import type { CheckResult } from "./output.ts";
import { type GroupKind, sidebarView } from "./sidebar.ts";

const MARKS: Partial<Record<GroupKind, { badge: string; color: string }>> = {
	worse: { badge: "▼", color: "list.errorForeground" },
	improved: { badge: "▲", color: "charts.green" },
};

function decorations(root: string, result: CheckResult): Map<string, vscode.FileDecoration> {
	const marks = new Map<string, vscode.FileDecoration>();
	for (const group of sidebarView(result).groups) {
		const mark = MARKS[group.kind];
		if (!mark) continue;
		for (const { file, item } of group.files) {
			const tooltip = `code-ratchet: ${item.description}`;
			const decoration = new vscode.FileDecoration(
				mark.badge,
				tooltip,
				new vscode.ThemeColor(mark.color),
			);
			decoration.propagate = true;
			marks.set(vscode.Uri.file(join(root, file.path)).toString(), decoration);
		}
	}
	return marks;
}

export class ScoreMarks implements vscode.FileDecorationProvider {
	private marks = new Map<string, vscode.FileDecoration>();
	private readonly changed = new vscode.EventEmitter<undefined>();
	readonly onDidChangeFileDecorations = this.changed.event;

	provideFileDecoration(uri: vscode.Uri): vscode.FileDecoration | undefined {
		return this.marks.get(uri.toString());
	}

	show(root: string, result: CheckResult): void {
		this.marks = decorations(root, result);
		this.changed.fire(undefined);
	}
}

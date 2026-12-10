// Puts a file's score in the status bar, using the text worked out in status.ts.
import * as vscode from "vscode";
import type { FileResult } from "./output.ts";
import { statusFor } from "./status.ts";

export interface Scored {
	file: FileResult;
	/** The ref the file was compared with, such as `origin/main`. */
	base: string;
}

/** Shows the score of `scored` in the status bar, or hides it when there is nothing to show. */
export function applyStatus(item: vscode.StatusBarItem, scored: Scored | undefined): void {
	if (!scored) {
		item.hide();
		return;
	}
	const spec = statusFor(scored.file, scored);
	item.text = spec.text;
	item.tooltip = spec.tooltip;
	item.backgroundColor = spec.failing
		? new vscode.ThemeColor("statusBarItem.warningBackground")
		: undefined;
	item.show();
}

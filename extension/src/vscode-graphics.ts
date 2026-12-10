// Everything drawn from the whole-repo list besides the file list itself: the Overview panel, the
// codebase score in the status bar and the marks in the Explorer. Each list updates all three.
import * as vscode from "vscode";
import { type Overview, overview } from "./overview.ts";
import { codebaseStatusFor } from "./status.ts";
import { withScore } from "./trend.ts";
import { ScoreMarks } from "./vscode-marks.ts";
import { OverviewPanel } from "./vscode-overview.ts";
import type { Listing, RatchetTree } from "./vscode-sidebar.ts";

const TREND_KEY = "codeRatchet.trend";

function codebaseItem(): vscode.StatusBarItem {
	// Right of the file's score, which has priority 100.
	const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 101);
	item.name = "code-ratchet codebase score";
	item.command = "codeRatchet.overview.focus";
	return item;
}

function applyCodebase(item: vscode.StatusBarItem, figures: Overview | null): void {
	if (!figures) {
		item.hide();
		return;
	}
	const spec = codebaseStatusFor(figures);
	item.text = spec.text;
	item.tooltip = spec.tooltip;
	item.show();
}

/** The trend with this list's score in it, kept per workspace across sessions. */
function trendWith(state: vscode.Memento, listing: Listing): number[] {
	const trend = state.get<number[]>(TREND_KEY, []);
	const { codebase } = listing.result;
	if (codebase === null) return trend;
	const next = withScore(trend, codebase);
	void state.update(TREND_KEY, next);
	return next;
}

/** Adds the panel, the status bar item and the marks, and scores the repo to fill them. */
export function registerGraphics(context: vscode.ExtensionContext, tree: RatchetTree): void {
	const panel = new OverviewPanel(context.extensionUri);
	const item = codebaseItem();
	const marks = new ScoreMarks();
	context.subscriptions.push(
		item,
		vscode.window.registerWebviewViewProvider("codeRatchet.overview", panel),
		vscode.window.registerFileDecorationProvider(marks),
		tree.onDidChangeListing((listing) => {
			const figures = overview(listing.result, trendWith(context.workspaceState, listing));
			panel.show(figures);
			applyCodebase(item, figures);
			marks.show(listing.root, listing.result);
		}),
	);
	tree.refresh();
}

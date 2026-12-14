// The VS Code side: when a JavaScript or TypeScript file is opened or changes on disk, score it
// with the project's code-ratchet, show its findings and score, and update the sidebar. The
// decisions live in diagnostics.ts, status.ts and sidebar.ts.
import { dirname } from "node:path";
import * as vscode from "vscode";
import type { CheckResult } from "./output.ts";
import { check, NotInstalledError, type RunnerSettings } from "./runner.ts";
import { isSkipped } from "./skipped.ts";
import { applyStatus, type Scored } from "./status-bar.ts";
import { toDiagnostics } from "./vscode-diagnostics.ts";
import { onDisk } from "./vscode-disk.ts";
import { registerGraphics } from "./vscode-graphics.ts";
import { type RatchetTree, registerSidebar, SCORED_LANGUAGES } from "./vscode-sidebar.ts";
import { watchScoredFiles } from "./vscode-watch.ts";

interface State {
	diagnostics: vscode.DiagnosticCollection;
	status: vscode.StatusBarItem;
	output: vscode.OutputChannel;
	/** The last result per file, so switching editors updates the status bar without a run. */
	results: Map<string, Scored>;
	/** Show "not installed" once per session, not on every save. */
	warnedNotInstalled: boolean;
	tree?: RatchetTree;
}

function settings(): RunnerSettings {
	const config = vscode.workspace.getConfiguration("codeRatchet");
	return {
		node: config.get("nodePath", "node"),
		cli: config.get("cliPath", ""),
		dotnet: config.get("dotnetPath", "dotnet"),
	};
}

function cwdFor(document: vscode.TextDocument): string {
	return (
		vscode.workspace.getWorkspaceFolder(document.uri)?.uri.fsPath ?? dirname(document.uri.fsPath)
	);
}

function showStatus(state: State, document: vscode.TextDocument | undefined): void {
	applyStatus(state.status, document ? state.results.get(document.uri.toString()) : undefined);
}

function report(state: State, error: unknown): void {
	if (error instanceof NotInstalledError) {
		if (!state.warnedNotInstalled) void vscode.window.showWarningMessage(error.message);
		state.warnedNotInstalled = true;
		return;
	}
	state.output.appendLine(String(error instanceof Error ? error.message : error));
}

const isScoredDocument = (document: vscode.TextDocument) =>
	SCORED_LANGUAGES.has(document.languageId) &&
	document.uri.scheme === "file" &&
	!isSkipped(document.uri.fsPath);

/** Shows a document's result in its editor, the status bar and the sidebar. */
function apply(state: State, document: vscode.TextDocument, result: CheckResult): void {
	const key = document.uri.toString();
	const file = result.files[0];
	if (file) state.results.set(key, { file, base: result.base });
	else state.results.delete(key);
	state.tree?.update(result.files);
	state.diagnostics.set(document.uri, file ? toDiagnostics(document, file) : []);
}

async function checkDocument(state: State, document: vscode.TextDocument): Promise<void> {
	if (!isScoredDocument(document)) return;
	try {
		const files = [document.uri.fsPath];
		apply(state, document, await check({ cwd: cwdFor(document), files }, settings()));
	} catch (error) {
		report(state, error);
	}
	if (vscode.window.activeTextEditor?.document === document) showStatus(state, document);
}

const scoresOnChange = () =>
	vscode.workspace.getConfiguration("codeRatchet").get("runOnSave", true);

/** What activate returns; the e2e test reads the sidebar through it. */
export interface Api {
	listedPaths(): Promise<string[]>;
}

export function activate(context: vscode.ExtensionContext): Api {
	const state: State = {
		diagnostics: vscode.languages.createDiagnosticCollection("code-ratchet"),
		status: vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100),
		output: vscode.window.createOutputChannel("code-ratchet"),
		results: new Map(),
		warnedNotInstalled: false,
	};
	state.status.name = "code-ratchet score";
	state.status.command = "workbench.actions.view.problems";
	context.subscriptions.push(
		state.diagnostics,
		state.status,
		state.output,
		vscode.workspace.onDidOpenTextDocument((document) => checkDocument(state, document)),
		watchScoredFiles((changes) => {
			if (!scoresOnChange() || !state.tree) return;
			const { tree } = state;
			const host = {
				settings,
				tree,
				checkDocument: (document: vscode.TextDocument) => checkDocument(state, document),
				report: (error: unknown) => report(state, error),
			};
			void onDisk(host, changes);
		}),
		vscode.workspace.onDidCloseTextDocument((document) => {
			state.diagnostics.delete(document.uri);
			state.results.delete(document.uri.toString());
		}),
		vscode.window.onDidChangeActiveTextEditor((editor) => showStatus(state, editor?.document)),
		vscode.commands.registerCommand("codeRatchet.checkFile", () => {
			const document = vscode.window.activeTextEditor?.document;
			return document ? checkDocument(state, document) : undefined;
		}),
	);
	const tree = registerSidebar(context, {
		settings,
		log: (message) => state.output.appendLine(message),
		showOutput: () => state.output.show(),
	});
	state.tree = tree;
	registerGraphics(context, tree);
	for (const document of vscode.workspace.textDocuments) void checkDocument(state, document);
	return { listedPaths: () => tree.listedPaths() };
}

// The VS Code side: when a JavaScript or TypeScript file is opened or saved, score it with the
// project's code-ratchet and show its findings and score. The decisions live in
// diagnostics.ts and status.ts.
import { dirname } from "node:path";
import * as vscode from "vscode";
import { check, NotInstalledError, type RunnerSettings } from "./runner.ts";
import { applyStatus, type Scored } from "./status-bar.ts";
import { toDiagnostics } from "./vscode-diagnostics.ts";
import { registerSidebar, SCORED_LANGUAGES } from "./vscode-sidebar.ts";

interface State {
	diagnostics: vscode.DiagnosticCollection;
	status: vscode.StatusBarItem;
	output: vscode.OutputChannel;
	/** The last result per file, so switching editors updates the status bar without a run. */
	results: Map<string, Scored>;
	/** Show "not installed" once per session, not on every save. */
	warnedNotInstalled: boolean;
}

function settings(): RunnerSettings {
	const config = vscode.workspace.getConfiguration("codeRatchet");
	return { node: config.get("nodePath", "node"), cli: config.get("cliPath", "") };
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

async function checkDocument(state: State, document: vscode.TextDocument): Promise<void> {
	if (!SCORED_LANGUAGES.has(document.languageId) || document.uri.scheme !== "file") return;
	const key = document.uri.toString();
	try {
		const result = await check({ cwd: cwdFor(document), files: [document.uri.fsPath] }, settings());
		const file = result.files[0];
		if (file) state.results.set(key, { file, base: result.base });
		else state.results.delete(key);
		state.diagnostics.set(document.uri, file ? toDiagnostics(document, file) : []);
	} catch (error) {
		report(state, error);
	}
	if (vscode.window.activeTextEditor?.document === document) showStatus(state, document);
}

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
	const onSave = () => vscode.workspace.getConfiguration("codeRatchet").get("runOnSave", true);
	context.subscriptions.push(
		state.diagnostics,
		state.status,
		state.output,
		vscode.workspace.onDidOpenTextDocument((document) => checkDocument(state, document)),
		vscode.workspace.onDidSaveTextDocument(
			(document) => onSave() && checkDocument(state, document),
		),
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
	for (const document of vscode.workspace.textDocuments) void checkDocument(state, document);
	const tree = registerSidebar(context, {
		settings,
		log: (message) => state.output.appendLine(message),
		showOutput: () => state.output.show(),
	});
	return { listedPaths: () => tree.listedPaths() };
}

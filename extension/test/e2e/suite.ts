// Runs inside VS Code: open a file that fails the ratchet and wait for the extension's warning.
import { join } from "node:path";
import * as vscode from "vscode";
import type { Api } from "../../src/extension.ts";

async function waitFor<T>(read: () => T | undefined, what: string): Promise<T> {
	for (let attempt = 0; attempt < 60; attempt++) {
		const value = read();
		if (value !== undefined) return value;
		await new Promise((done) => setTimeout(done, 500));
	}
	throw new Error(`Timed out waiting for ${what}`);
}

function workspaceFile(name: string): vscode.Uri {
	const folder = vscode.workspace.workspaceFolders?.[0];
	if (!folder) throw new Error("No workspace folder");
	return vscode.Uri.file(join(folder.uri.fsPath, name));
}

function ratchetDiagnostics(uri: vscode.Uri): vscode.Diagnostic[] | undefined {
	const found = vscode.languages.getDiagnostics(uri).filter((d) => d.source === "code-ratchet");
	return found.length ? found : undefined;
}

function expectTooManyParameters(diagnostic: vscode.Diagnostic | undefined): void {
	const expected = {
		code: "too-many-parameters",
		severity: vscode.DiagnosticSeverity.Warning,
		line: 0,
	};
	const actual = {
		code: diagnostic?.code,
		severity: diagnostic?.severity,
		line: diagnostic?.range.start.line,
	};
	if (JSON.stringify(actual) !== JSON.stringify(expected)) {
		throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
	}
}

/** The sidebar lists the failing file. */
async function expectListed(path: string): Promise<void> {
	const extension = vscode.extensions.getExtension<Api>("johanpearson.code-ratchet-vscode");
	const api = extension?.isActive ? extension.exports : await extension?.activate();
	const listed = await api?.listedPaths();
	if (!listed?.includes(path))
		throw new Error(`Expected the sidebar to list ${path}, got ${listed}`);
}

export async function run(): Promise<void> {
	const uri = workspaceFile("a.ts");
	await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri));
	const diagnostics = await waitFor(() => ratchetDiagnostics(uri), "code-ratchet diagnostics");
	expectTooManyParameters(diagnostics[0]);
	await expectListed("a.ts");
}

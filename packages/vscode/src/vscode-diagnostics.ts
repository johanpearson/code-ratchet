// Turns the findings worked out in diagnostics.ts into VS Code diagnostics.
import * as vscode from "vscode";
import { diagnosticsFor } from "./diagnostics.ts";
import type { FileResult } from "./output.ts";

const SEVERITY = {
	warning: vscode.DiagnosticSeverity.Warning,
	information: vscode.DiagnosticSeverity.Information,
	hint: vscode.DiagnosticSeverity.Hint,
} as const;

export function toDiagnostics(
	document: vscode.TextDocument,
	file: FileResult,
): vscode.Diagnostic[] {
	return diagnosticsFor(file).map((spec) => {
		const line = document.lineAt(Math.min(spec.line, document.lineCount - 1));
		const range = new vscode.Range(
			line.range.start.translate(0, line.firstNonWhitespaceCharacterIndex),
			line.range.end,
		);
		const diagnostic = new vscode.Diagnostic(range, spec.message, SEVERITY[spec.severity]);
		diagnostic.source = "code-ratchet";
		diagnostic.code = spec.code;
		return diagnostic;
	});
}

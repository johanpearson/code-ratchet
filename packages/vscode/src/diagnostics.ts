// Which findings an editor shows, and how loudly. No `vscode` import, so it is unit tested.
import type { FileResult } from "./output.ts";

export type Severity = "warning" | "information" | "hint";

export interface DiagnosticSpec {
	/** Zero-based, as editors count. */
	line: number;
	message: string;
	code: string;
	severity: Severity;
}

/**
 * A file that fails the ratchet shows its findings as warnings. A file that passes but is still
 * below 10 shows them as information: worth fixing, not blocking. A finding the project accepted
 * with a `code-ratchet-ignore` comment is a hint, with its reason, so the exception stays visible.
 */
export function diagnosticsFor(file: FileResult): DiagnosticSpec[] {
	const severity: Severity = file.passed ? "information" : "warning";
	return file.findings.map((finding) => ({
		line: Math.max(0, finding.line - 1),
		message: finding.suppressed
			? `${finding.message} (suppressed: ${finding.reason ?? "no reason given"})`
			: `${finding.message} (−${finding.penalty.toFixed(2)})`,
		code: finding.rule,
		severity: finding.suppressed ? "hint" : severity,
	}));
}

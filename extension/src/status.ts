// The status bar text for a scored file. No `vscode` import, so it is unit tested.
import type { CheckResult, FileResult } from "./output.ts";

export interface StatusSpec {
	text: string;
	tooltip: string;
	failing: boolean;
}

export const formatScore = (value: number): string => value.toFixed(2).replace(/\.?0+$/, "");

function label(file: FileResult, base: string): string {
	const icon = file.passed ? "$(pass)" : "$(warning)";
	const now = `${icon} ${formatScore(file.score)}`;
	if (file.baseScore === null || file.baseScore === file.score) return now;
	return `${now} (${formatScore(file.baseScore)} on ${base})`;
}

function tooltip(file: FileResult, base: string): string {
	const before =
		file.baseScore === null ? `New since ${base}` : `${formatScore(file.baseScore)} on ${base}`;
	const lines = [
		`code-ratchet: ${formatScore(file.score)} of 10`,
		before,
		...(file.problem ? [`Fails: ${file.problem}`] : []),
		`${file.findings.length} finding(s)`,
	];
	return lines.join("\n");
}

export function statusFor(file: FileResult, result: Pick<CheckResult, "base">): StatusSpec {
	return {
		text: label(file, result.base),
		tooltip: tooltip(file, result.base),
		failing: !file.passed,
	};
}

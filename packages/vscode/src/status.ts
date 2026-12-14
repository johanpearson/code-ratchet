// The status bar text for a scored file. No `vscode` import, so it is unit tested.
import type { CheckResult, FileResult } from "./output.ts";
import type { Overview } from "./overview.ts";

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

function findingCount({ findings }: FileResult): string {
	const suppressed = findings.filter((finding) => finding.suppressed).length;
	const scored = `${findings.length - suppressed} finding(s)`;
	return suppressed > 0 ? `${scored}, ${suppressed} suppressed` : scored;
}

function tooltip(file: FileResult, base: string): string {
	const before =
		file.baseScore === null ? `New since ${base}` : `${formatScore(file.baseScore)} on ${base}`;
	const lines = [
		`code-ratchet: ${formatScore(file.score)} of 10`,
		before,
		...(file.problem ? [`Fails: ${file.problem}`] : []),
		findingCount(file),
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

/** The codebase item beside the file's score: the score, and how it moved against the base. */
export function codebaseStatusFor(overview: Overview): StatusSpec {
	const arrow = { worse: " $(arrow-down)", better: " $(arrow-up)", same: "" }[overview.tone];
	const lines = [`code-ratchet: the codebase scores ${formatScore(overview.score)} of 10`];
	if (overview.change) lines.push(overview.change);
	lines.push(overview.summary);
	return {
		text: `$(graph) Codebase ${formatScore(overview.score)}${arrow}`,
		tooltip: lines.join("\n"),
		failing: false,
	};
}

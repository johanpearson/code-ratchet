// Applies a file's `code-ratchet-ignore` comments (suppress.ts) to its findings: marks the ones a
// comment accepts, which then cost nothing, and reports the comments that can't be used.
import type { Finding } from "./score.ts";
import type { Suppression, Suppressions } from "./suppress.ts";

/** A `code-ratchet-ignore` comment that cannot be used: it can't be suppressed itself. */
export const INVALID_SUPPRESSION = "invalid-suppression";

export interface RuleIds {
	/** Every rule a comment can name. */
	all: readonly string[];
	/** Those about the whole file, reported at its first line: only `-file` can accept them. */
	file: readonly string[];
}

const invalid = (line: number, problem: string): Finding => ({
	rule: INVALID_SUPPRESSION,
	line,
	penalty: 0.5,
	message: `code-ratchet-ignore ${problem}`,
});

export function applySuppressions(
	findings: Finding[],
	comments: Suppressions | undefined,
	ids: RuleIds,
): Finding[] {
	if (!comments) return findings;
	const problems = comments.invalid.map(({ line, problem }) => invalid(line, problem));
	const usable = comments.suppressions.filter((suppression) => {
		const problem = ruleProblem(suppression, ids);
		if (problem) problems.push(invalid(suppression.line, problem));
		return problem === undefined;
	});
	const marked = findings.map((finding) => {
		const covering = usable.find((s) => s.rules.includes(finding.rule) && covers(s, finding.line));
		return covering ? { ...finding, suppressed: true as const, reason: covering.reason } : finding;
	});
	return [...marked, ...problems];
}

/** Why a comment can't name its rules, or undefined when it can. */
function ruleProblem({ rules, wholeFile }: Suppression, ids: RuleIds): string | undefined {
	const unknown = rules.filter((rule) => !ids.all.includes(rule));
	if (unknown.length > 0) return `names an unknown rule: ${unknown.join(", ")}`;
	const fileRules = rules.filter((rule) => ids.file.includes(rule));
	if (wholeFile || fileRules.length === 0) return undefined;
	return `names a rule about the whole file: ${fileRules.join(", ")}; use code-ratchet-ignore-file`;
}

/** Whether `line` is the suppression's function's own, rather than a nested function's. */
function covers(suppression: Suppression, line: number): boolean {
	if (line < suppression.from || line > suppression.to) return false;
	return !suppression.except.some((fn) => line >= fn.line && line <= fn.end);
}

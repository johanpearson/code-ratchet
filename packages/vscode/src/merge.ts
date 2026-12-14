// Combines the results of two code-ratchet CLIs, such as the npm package for TypeScript and the
// .NET tool for C# in one repo, into one, as if a single CLI had scored every file. Nothing here
// imports `vscode`.
import type { CheckResult, FileCounts } from "./output.ts";

interface Weighted {
	score: number | null;
	lines: number | null;
}

/**
 * Scores weighted by their lines, as each CLI weighs its files. When a CLI doesn't report its
 * lines, an older version, each counts the same.
 */
function weighted(parts: Weighted[]): Weighted {
	const scored = parts.filter(
		(part): part is { score: number; lines: number | null } => part.score !== null,
	);
	if (scored.length === 0) return { score: null, lines: null };
	const byLines = scored.every((part) => part.lines !== null);
	const weight = (part: { lines: number | null }) => (byLines ? (part.lines ?? 0) : 1);
	const total = scored.reduce((sum, part) => sum + weight(part), 0);
	const sum = scored.reduce((acc, part) => acc + part.score * weight(part), 0);
	return { score: total === 0 ? 10 : sum / total, lines: byLines ? total : null };
}

function counts(results: CheckResult[]): FileCounts | null {
	const known = results.flatMap((result) => (result.counts ? [result.counts] : []));
	if (known.length === 0) return null;
	return {
		files: known.reduce((sum, c) => sum + c.files, 0),
		atTen: known.reduce((sum, c) => sum + c.atTen, 0),
	};
}

/** The results as one; the first one's base and threshold, as the CLIs read the same config. */
export function mergeResults([first, ...rest]: [CheckResult, ...CheckResult[]]): CheckResult {
	if (rest.length === 0) return first;
	const all = [first, ...rest];
	const now = weighted(all.map((r) => ({ score: r.codebase, lines: r.lines.now })));
	const base = weighted(all.map((r) => ({ score: r.codebaseOnBase, lines: r.lines.base })));
	return {
		base: first.base,
		threshold: first.threshold,
		files: all.flatMap((r) => r.files),
		below: all.flatMap((r) => r.below).sort((a, b) => a.score - b.score),
		codebase: now.score,
		codebaseOnBase: base.score,
		lines: { now: now.lines, base: base.lines },
		counts: counts(all),
	};
}

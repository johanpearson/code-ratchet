// What the Overview panel shows: the codebase score against the base, how the files score, and the
// score over the last runs. No `vscode` import, so it is unit tested.
import type { CheckResult } from "./output.ts";
import { sidebarView } from "./sidebar.ts";
import { formatScore } from "./status.ts";

/** How the codebase compares with the base. */
export type Tone = "worse" | "better" | "same";

export interface Bucket {
	label: string;
	count: number;
	/** "top" scores 10, "pass" meets the threshold, "below" does not. */
	kind: "top" | "pass" | "below";
}

export interface Overview {
	/** The codebase score, 1 to 10. */
	score: number;
	/** The score on the base, for the dashed line under the trend. */
	baseScore: number | null;
	tone: Tone;
	/** Such as "▼ 0.3 vs origin/main". */
	change: string;
	/** Such as "153 files · threshold 7". */
	summary: string;
	buckets: Bucket[];
	/** The codebase score at each of the last runs that changed it, oldest first. */
	trend: number[];
	/** The files that fail the ratchet. */
	failing: number;
}

/** Below this, a file is in the lowest bucket. */
const LOW = 5;

/** Two scores that print the same are the same. */
function toneOf(score: number, baseScore: number | null): Tone {
	if (baseScore === null || formatScore(score) === formatScore(baseScore)) return "same";
	return score < baseScore ? "worse" : "better";
}

function changeText(score: number, result: CheckResult): string {
	const { codebaseOnBase, base } = result;
	const tone = toneOf(score, codebaseOnBase);
	if (codebaseOnBase === null) return "";
	if (tone === "same") return `Same as ${base}`;
	const arrow = tone === "worse" ? "▼" : "▲";
	return `${arrow} ${formatScore(Math.abs(score - codebaseOnBase))} vs ${base}`;
}

/** Files at 10, the rest that pass, and the files below the threshold in two bands. */
export function buckets(result: CheckResult): Bucket[] {
	const { counts, below, threshold } = result;
	if (!counts) return [];
	const low = Math.min(LOW, threshold);
	const lowest = below.filter((file) => file.score < low).length;
	const t = formatScore(threshold);
	const all: (Bucket & { shown: boolean })[] = [
		{ label: "10", count: counts.atTen, kind: "top", shown: true },
		{
			label: `${t}–10`,
			count: Math.max(0, counts.files - counts.atTen - below.length),
			kind: "pass",
			shown: threshold < 10,
		},
		{ label: `${low}–${t}`, count: below.length - lowest, kind: "below", shown: low < threshold },
		{ label: `< ${low}`, count: lowest, kind: "below", shown: true },
	];
	return all
		.filter((bucket) => bucket.shown)
		.map(({ label, count, kind }) => ({ label, count, kind }));
}

/** The panel's figures, or null without a codebase score (a run with `--file`). */
export function overview(result: CheckResult, trend: readonly number[]): Overview | null {
	const { codebase: score, codebaseOnBase, counts, threshold } = result;
	if (score === null) return null;
	const files = counts ? `${counts.files} files · ` : "";
	return {
		score,
		baseScore: codebaseOnBase,
		tone: toneOf(score, codebaseOnBase),
		change: changeText(score, result),
		summary: `${files}threshold ${formatScore(threshold)}`,
		buckets: buckets(result),
		trend: [...trend],
		failing: sidebarView(result).badge,
	};
}

// What the sidebar shows: the files below the threshold, worst first, with the files that failed
// the ratchet on top. No `vscode` import, so it is unit tested.
import type { CheckResult, FileResult } from "./output.ts";
import { formatScore } from "./status.ts";

export interface SidebarFile {
	path: string;
	score: number;
	/** The score on the base; null for a new file, or a file that did not change. */
	baseScore: number | null;
	/** The file got worse than on the base, or is new and below the threshold. */
	failing: boolean;
	problem: string | null;
}

export interface ItemSpec {
	label: string;
	description: string;
	tooltip: string;
}

export interface SidebarView {
	files: { file: SidebarFile; item: ItemSpec }[];
	/** The line above the list: the codebase score and how many files are listed. */
	message: string;
	/** The count on the activity bar icon: the files that fail the ratchet. */
	badge: number;
}

function fromChanged(file: FileResult): SidebarFile {
	const { path, score, baseScore, passed, problem } = file;
	return { path, score, baseScore, failing: !passed, problem };
}

const byWorst = (a: SidebarFile, b: SidebarFile) =>
	Number(b.failing) - Number(a.failing) || a.score - b.score || a.path.localeCompare(b.path);

/**
 * Every file below the threshold, and every file that failed: a file can fail by dropping from 10
 * to 9.9 while the threshold is lower.
 */
function sidebarFiles(result: CheckResult): SidebarFile[] {
	const changed = new Map(result.files.map((file) => [file.path, fromChanged(file)]));
	const below = result.below.map(
		(file) => changed.get(file.path) ?? { ...file, baseScore: null, failing: false, problem: null },
	);
	const listed = new Set(below.map((file) => file.path));
	const failingElsewhere = [...changed.values()].filter((f) => f.failing && !listed.has(f.path));
	return [...below, ...failingElsewhere].sort(byWorst);
}

function scoreText(file: SidebarFile): string {
	const now = formatScore(file.score);
	return file.baseScore === null || file.baseScore === file.score
		? now
		: `${now}, was ${formatScore(file.baseScore)}`;
}

function fileItem(file: SidebarFile): ItemSpec {
	return {
		label: file.path,
		description: scoreText(file),
		tooltip: file.problem ?? `Scores ${formatScore(file.score)} of 10`,
	};
}

function viewMessage(result: CheckResult, files: SidebarFile[]): string {
	const codebase = result.codebase === null ? [] : [`Codebase ${formatScore(result.codebase)}`];
	const count = files.length === 1 ? "1 file" : `${files.length} files`;
	return [...codebase, `${count} below ${result.threshold}`].join(" · ");
}

export function sidebarView(result: CheckResult): SidebarView {
	const files = sidebarFiles(result);
	return {
		files: files.map((file) => ({ file, item: fileItem(file) })),
		message: viewMessage(result, files),
		badge: files.filter((file) => file.failing).length,
	};
}

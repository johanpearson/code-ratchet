// What the sidebar shows: the files that got worse, the files that improved, and the rest of the
// files below the threshold, worst first. No `vscode` import, so it is unit tested.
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

export type GroupKind = "worse" | "improved" | "below";

export interface SidebarGroup {
	kind: GroupKind;
	item: ItemSpec;
	files: { file: SidebarFile; item: ItemSpec }[];
}

export interface SidebarView {
	/** Only the groups that have files. */
	groups: SidebarGroup[];
	/** The line above the list, empty when the list speaks for itself. */
	message: string;
	/** The count on the activity bar icon: the files that fail the ratchet. */
	badge: number;
}

function fromChanged(file: FileResult): SidebarFile {
	const { path, score, baseScore, passed, problem } = file;
	return { path, score, baseScore, failing: !passed, problem };
}

const byWorst = (a: SidebarFile, b: SidebarFile) =>
	a.score - b.score || a.path.localeCompare(b.path);

const improved = (file: SidebarFile) =>
	!file.failing && file.baseScore !== null && file.score > file.baseScore;

/** Each file goes in one group: got worse, else improved, else below the threshold. */
function kindOf(file: SidebarFile): GroupKind {
	if (file.failing) return "worse";
	return improved(file) ? "improved" : "below";
}

/** The changed files that got worse or improved, and every file below the threshold. */
function sidebarFiles(result: CheckResult): SidebarFile[] {
	const changed = new Map(result.files.map((file) => [file.path, fromChanged(file)]));
	const below = result.below.map(
		(file) => changed.get(file.path) ?? { ...file, baseScore: null, failing: false, problem: null },
	);
	const listed = new Set(below.map((file) => file.path));
	const moved = [...changed.values()].filter(
		(file) => !listed.has(file.path) && (file.failing || improved(file)),
	);
	return [...below, ...moved].sort(byWorst);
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

const GROUP_LABELS: Record<GroupKind, (threshold: number) => string> = {
	worse: () => "Got worse",
	improved: () => "Improved",
	below: (threshold) => `Below ${threshold}`,
};

const GROUP_TIPS: Record<GroupKind, (base: string) => string> = {
	worse: (base) =>
		`Changed files that score lower than on ${base}, or new files below the threshold`,
	improved: (base) => `Changed files that score higher than on ${base}`,
	below: () => "The other files below the threshold, worst first",
};

function group(kind: GroupKind, files: SidebarFile[], result: CheckResult): SidebarGroup {
	return {
		kind,
		item: {
			label: GROUP_LABELS[kind](result.threshold),
			description: String(files.length),
			tooltip: GROUP_TIPS[kind](result.base),
		},
		files: files.map((file) => ({ file, item: fileItem(file) })),
	};
}

/**
 * The line above the list. The Overview panel shows the codebase score, so with a full list the
 * line only says when no file is listed; without one it counts the files below the threshold.
 */
function viewMessage(result: CheckResult, listed: number): string {
	const { counts, threshold } = result;
	if (!counts) return `${result.below.length} below ${threshold}`;
	return listed === 0 ? `All ${counts.files} files score ${formatScore(threshold)} or more` : "";
}

export function sidebarView(result: CheckResult): SidebarView {
	const files = sidebarFiles(result);
	const kinds: GroupKind[] = ["worse", "improved", "below"];
	const groups = kinds
		.map((kind) =>
			group(
				kind,
				files.filter((file) => kindOf(file) === kind),
				result,
			),
		)
		.filter((g) => g.files.length > 0);
	return {
		groups,
		message: viewMessage(result, files.length),
		badge: files.filter((file) => file.failing).length,
	};
}

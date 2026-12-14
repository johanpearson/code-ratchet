// Reads the CLI's JSON output. Nothing here imports `vscode`, so it is tested with unit tests.

export interface Finding {
	rule: string;
	line: number;
	message: string;
	penalty: number;
	/** Accepted with a `code-ratchet-ignore` comment: shown, but it costs nothing. */
	suppressed?: boolean;
	reason?: string;
}

export interface FileResult {
	path: string;
	score: number;
	baseScore: number | null;
	passed: boolean;
	problem: string | null;
	findings: Finding[];
}

/** A file below the threshold, from `--list`. */
export interface FileBelow {
	path: string;
	score: number;
}

export interface CheckResult {
	base: string;
	threshold: number;
	/** The changed files, or the files given with `--file`. */
	files: FileResult[];
	/** The files below the threshold, worst first. */
	below: FileBelow[];
	/** The source files' score weighted by lines; only with `--list` over the whole repo. */
	codebase: number | null;
	/** The same at the merge base; only with `--list`. */
	codebaseOnBase: number | null;
	/**
	 * The source lines behind `codebase` and `codebaseOnBase`, to combine the figures of two CLIs;
	 * null from a CLI that doesn't report them.
	 */
	lines: { now: number | null; base: number | null };
	/** How many files were scored, sources and tests; only with `--list`. */
	counts: FileCounts | null;
}

export interface FileCounts {
	files: number;
	/** The files that score 10. */
	atTen: number;
}

/** The CLI's output could not be read: a different version, or not code-ratchet at all. */
export class OutputError extends Error {
	override name = "OutputError";
}

type Shape = Record<string, "string" | "number">;

const FINDING: Shape = { rule: "string", line: "number", message: "string", penalty: "number" };
const FILE: Shape = { path: "string", score: "number" };

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

function hasShape(value: unknown, shape: Shape): value is Record<string, unknown> {
	if (!isObject(value)) return false;
	return Object.entries(shape).every(([key, type]) => typeof value[key] === type);
}

const BELOW: Shape = { path: "string", score: "number" };

const isFinding = (value: unknown): value is Finding => hasShape(value, FINDING);

const isScoreOrNull = (value: unknown) => value === null || typeof value === "number";

const allFindings = (value: unknown) => Array.isArray(value) && value.every(isFinding);

function isFileResult(value: unknown): value is FileResult {
	if (!hasShape(value, FILE)) return false;
	return isScoreOrNull(value.baseScore) && allFindings(value.findings);
}

const isBelow = (value: unknown): value is FileBelow => hasShape(value, BELOW);

/** A number from the source files' codebase figures: their score or their lines. */
function sourceFigure(codebase: unknown, key: "weighted" | "lines"): number | null {
	if (!isObject(codebase) || !isObject(codebase.source)) return null;
	const value = codebase.source[key];
	return typeof value === "number" ? value : null;
}

function countOf(part: unknown): FileCounts | null {
	if (!isObject(part)) return null;
	const { files, atTen } = part;
	return typeof files === "number" && typeof atTen === "number" ? { files, atTen } : null;
}

const NO_FILES: FileCounts = { files: 0, atTen: 0 };

/** Sources and tests together, as the sidebar lists both. */
function fileCounts(codebase: unknown): FileCounts | null {
	if (!isObject(codebase)) return null;
	const source = countOf(codebase.source);
	const tests = countOf(codebase.tests) ?? NO_FILES;
	if (!source) return null;
	return { files: source.files + tests.files, atTen: source.atTen + tests.atTen };
}

function parseJson(stdout: string): unknown {
	try {
		return JSON.parse(stdout);
	} catch {
		throw new OutputError("code-ratchet did not print JSON. Is it version 0.2.0 or later?");
	}
}

/** An absent array is empty; one with a malformed item is an error. */
function arrayOf<T>(value: unknown, isItem: (item: unknown) => item is T, what: string): T[] {
	const items: unknown[] = Array.isArray(value) ? value : [];
	if (!items.every(isItem)) throw new OutputError(`code-ratchet printed a malformed ${what}.`);
	return items;
}

const isVersionOne = (json: unknown): json is Record<string, unknown> =>
	isObject(json) && json.schemaVersion === 1;

/** Reads `code-ratchet --format json`. Throws OutputError when it is not that. */
export function parseOutput(stdout: string): CheckResult {
	const json = parseJson(stdout);
	if (!isVersionOne(json)) {
		throw new OutputError("code-ratchet printed JSON this extension does not understand.");
	}
	return {
		base: String(json.base),
		threshold: Number(json.threshold),
		files: arrayOf(json.files, isFileResult, "file"),
		below: arrayOf(json.below, isBelow, "list"),
		codebase: sourceFigure(json.codebase, "weighted"),
		codebaseOnBase: sourceFigure(json.codebaseAtBase, "weighted"),
		lines: {
			now: sourceFigure(json.codebase, "lines"),
			base: sourceFigure(json.codebaseAtBase, "lines"),
		},
		counts: fileCounts(json.codebase),
	};
}

// Reads the CLI's JSON output. Nothing here imports `vscode`, so it is tested with unit tests.

export interface Finding {
	rule: string;
	line: number;
	message: string;
	penalty: number;
}

export interface FileResult {
	path: string;
	score: number;
	baseScore: number | null;
	passed: boolean;
	problem: string | null;
	findings: Finding[];
}

export interface CheckResult {
	base: string;
	threshold: number;
	files: FileResult[];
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

const isFinding = (value: unknown): value is Finding => hasShape(value, FINDING);

const isScoreOrNull = (value: unknown) => value === null || typeof value === "number";

const allFindings = (value: unknown) => Array.isArray(value) && value.every(isFinding);

function isFileResult(value: unknown): value is FileResult {
	if (!hasShape(value, FILE)) return false;
	return isScoreOrNull(value.baseScore) && allFindings(value.findings);
}

function parseJson(stdout: string): unknown {
	try {
		return JSON.parse(stdout);
	} catch {
		throw new OutputError("code-ratchet did not print JSON. Is it version 0.2.0 or later?");
	}
}

const isVersionOne = (json: unknown): json is Record<string, unknown> =>
	isObject(json) && json.schemaVersion === 1;

/** Reads `code-ratchet --format json`. Throws OutputError when it is not that. */
export function parseOutput(stdout: string): CheckResult {
	const json = parseJson(stdout);
	if (!isVersionOne(json)) {
		throw new OutputError("code-ratchet printed JSON this extension does not understand.");
	}
	const files = Array.isArray(json.files) ? json.files : [];
	if (!files.every(isFileResult)) throw new OutputError("code-ratchet printed a malformed file.");
	return { base: String(json.base), threshold: Number(json.threshold), files };
}

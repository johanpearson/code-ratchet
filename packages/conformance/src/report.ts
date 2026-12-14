// Runs the CLI with `--format json`, checks the output against the schema, and returns it.
import { expect } from "vitest";
import { runCli } from "./cli.ts";
import { schemaErrors } from "./schema.ts";

export interface Finding {
	rule: string;
	line: number;
	message: string;
	penalty: number;
	suppressed?: true;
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

interface CodebaseScore {
	files: number;
	weighted: number;
	mean: number;
	atTen: number;
	suppressed?: number;
	lines?: number;
}

export interface Report {
	passed: boolean;
	base: string;
	mergeBase: string;
	threshold: number;
	files: FileResult[];
	below: { path: string; score: number }[];
	codebase?: { source: CodebaseScore; tests: CodebaseScore };
	codebaseAtBase?: { source: CodebaseScore; tests: CodebaseScore };
}

export interface Checked {
	code: number | null;
	report: Report;
	/** The result for one path; fails the test when it is not in the report. */
	file(path: string): FileResult;
}

/** The JSON report; fails the test when it does not match the schema. */
export function check(cwd: string, ...args: string[]): Checked {
	const { code, stdout, stderr } = runCli(cwd, ["--format", "json", ...args]);
	let json: unknown;
	try {
		json = JSON.parse(stdout);
	} catch {
		throw new Error(`Not JSON (exit ${code}):\n${stdout}\n${stderr}`);
	}
	expect(schemaErrors(json)).toEqual([]);
	const report = json as Report;
	const file = (path: string) => {
		const found = report.files.find((f) => f.path === path);
		if (!found) throw new Error(`${path} is not in the report: ${JSON.stringify(report.files)}`);
		return found;
	};
	return { code, report, file };
}

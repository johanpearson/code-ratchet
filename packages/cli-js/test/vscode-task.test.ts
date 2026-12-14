import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { formatReport } from "../src/format.ts";
import type { RatchetReport } from "../src/run.ts";
import type { RepoPath, Revision } from "../src/types.ts";

// The README tells users to copy this task, so its problem matcher must keep matching the CLI's
// text output.
const tasks = JSON.parse(
	readFileSync(join(import.meta.dirname, "../../../.vscode/tasks.json"), "utf8"),
);
const { pattern } = tasks.tasks[0].problemMatcher;
const matcher = new RegExp(pattern.regexp);

const finding = {
	rule: "nesting-depth",
	line: 12,
	message: "f: nested 4 deep (limit 3)",
	penalty: 0.4,
};
const path = "src/dir with space/a.ts" as RepoPath;
const report: RatchetReport = {
	base: "origin/main" as Revision,
	mergeBase: "abc" as Revision,
	threshold: 10,
	changes: [{ path, now: { score: 9.6, findings: [finding] } }],
	problems: [
		{ path, message: "is new and scores 9.6; new files must score 10", findings: [finding] },
	],
	below: [{ path, score: 9.6 }],
	codebase: {
		source: { files: 1, lines: 100, weighted: 9.6, mean: 9.6, atTen: 0, suppressed: 0 },
		tests: { files: 0, lines: 0, weighted: 10, mean: 10, atTen: 0, suppressed: 0 },
	},
};

describe("VS Code task", () => {
	it("matches each finding line with its file, line, rule and message", () => {
		const lines = formatReport(report, { format: "text", list: true }).flatMap((l) =>
			l.text.split("\n"),
		);
		const matches = lines.flatMap((line) => {
			const m = matcher.exec(line);
			return m ? [[m[pattern.file], m[pattern.line], m[pattern.code], m[pattern.message]]] : [];
		});
		expect(matches).toEqual([
			["src/dir with space/a.ts", "12", "nesting-depth", "f: nested 4 deep (limit 3)  (−0.40)"],
		]);
	});
});

describe("README", () => {
	it("shows the same task as .vscode/tasks.json", () => {
		const readme = readFileSync(join(import.meta.dirname, "../README.md"), "utf8");
		const start = readme.indexOf('```json\n{\n  "version"');
		const snippet = readme.slice(start + "```json\n".length, readme.indexOf("```", start + 3));
		expect(JSON.parse(snippet)).toEqual(tasks);
	});
});

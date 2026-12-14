// The JSON output is a contract with other tools, such as the VS Code extension, and with other
// implementations. schema/output.schema.json states it; these tests hold the output to it.
import { describe, expect, it } from "vitest";
import { toJson } from "../src/format.ts";
import type { RatchetReport } from "../src/run.ts";
import type { RepoPath, Revision } from "../src/types.ts";
import { schemaErrors } from "./output-schema.ts";

const scores = { files: 2, lines: 100, weighted: 9.5, mean: 9.6, atTen: 1, suppressed: 0 };
const finding = { rule: "nesting-depth", line: 7, message: "f: nested 4 deep", penalty: 0.4 };

const report: RatchetReport = {
	scope: "changes",
	base: "origin/main" as Revision,
	mergeBase: "abc123" as Revision,
	threshold: 10,
	changes: [
		{ path: "src/new.ts" as RepoPath, now: { score: 9.6, findings: [finding] } },
		{
			path: "src/kept.ts" as RepoPath,
			now: { score: 8, findings: [] },
			base: { score: 8, findings: [] },
		},
	],
	problems: [{ path: "src/new.ts" as RepoPath, message: "is new", findings: [finding] }],
	below: [{ path: "src/kept.ts" as RepoPath, score: 8 }],
	codebase: { source: scores, tests: scores },
	codebaseAtBase: { source: scores, tests: scores },
};

describe("output schema", () => {
	it("accepts the JSON for a report with codebase figures", () => {
		expect(schemaErrors(toJson(report))).toEqual([]);
	});

	it("accepts the JSON for a report on given files, without codebase figures", () => {
		const { codebase: _, codebaseAtBase: __, ...files } = report;
		expect(schemaErrors(toJson({ ...files, scope: "files" }))).toEqual([]);
	});

	it("rejects another schemaVersion, a missing field and a malformed finding", () => {
		const json = toJson(report);
		expect(schemaErrors({ ...json, schemaVersion: 2 })).not.toEqual([]);
		const { mergeBase: _, ...withoutMergeBase } = json;
		expect(schemaErrors(withoutMergeBase)).not.toEqual([]);
		const badFinding = { ...finding, line: 0, rule: "Nesting Depth" };
		const file = { ...json.files[0], findings: [badFinding] };
		expect(schemaErrors({ ...json, files: [file] })).toHaveLength(2);
	});

	it("accepts a suppressed finding with its reason, and rejects one without", () => {
		const json = toJson(report);
		const withFindings = (findings: object[]) => ({
			...json,
			files: [{ ...json.files[0], findings }],
		});
		const accepted = { ...finding, suppressed: true, reason: "a lookup table" };
		expect(schemaErrors(withFindings([accepted, finding]))).toEqual([]);
		const { reason: _, ...withoutReason } = accepted;
		expect(schemaErrors(withFindings([withoutReason]))).not.toEqual([]);
	});
});

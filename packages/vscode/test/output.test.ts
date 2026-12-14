import { describe, expect, it } from "vitest";
import { diagnosticsFor } from "../src/diagnostics.ts";
import { OutputError, parseOutput } from "../src/output.ts";
import { statusFor } from "../src/status.ts";

const finding = {
	rule: "nesting-depth",
	line: 3,
	message: "f: nested 4 deep (limit 3)",
	penalty: 0.4,
};
const failing = {
	path: "src/a.ts",
	score: 9.6,
	baseScore: 10,
	passed: false,
	problem: "scores 9.6, down from 10 on main",
	findings: [finding],
};
const output = (files: unknown[]) =>
	JSON.stringify({ schemaVersion: 1, passed: false, base: "origin/main", threshold: 10, files });

describe("parseOutput", () => {
	it("reads the CLI's JSON", () => {
		expect(parseOutput(output([failing]))).toEqual({
			base: "origin/main",
			threshold: 10,
			files: [failing],
			below: [],
			codebase: null,
			codebaseOnBase: null,
			lines: { now: null, base: null },
			counts: null,
		});
	});

	it("reads the list and the codebase score from --list", () => {
		const json = JSON.parse(output([]));
		const below = [{ path: "src/b.ts", score: 8.5 }];
		const codebase = { source: { files: 2, lines: 120, weighted: 9.25, mean: 9.25, atTen: 1 } };
		const codebaseAtBase = { source: { files: 2, weighted: 9.5, mean: 9.5, atTen: 1 } };
		const result = parseOutput(JSON.stringify({ ...json, below, codebase, codebaseAtBase }));
		expect(result).toMatchObject({ below, codebase: 9.25, codebaseOnBase: 9.5 });
		expect(result.lines).toEqual({ now: 120, base: null });
		expect(result.counts).toEqual({ files: 2, atTen: 1 });
	});

	it("counts sources and tests together", () => {
		const json = JSON.parse(output([]));
		const codebase = {
			source: { files: 3, weighted: 9, mean: 9, atTen: 2 },
			tests: { files: 4, weighted: 10, mean: 10, atTen: 4 },
		};
		expect(parseOutput(JSON.stringify({ ...json, codebase })).counts).toEqual({
			files: 7,
			atTen: 6,
		});
	});

	it.each([
		["text output", "Code ratchet: no file got worse."],
		["another schema", JSON.stringify({ schemaVersion: 2, files: [] })],
		["a malformed finding", output([{ ...failing, findings: [{ rule: 1 }] }])],
		["a malformed list", JSON.stringify({ ...JSON.parse(output([])), below: [{ path: 1 }] })],
	])("rejects %s", (_, stdout) => {
		expect(() => parseOutput(stdout)).toThrow(OutputError);
	});
});

describe("diagnosticsFor", () => {
	it("warns at each finding's line in a failing file, counting lines from zero", () => {
		expect(diagnosticsFor(failing)).toEqual([
			{
				line: 2,
				message: "f: nested 4 deep (limit 3) (−0.40)",
				code: "nesting-depth",
				severity: "warning",
			},
		]);
	});

	it("only informs in a file that passes but is below 10", () => {
		const [diagnostic] = diagnosticsFor({
			...failing,
			passed: true,
			problem: null,
			baseScore: 9.6,
		});
		expect(diagnostic?.severity).toBe("information");
	});
});

describe("statusFor", () => {
	it("shows the score and the base score when they differ", () => {
		expect(statusFor(failing, { base: "origin/main" })).toEqual({
			text: "$(warning) 9.6 (10 on origin/main)",
			tooltip:
				"code-ratchet: 9.6 of 10\n10 on origin/main\nFails: scores 9.6, down from 10 on main\n1 finding(s)",
			failing: true,
		});
	});

	it("shows only the score when it did not change, and says when a file is new", () => {
		const same = {
			...failing,
			passed: true,
			problem: null,
			score: 10,
			baseScore: 10,
			findings: [],
		};
		expect(statusFor(same, { base: "origin/main" }).text).toBe("$(pass) 10");
		const fresh = { ...same, baseScore: null };
		expect(statusFor(fresh, { base: "origin/main" }).tooltip).toContain("New since origin/main");
	});
});

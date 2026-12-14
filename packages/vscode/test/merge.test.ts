import { describe, expect, it } from "vitest";
import { mergeResults } from "../src/merge.ts";
import type { CheckResult } from "../src/output.ts";

const result = (overrides: Partial<CheckResult>): CheckResult => ({
	base: "origin/main",
	threshold: 10,
	files: [],
	below: [],
	codebase: null,
	codebaseOnBase: null,
	lines: { now: null, base: null },
	counts: null,
	...overrides,
});

const file = (path: string) => ({
	path,
	score: 9,
	baseScore: null,
	passed: false,
	problem: "is new",
	findings: [],
});

describe("mergeResults", () => {
	it("returns a single result as it is", () => {
		const only = result({ codebase: 9.5 });
		expect(mergeResults([only])).toBe(only);
	});

	it("joins the files, lists the files below worst first, and adds up the counts", () => {
		const merged = mergeResults([
			result({
				files: [file("a.ts")],
				below: [{ path: "a.ts", score: 8 }],
				counts: { files: 3, atTen: 2 },
			}),
			result({
				files: [file("B.cs")],
				below: [{ path: "B.cs", score: 6 }],
				counts: { files: 2, atTen: 1 },
			}),
		]);
		expect(merged.files.map((f) => f.path)).toEqual(["a.ts", "B.cs"]);
		expect(merged.below.map((f) => f.path)).toEqual(["B.cs", "a.ts"]);
		expect(merged.counts).toEqual({ files: 5, atTen: 3 });
	});

	it("weighs each codebase score by its lines, now and at the base", () => {
		const merged = mergeResults([
			result({ codebase: 10, codebaseOnBase: 10, lines: { now: 300, base: 300 } }),
			result({ codebase: 6, codebaseOnBase: 8, lines: { now: 100, base: 100 } }),
		]);
		expect(merged).toMatchObject({
			codebase: 9,
			codebaseOnBase: 9.5,
			lines: { now: 400, base: 400 },
		});
	});

	it("takes the plain mean when a CLI doesn't report its lines, and skips one without a score", () => {
		const merged = mergeResults([
			result({ codebase: 10, lines: { now: 300, base: null } }),
			result({ codebase: 8 }),
			result({}),
		]);
		expect(merged).toMatchObject({ codebase: 9, codebaseOnBase: null, lines: { now: null } });
	});
});

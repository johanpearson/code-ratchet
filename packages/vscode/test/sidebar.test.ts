import { describe, expect, it } from "vitest";
import { withFile } from "../src/list-patch.ts";
import type { CheckResult, FileResult } from "../src/output.ts";
import { sidebarView } from "../src/sidebar.ts";
import { findingEntries } from "../src/sidebar-findings.ts";

type Change = Pick<FileResult, "path" | "score" | "passed"> & { baseScore?: number };

const changed = ({ path, score, passed, baseScore = 10 }: Change): FileResult => ({
	path,
	score,
	baseScore,
	passed,
	problem: passed ? null : `${path} scores ${score}, down from ${baseScore} on main`,
	findings: [],
});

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

/** Each group's kind and its files' paths. */
const grouped = (checked: CheckResult) =>
	sidebarView(checked).groups.map((group) => [
		group.kind,
		group.files.map(({ file }) => file.path),
	]);

describe("sidebarView", () => {
	it("groups files that got worse, files that improved, and the rest below 10, worst first", () => {
		const checked = result({
			files: [
				changed({ path: "src/worse.ts", score: 9.5, passed: false }),
				changed({ path: "src/better.ts", score: 9.8, passed: true, baseScore: 9 }),
				changed({ path: "src/fixed.ts", score: 10, passed: true, baseScore: 8 }),
				changed({ path: "src/same.ts", score: 10, passed: true }),
			],
			below: [
				{ path: "src/ok.ts", score: 9 },
				{ path: "src/bad.ts", score: 7 },
				{ path: "src/worse.ts", score: 9.5 },
				{ path: "src/better.ts", score: 9.8 },
			],
		});
		expect(grouped(checked)).toEqual([
			["worse", ["src/worse.ts"]],
			["improved", ["src/better.ts", "src/fixed.ts"]],
			["below", ["src/bad.ts", "src/ok.ts"]],
		]);
	});

	it("keeps a failing file that is above a lower threshold, and leaves out empty groups", () => {
		const checked = result({
			threshold: 8,
			files: [changed({ path: "src/a.ts", score: 9.9, passed: false })],
		});
		expect(grouped(checked)).toEqual([["worse", ["src/a.ts"]]]);
	});

	it("shows a changed file's score with its score on the base", () => {
		const checked = result({
			files: [changed({ path: "src/a.ts", score: 9.5, passed: false })],
			below: [{ path: "src/a.ts", score: 9.5 }],
		});
		expect(sidebarView(checked).groups[0]?.files[0]?.item).toEqual({
			label: "src/a.ts",
			description: "9.5, was 10",
			tooltip: "src/a.ts scores 9.5, down from 10 on main",
		});
	});

	it("leaves the line above the list empty, and counts the failing files for the badge", () => {
		const checked = result({
			codebase: 9.25,
			codebaseOnBase: 9.4,
			counts: { files: 3, atTen: 1 },
			files: [changed({ path: "src/a.ts", score: 9.5, passed: false })],
		});
		expect(sidebarView(checked)).toMatchObject({ message: "", badge: 1 });
	});

	it("says so when every file passes", () => {
		const checked = result({ codebase: 10, codebaseOnBase: 10, counts: { files: 4, atTen: 4 } });
		expect(sidebarView(checked).message).toBe("All 4 files score 10 or more");
	});

	it("counts the files below the threshold without a full list", () => {
		const checked = result({ below: [{ path: "src/a.ts", score: 9 }] });
		expect(sidebarView(checked).message).toBe("1 below 10");
	});
});

describe("withFile", () => {
	it("replaces a rescored file in the list and moves it in or out of the files below 10", () => {
		const before = result({
			files: [changed({ path: "src/a.ts", score: 9, passed: false })],
			below: [
				{ path: "src/a.ts", score: 9 },
				{ path: "src/b.ts", score: 8 },
			],
		});
		const fixed = withFile(before, changed({ path: "src/a.ts", score: 10, passed: true }));
		expect(fixed.files.map((file) => file.score)).toEqual([10]);
		expect(fixed.below).toEqual([{ path: "src/b.ts", score: 8 }]);
		const broken = withFile(fixed, changed({ path: "src/c.ts", score: 7, passed: false }));
		expect(broken.below.map((file) => file.path)).toEqual(["src/c.ts", "src/b.ts"]);
	});
});

describe("findingEntries", () => {
	it("orders findings by line and leads with the message", () => {
		const finding = (line: number) => ({
			rule: "nesting-depth",
			line,
			message: `f${line}`,
			penalty: 0.4,
		});
		const entries = findingEntries([finding(9), finding(3)]);
		expect(entries.map(({ item }) => item.label)).toEqual(["f3", "f9"]);
		expect(entries[0]?.item.description).toBe("nesting-depth, line 3");
	});
});

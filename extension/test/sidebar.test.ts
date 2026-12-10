import { describe, expect, it } from "vitest";
import type { CheckResult, FileResult } from "../src/output.ts";
import { sidebarView } from "../src/sidebar.ts";
import { findingEntries } from "../src/sidebar-findings.ts";

const changed = ({
	path,
	score,
	passed,
}: Pick<FileResult, "path" | "score" | "passed">): FileResult => ({
	path,
	score,
	baseScore: 10,
	passed,
	problem: passed ? null : `${path} scores ${score}, down from 10 on main`,
	findings: [],
});

const result = (overrides: Partial<CheckResult>): CheckResult => ({
	base: "origin/main",
	threshold: 10,
	files: [],
	below: [],
	codebase: null,
	...overrides,
});

const paths = (checked: CheckResult) =>
	sidebarView(checked).files.map(({ file }) => [file.path, file.failing]);

describe("sidebarView", () => {
	it("puts failing files first, then the rest worst first", () => {
		const checked = result({
			files: [changed({ path: "src/worse.ts", score: 9.5, passed: false })],
			below: [
				{ path: "src/ok.ts", score: 9 },
				{ path: "src/bad.ts", score: 7 },
				{ path: "src/worse.ts", score: 9.5 },
			],
		});
		expect(paths(checked)).toEqual([
			["src/worse.ts", true],
			["src/bad.ts", false],
			["src/ok.ts", false],
		]);
	});

	it("keeps a failing file that is above a lower threshold", () => {
		const checked = result({
			threshold: 8,
			files: [
				changed({ path: "src/a.ts", score: 9.9, passed: false }),
				changed({ path: "src/b.ts", score: 10, passed: true }),
			],
		});
		expect(paths(checked)).toEqual([["src/a.ts", true]]);
	});

	it("shows a changed file's score with its score on the base", () => {
		const checked = result({
			files: [changed({ path: "src/a.ts", score: 9.5, passed: false })],
			below: [{ path: "src/a.ts", score: 9.5 }],
		});
		expect(sidebarView(checked).files[0]?.item).toEqual({
			label: "src/a.ts",
			description: "9.5, was 10",
			tooltip: "src/a.ts scores 9.5, down from 10 on main",
		});
	});

	it("sums up the codebase and counts the failing files for the badge", () => {
		const checked = result({
			codebase: 9.25,
			files: [changed({ path: "src/a.ts", score: 9.5, passed: false })],
			below: [
				{ path: "src/a.ts", score: 9.5 },
				{ path: "src/b.ts", score: 9 },
			],
		});
		expect(sidebarView(checked)).toMatchObject({
			message: "Codebase 9.25 · 2 files below 10",
			badge: 1,
		});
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

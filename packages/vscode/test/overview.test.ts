import { describe, expect, it } from "vitest";
import type { CheckResult } from "../src/output.ts";
import { buckets, type Overview, overview } from "../src/overview.ts";
import { pulseFor } from "../src/pulse.ts";
import { codebaseStatusFor } from "../src/status.ts";
import { TREND_LENGTH, withScore } from "../src/trend.ts";

const listed = (overrides: Partial<CheckResult>): CheckResult => ({
	base: "origin/main",
	threshold: 7,
	files: [],
	below: [],
	codebase: 9.3,
	codebaseOnBase: 9.6,
	lines: { now: null, base: null },
	counts: { files: 10, atTen: 6 },
	...overrides,
});

const figures = (overrides: Partial<Overview>): Overview => ({
	score: 9,
	baseScore: 9,
	tone: "same",
	change: "",
	summary: "",
	buckets: [],
	trend: [],
	failing: 0,
	...overrides,
});

describe("overview", () => {
	it("compares the codebase with the base and sums up the files", () => {
		expect(overview(listed({}), [9.6, 9.3])).toMatchObject({
			score: 9.3,
			baseScore: 9.6,
			tone: "worse",
			change: "▼ 0.3 vs origin/main",
			summary: "10 files · threshold 7",
			trend: [9.6, 9.3],
		});
	});

	it("calls scores that print the same the same", () => {
		const same = overview(listed({ codebase: 9.6001 }), []);
		expect(same).toMatchObject({ tone: "same", change: "Same as origin/main" });
	});

	it("shows a rise", () => {
		expect(overview(listed({ codebase: 9.7 }), [])?.change).toBe("▲ 0.1 vs origin/main");
	});

	it("has nothing to show without a codebase score", () => {
		expect(overview(listed({ codebase: null }), [])).toBeNull();
	});
});

describe("buckets", () => {
	it("counts files at 10, the rest that pass, and two bands below the threshold", () => {
		const below = [
			{ path: "a.ts", score: 3 },
			{ path: "b.ts", score: 6 },
		];
		expect(buckets(listed({ below }))).toEqual([
			{ label: "10", count: 6, kind: "top" },
			{ label: "7–10", count: 2, kind: "pass" },
			{ label: "5–7", count: 1, kind: "below" },
			{ label: "< 5", count: 1, kind: "below" },
		]);
	});

	it("leaves out the passing band when the threshold is 10", () => {
		const labels = buckets(listed({ threshold: 10 })).map((bucket) => bucket.label);
		expect(labels).toEqual(["10", "5–10", "< 5"]);
	});

	it("is empty without file counts", () => {
		expect(buckets(listed({ counts: null }))).toEqual([]);
	});
});

describe("pulseFor", () => {
	it("flashes red when a file fails or the score falls, green when either gets better", () => {
		expect(pulseFor(figures({}), figures({ failing: 1 }))).toBe("worse");
		expect(pulseFor(figures({}), figures({ score: 8.9 }))).toBe("worse");
		expect(pulseFor(figures({ failing: 1 }), figures({}))).toBe("better");
		expect(pulseFor(figures({}), figures({ score: 9.1 }))).toBe("better");
	});

	it("stays still on the first figures and when nothing moved", () => {
		expect(pulseFor(null, figures({}))).toBeNull();
		expect(pulseFor(figures({}), figures({}))).toBeNull();
	});
});

describe("withScore", () => {
	it("adds a changed score, rounded, and skips a repeat", () => {
		expect(withScore([9.5], 9.6012)).toEqual([9.5, 9.6]);
		expect(withScore([9.5, 9.6], 9.6)).toEqual([9.5, 9.6]);
	});

	it("keeps the last scores only", () => {
		const full = Array.from({ length: TREND_LENGTH }, (_, i) => i / 10);
		expect(withScore(full, 9)).toEqual([...full.slice(1), 9]);
	});
});

describe("codebaseStatusFor", () => {
	it("shows the score with an arrow when it moved against the base", () => {
		const status = codebaseStatusFor(
			figures({ score: 9.3, tone: "worse", change: "▼ 0.3 vs main", summary: "10 files" }),
		);
		expect(status.text).toBe("$(graph) Codebase 9.3 $(arrow-down)");
		expect(status.tooltip).toBe(
			"code-ratchet: the codebase scores 9.3 of 10\n▼ 0.3 vs main\n10 files",
		);
	});
});

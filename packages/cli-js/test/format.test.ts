import { describe, expect, it } from "vitest";
import { formatReport, toJson } from "../src/format.ts";
import type { RatchetReport } from "../src/run.ts";
import type { RepoPath, Revision } from "../src/types.ts";

const finding = {
	rule: "nesting-depth",
	line: 7,
	message: "f: nested 4 deep (limit 3)",
	penalty: 0.4,
};
const codebase = {
	source: { files: 2, lines: 100, weighted: 9.5, mean: 9.6, atTen: 1, suppressed: 0 },
	tests: { files: 1, lines: 100, weighted: 10, mean: 10, atTen: 1, suppressed: 0 },
};
const path = (value: string) => value as RepoPath;

const report: RatchetReport = {
	base: "origin/main" as Revision,
	mergeBase: "abc123" as Revision,
	threshold: 10,
	changes: [
		{ path: path("src/a,b.ts"), now: { score: 9.6, findings: [finding] } },
		{
			path: path("src/kept.ts"),
			now: { score: 8, findings: [] },
			base: { score: 8, findings: [] },
		},
	],
	problems: [
		{
			path: path("src/a,b.ts"),
			message: "is new and scores 9.6; new files must score 10",
			findings: [finding],
		},
	],
	below: [{ path: path("src/kept.ts"), score: 8 }],
	codebase,
};

const texts = (lines: { text: string }[]) => lines.map((line) => line.text);

describe("text format", () => {
	it("prints problems to stderr and the codebase figures to stdout", () => {
		const lines = formatReport(report, { format: "text", list: false });
		expect(lines.filter((l) => l.stream === "stderr").map((l) => l.text.trim())).toEqual([
			"src/a,b.ts is new and scores 9.6; new files must score 10",
			"src/a,b.ts:7  nesting-depth  f: nested 4 deep (limit 3)  (−0.40)",
			"Code ratchet: 1 file(s) failed. 2 changed file(s) checked against origin/main; 1 file(s) in the repo below 10.",
		]);
		expect(texts(lines)).toContain(
			"Codebase source: 9.50 weighted by lines, 9.60 mean, 1 of 2 files at 10",
		);
		expect(texts(lines)).not.toContain("8.00  src/kept.ts");
	});

	it("lists the files below the threshold with --list", () => {
		expect(texts(formatReport(report, { format: "text", list: true }))).toContain(
			"8.00  src/kept.ts",
		);
	});
});

describe("json format", () => {
	it("prints one document with each changed file and why it failed", () => {
		const [line, ...rest] = formatReport(report, { format: "json", list: false });
		expect(rest).toEqual([]);
		expect(line?.stream).toBe("stdout");
		const json = JSON.parse(line?.text ?? "");
		expect(json).toEqual(toJson(report));
		expect(json).toMatchObject({
			schemaVersion: 1,
			passed: false,
			base: "origin/main",
			threshold: 10,
		});
		expect(json.files).toEqual([
			{
				path: "src/a,b.ts",
				score: 9.6,
				baseScore: null,
				passed: false,
				problem: "is new and scores 9.6; new files must score 10",
				findings: [finding],
			},
			{ path: "src/kept.ts", score: 8, baseScore: 8, passed: true, problem: null, findings: [] },
		]);
	});
});

describe("github format", () => {
	it("annotates the file and each finding, escaping commas in paths", () => {
		const lines = texts(formatReport(report, { format: "github", list: false }));
		expect(lines.slice(0, 2)).toEqual([
			"::error file=src/a%2Cb.ts::is new and scores 9.6; new files must score 10",
			"::error file=src/a%2Cb.ts,line=7,title=nesting-depth (−0.40)::f: nested 4 deep (limit 3)",
		]);
		expect(lines.at(-1)).toMatch(/^\nCode ratchet: 1 file\(s\) failed/);
	});
});

describe("suppressed findings", () => {
	const accepted = { ...finding, line: 2, suppressed: true as const, reason: "a lookup table" };
	const withSuppressed: RatchetReport = {
		...report,
		problems: report.problems.map((p) => ({ ...p, findings: [accepted, finding] })),
		codebase: { ...codebase, source: { ...codebase.source, suppressed: 3 } },
	};

	it("are left out of the failure's lines and annotations, and counted in the figures", () => {
		const text = texts(formatReport(withSuppressed, { format: "text", list: false }));
		expect(text.filter((line) => line.includes("nesting-depth"))).toHaveLength(1);
		expect(text).toContain(
			"Codebase source: 9.50 weighted by lines, 9.60 mean, 1 of 2 files at 10 (3 finding(s) suppressed)",
		);
		const github = texts(formatReport(withSuppressed, { format: "github", list: false }));
		expect(github.filter((line) => line.startsWith("::error") && line.includes("line="))).toEqual([
			"::error file=src/a%2Cb.ts,line=7,title=nesting-depth (−0.40)::f: nested 4 deep (limit 3)",
		]);
	});

	it("stay in the JSON with their reason", () => {
		const json = toJson({
			...withSuppressed,
			changes: [{ path: path("src/a.ts"), now: { score: 9.6, findings: [accepted, finding] } }],
		});
		expect(json.files[0]?.findings[0]).toEqual(accepted);
	});
});

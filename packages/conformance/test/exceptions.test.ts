// What a project can leave out: files it excludes, and findings it accepts with a comment.
import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli.ts";
import { language } from "../src/languages.ts";
import { repoWith } from "../src/repo.ts";
import { check } from "../src/report.ts";

const lang = language();
const alpha = lang.sourcePath("alpha");
const legacy = lang.sourcePath("legacy/old");
/** The folder `legacy` is in, as the language names it: globs match case-sensitively. */
const legacyFolder = legacy.slice(0, legacy.lastIndexOf("/"));
// Every rule a nested function may break, whatever the language: naming one that doesn't fire
// is fine.
const RULES = "nesting-depth, nested-blocks";

describe("exclude", () => {
	it("leaves matching files out of the run, the list, the figures and --file", () => {
		const repo = repoWith(
			{ [alpha]: lang.clean("alpha") },
			{ base: "main", exclude: [`**/${legacyFolder.split("/").at(-1)}/**`] },
		);
		repo.write(legacy, lang.nested("old"));
		const { code, report } = check(repo.root, "--list");
		expect(code).toBe(0);
		expect(report.files).toEqual([]);
		expect(report.below).toEqual([]);
		expect(report.codebase?.source.files).toBe(1);
		expect(check(repo.root, "--file", legacy).report.files).toEqual([]);
	});

	it("takes a folder with a trailing slash or a leading ./", () => {
		for (const pattern of [`${legacyFolder}/`, `./${legacyFolder}`]) {
			const repo = repoWith({}, { base: "main", exclude: [pattern] });
			repo.write(legacy, lang.nested("old"));
			expect(check(repo.root).report.files).toEqual([]);
		}
	});

	it("scores a file moved out of an excluded folder as new", () => {
		const repo = repoWith(
			{ [legacy]: lang.nested("old") },
			{ base: "main", exclude: [legacyFolder] },
		);
		repo.git("mv", legacy, alpha);
		const { code, report } = check(repo.root);
		expect(code).toBe(1);
		expect(report.files.map((f) => [f.path, f.baseScore])).toEqual([[alpha, null]]);
	});

	it.each([["src/*.{a,b}"], ["/src/**"], ["!src/**"]])("refuses %s with exit 2", (pattern) => {
		const repo = repoWith({}, { base: "main", exclude: [pattern] });
		const result = runCli(repo.root, ["--format", "json"]);
		expect(result.code).toBe(2);
		expect(result.stderr).toMatch(/exclude/);
	});
});

describe("code-ratchet-ignore", () => {
	it("suppresses the next function's findings at no cost, and reports them with the reason", () => {
		const repo = repoWith({ [alpha]: lang.clean("alpha") });
		repo.write(alpha, lang.nested("alpha", `// code-ratchet-ignore ${RULES}: a lookup table`));
		const { code, report } = check(repo.root, "--list");
		expect(code).toBe(0);
		const [file] = report.files;
		expect(file?.score).toBe(10);
		expect(file?.findings.length).toBeGreaterThan(0);
		for (const finding of file?.findings ?? []) {
			expect(finding).toMatchObject({ suppressed: true, reason: "a lookup table" });
		}
		expect(report.codebase?.source.suppressed).toBe(file?.findings.length);
	});

	it("is read from a doc comment", () => {
		const repo = repoWith({});
		repo.write(alpha, lang.nested("alpha", `/** code-ratchet-ignore ${RULES}: a lookup table */`));
		expect(check(repo.root).report.files[0]?.score).toBe(10);
	});

	it("suppresses a whole file with code-ratchet-ignore-file", () => {
		const repo = repoWith({});
		repo.write(
			alpha,
			`// code-ratchet-ignore-file ${RULES}: ported as is\n${lang.nested("alpha")}`,
		);
		expect(check(repo.root).report.files[0]?.score).toBe(10);
	});

	it.each([
		["no reason", "// code-ratchet-ignore nesting-depth"],
		["an unknown rule", "// code-ratchet-ignore no-such-rule: why"],
		["a rule about the whole file", "// code-ratchet-ignore long-file: why"],
		["code between it and the function", "// code-ratchet-ignore nesting-depth: why\n\n;"],
	])("reports a comment with %s as an invalid-suppression finding", (_, comment) => {
		const repo = repoWith({});
		repo.write(alpha, lang.nested("alpha", comment));
		const { code, report } = check(repo.root);
		expect(code).toBe(1);
		const rules = report.files[0]?.findings.map((f) => f.rule);
		expect(rules).toContain("invalid-suppression");
		expect(rules).toContain("nesting-depth");
		expect(report.files[0]?.findings.some((f) => f.suppressed)).toBe(false);
	});
});

describe("rules", () => {
	const off = (value: unknown) => ({ "nesting-depth": value, "nested-blocks": value });

	it("drops the findings of a rule turned off, so turning one off never fails the ratchet", () => {
		const repo = repoWith({ [alpha]: lang.nested("alpha") }, { base: "main", rules: off("off") });
		repo.write(alpha, lang.nested("alpha") + lang.clean("alphaTwo"));
		const { code, report } = check(repo.root);
		expect(code).toBe(0);
		expect(report.files[0]).toMatchObject({ score: 10, baseScore: 10, findings: [] });
	});

	it("turns a rule off in tests only", () => {
		const repo = repoWith({}, { base: "main", rules: off({ tests: "off" }) });
		const test = lang.testPath("beta");
		repo.write(alpha, lang.nested("alpha"));
		repo.write(test, lang.nested("beta"));
		const scores = new Map(check(repo.root).report.files.map((f) => [f.path, f.score]));
		expect(scores.get(test)).toBe(10);
		expect(scores.get(alpha)).toBeLessThan(10);
	});

	it.each([[{ "no-such-rule": "off" }], [{ "nesting-depth": "on" }]])(
		"refuses %j with exit 2",
		(rules) => {
			const repo = repoWith({}, { base: "main", rules });
			const result = runCli(repo.root, ["--format", "json"]);
			expect(result.code).toBe(2);
			expect(result.stderr).toMatch(/rules|no-such-rule/);
		},
	);
});

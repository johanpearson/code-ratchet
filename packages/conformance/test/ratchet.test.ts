// The ratchet: each changed file is compared with its score where the branch left the base.
import { describe, expect, it } from "vitest";
import { language } from "../src/languages.ts";
import { makeRepo, repoWith } from "../src/repo.ts";
import { check } from "../src/report.ts";

const lang = language();
const alpha = lang.sourcePath("alpha");
const beta = lang.sourcePath("beta");

describe("a branch with no change", () => {
	it("passes with no files", () => {
		const repo = repoWith({ [alpha]: lang.nested("alpha") });
		expect(check(repo.root)).toMatchObject({ code: 0, report: { passed: true, files: [] } });
	});
});

describe("a new file", () => {
	it("passes at 10, with no base score", () => {
		const repo = repoWith({});
		repo.write(alpha, lang.clean("alpha"));
		const { code, file } = check(repo.root);
		expect(code).toBe(0);
		expect(file(alpha)).toMatchObject({ score: 10, baseScore: null, passed: true });
	});

	it("fails below the threshold, with the finding and why", () => {
		const repo = repoWith({});
		repo.write(alpha, lang.nested("alpha"));
		const { code, report, file } = check(repo.root);
		const result = file(alpha);
		expect({ code, passed: report.passed, filePassed: result.passed }).toEqual({
			code: 1,
			passed: false,
			filePassed: false,
		});
		expect(result.score).toBeLessThan(10);
		expect(result.problem).toEqual(expect.any(String));
		expect(result.findings.map((f) => f.rule)).toContain("nesting-depth");
	});

	it("passes below 10 when the threshold allows it", () => {
		const repo = repoWith({}, { base: "main", threshold: 1 });
		repo.write(alpha, lang.nested("alpha"));
		expect(check(repo.root).code).toBe(0);
	});
});

describe("a changed file", () => {
	it("fails when it scores lower than at the base", () => {
		const repo = repoWith({ [alpha]: lang.clean("alpha") });
		repo.write(alpha, lang.nested("alpha"));
		const { code, file } = check(repo.root);
		expect(code).toBe(1);
		expect(file(alpha)).toMatchObject({ baseScore: 10, passed: false });
	});

	it("passes when it scores the same or better, even below the threshold", () => {
		const repo = repoWith({ [alpha]: lang.nested("alpha"), [beta]: lang.nested("beta") });
		repo.write(alpha, lang.clean("alpha"));
		repo.write(beta, `${lang.nested("beta")}\n`);
		const { code, file } = check(repo.root);
		expect(code).toBe(0);
		expect(file(beta).passed).toBe(true);
	});

	it("is compared with its old path when renamed", () => {
		const repo = repoWith({ [alpha]: lang.nested("alpha") });
		repo.git("mv", alpha, beta);
		const { code, file } = check(repo.root);
		expect(code).toBe(0);
		expect(file(beta).baseScore).toBe(file(beta).score);
	});

	it("counts while uncommitted, and once committed on the branch", () => {
		const repo = repoWith({ [alpha]: lang.clean("alpha") });
		repo.write(alpha, lang.nested("alpha"));
		expect(check(repo.root).code).toBe(1);
		repo.commit("worse");
		expect(check(repo.root).code).toBe(1);
	});

	it("passes when deleted", () => {
		const repo = repoWith({ [alpha]: lang.nested("alpha") });
		repo.remove(alpha);
		expect(check(repo.root).report.passed).toBe(true);
	});
});

describe("the base", () => {
	it("is the merge base, so changes made on main since the branch left are not checked", () => {
		const repo = repoWith({ [alpha]: lang.clean("alpha") });
		repo.git("switch", "-q", "main");
		repo.write(beta, lang.nested("beta"));
		repo.commit("main moves on");
		repo.git("switch", "-q", "work");
		const { code, report } = check(repo.root);
		expect(code).toBe(0);
		expect(report.files).toEqual([]);
	});

	it("is reported as the ref and the merge-base commit", () => {
		const repo = repoWith({});
		const commit = repo.git("rev-parse", "main").trim();
		expect(check(repo.root).report).toMatchObject({ base: "main", mergeBase: commit });
	});
});

describe("which files are scored", () => {
	it("skips files in other languages and generated files", () => {
		const repo = repoWith({});
		repo.write("notes.md", "# Notes\n");
		repo.write(alpha, `${lang.generatedHeader}\n${lang.nested("alpha")}`);
		expect(check(repo.root)).toMatchObject({ code: 0, report: { files: [] } });
	});

	it("finds the repo root from a subfolder", () => {
		const repo = makeRepo();
		repo.write("code-ratchet.config.json", JSON.stringify({ base: "main" }));
		repo.write(alpha, lang.clean("alpha"));
		repo.commit("base");
		repo.write(alpha, lang.nested("alpha"));
		const folder = `${repo.root}/${alpha.split("/").slice(0, -1).join("/")}`;
		expect(check(folder).file(alpha).passed).toBe(false);
	});
});

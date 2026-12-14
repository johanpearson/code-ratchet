// --file, --list, the codebase figures, and the settings that choose the base.
import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli.ts";
import { language } from "../src/languages.ts";
import { makeRepo, repoWith } from "../src/repo.ts";
import { check } from "../src/report.ts";

const lang = language();
const alpha = lang.sourcePath("alpha");
const beta = lang.sourcePath("beta");
const gamma = lang.sourcePath("gamma");

describe("--file", () => {
	it("scores the given files against the base, changed or not, without codebase figures", () => {
		const repo = repoWith({ [alpha]: lang.clean("alpha"), [beta]: lang.clean("beta") });
		repo.write(gamma, lang.nested("gamma"));
		const { code, report } = check(repo.root, "--file", alpha, "--file", gamma);
		expect(code).toBe(1);
		expect(report.files.map((f) => [f.path, f.baseScore])).toEqual([
			[alpha, 10],
			[gamma, null],
		]);
		expect(report.codebase).toBeUndefined();
	});

	it("takes an absolute path", () => {
		const repo = repoWith({ [alpha]: lang.clean("alpha") });
		const { report } = check(repo.root, "--file", `${repo.root}/${alpha}`);
		expect(report.files.map((f) => f.path)).toEqual([alpha]);
	});

	it("skips a file that is not scored", () => {
		const repo = repoWith({ "notes.md": "# Notes\n" });
		expect(check(repo.root, "--file", "notes.md")).toMatchObject({
			code: 0,
			report: { files: [], passed: true },
		});
	});

	it("skips files that git ignores and installed packages, as a full run does", () => {
		const repo = repoWith({ ".gitignore": "build/\n" });
		const ignored = `build/${alpha}`;
		// Not in .gitignore, and still left out.
		const installed = `node_modules/pkg/${beta}`;
		repo.write(ignored, lang.nested("alpha"));
		repo.write(installed, lang.nested("beta"));
		expect(check(repo.root, "--file", ignored, "--file", installed)).toMatchObject({
			code: 0,
			report: { files: [], passed: true },
		});
		expect(check(repo.root).report.files).toEqual([]);
	});

	it("skips a file outside the repo", () => {
		const repo = repoWith({ [alpha]: lang.clean("alpha") });
		const outside = makeRepo();
		outside.write(gamma, lang.nested("gamma"));
		const { code, report } = check(repo.root, "--file", `${outside.root}/${gamma}`);
		expect(code).toBe(0);
		expect(report.files).toEqual([]);
	});
});

describe("--list and the codebase figures", () => {
	it("lists every file below the threshold, worst first", () => {
		const repo = repoWith({ [alpha]: lang.nested("alpha"), [beta]: lang.clean("beta") });
		repo.write(gamma, lang.nested("gamma") + lang.nested("gammaTwo"));
		const { report } = check(repo.root, "--list");
		expect(report.below.map((f) => f.path)).toEqual([gamma, alpha]);
		const scores = report.below.map((f) => f.score);
		expect(scores).toEqual([...scores].sort((a, b) => a - b));
	});

	it("gives the codebase now and at the base, sources and tests apart", () => {
		const repo = repoWith({ [alpha]: lang.clean("alpha") });
		repo.write(beta, lang.clean("beta"));
		repo.write(lang.testPath("beta"), lang.test("beta"));
		const { report } = check(repo.root, "--list");
		expect(report.codebase).toMatchObject({
			source: { files: 2, atTen: 2, weighted: 10 },
			tests: { files: 1 },
		});
		expect(report.codebaseAtBase).toMatchObject({ source: { files: 1 }, tests: { files: 0 } });
		// Lines weigh the scores, so a reader can combine two CLIs' figures.
		expect(report.codebase?.source.lines).toBeGreaterThan(report.codebaseAtBase?.source.lines ?? 0);
		expect(report.codebaseAtBase?.tests.lines).toBe(0);
	});
});

describe("the base setting", () => {
	it("is read from the config, and RATCHET_BASE overrides it", () => {
		const repo = repoWith({ [alpha]: lang.clean("alpha") }, { base: "no-such-ref" });
		repo.write(alpha, lang.nested("alpha"));
		const result = runCli(repo.root, ["--format", "json"], { RATCHET_BASE: "main" });
		expect(result.code).toBe(1);
		expect(JSON.parse(result.stdout).base).toBe("main");
	});
});

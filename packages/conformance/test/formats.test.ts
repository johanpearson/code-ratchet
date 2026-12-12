// The text, GitHub and badge formats. JSON is checked by every other test.
import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli.ts";
import { language } from "../src/languages.ts";
import { repoWith } from "../src/repo.ts";
import { check } from "../src/report.ts";

const lang = language();
const alpha = lang.sourcePath("alpha");

function failingRepo() {
	const repo = repoWith({ [lang.sourcePath("beta")]: lang.nested("beta") });
	repo.write(alpha, lang.nested("alpha"));
	return repo;
}

describe("text", () => {
	it("is the default, names the failing file and exits 1", () => {
		const { code, stdout, stderr } = runCli(failingRepo().root, []);
		expect(code).toBe(1);
		expect(stdout + stderr).toContain(alpha);
	});
});

describe("github", () => {
	it("puts an error annotation at each finding's line", () => {
		const repo = failingRepo();
		const [finding] = check(repo.root).file(alpha).findings;
		const { code, stdout } = runCli(repo.root, ["--format", "github"]);
		expect(code).toBe(1);
		expect(stdout).toContain(`::error file=${alpha},line=${finding?.line},title=${finding?.rule}`);
	});
});

describe("badge", () => {
	it("prints a shields.io endpoint for the codebase score", () => {
		const { code, stdout } = runCli(failingRepo().root, ["--format", "badge"]);
		expect(code).toBe(1);
		expect(JSON.parse(stdout)).toEqual({
			schemaVersion: 1,
			label: "code-ratchet",
			message: expect.stringMatching(/^(10|\d\.\d\d)$/),
			color: expect.any(String),
		});
	});

	it("shows 10 when every source file scores 10", () => {
		const repo = repoWith({ [alpha]: lang.clean("alpha") });
		expect(JSON.parse(runCli(repo.root, ["--format", "badge"]).stdout).message).toBe("10");
	});
});

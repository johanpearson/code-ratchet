// The text and GitHub formats. JSON is checked by every other test.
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

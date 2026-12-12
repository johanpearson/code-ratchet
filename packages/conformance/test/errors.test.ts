// Exit code 2: the CLI could not run, so CI must not read it as a pass or a plain failure.
import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli.ts";
import { language } from "../src/languages.ts";
import { repoWith } from "../src/repo.ts";

const lang = language();

const repo = () => repoWith({ [lang.sourcePath("alpha")]: lang.clean("alpha") });

describe("exit code 2", () => {
	it("on an unknown option or format", () => {
		const root = repo().root;
		expect(runCli(root, ["--no-such-option"]).code).toBe(2);
		expect(runCli(root, ["--format", "xml"]).code).toBe(2);
	});

	it("on a base ref that does not exist, naming it", () => {
		const result = runCli(repo().root, [], { RATCHET_BASE: "no-such-ref" });
		expect(result.code).toBe(2);
		expect(result.stderr).toContain("no-such-ref");
	});

	it("on a config file that is not valid", () => {
		const root = repoWith({}, { threshold: "high" }).root;
		expect(runCli(root, []).code).toBe(2);
	});
});

describe("--help", () => {
	it("prints the usage and exits 0", () => {
		const result = runCli(repo().root, ["--help"]);
		expect(result.code).toBe(0);
		expect(result.stdout).toContain("--format");
	});
});

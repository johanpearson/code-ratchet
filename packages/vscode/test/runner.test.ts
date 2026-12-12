import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { ignoredPaths, repoRoot } from "../src/git.ts";
import { check, findCli, list, NotInstalledError } from "../src/runner.ts";

// The real CLI from packages/cli-js, run from source, against a temporary git repo.
// Vitest runs from the extension folder.
const cli = resolve("../cli-js/src/cli.ts");
let root = "";

beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), "ratchet-ext-"));
	const git = (...args: string[]) => execFileSync("git", args, { cwd: root });
	git("init", "-q", "-b", "main");
	git("config", "user.email", "test@example.invalid");
	git("config", "user.name", "test");
	writeFileSync(join(root, "code-ratchet.config.json"), JSON.stringify({ base: "main" }));
	writeFileSync(join(root, "a.ts"), "export const a = 1;\n");
	git("add", ".");
	git("commit", "-q", "-m", "base");
	writeFileSync(join(root, "a.ts"), "export function f(a, b, c, d, e) {\n\treturn a;\n}\n");
});

describe("check", () => {
	it("scores the file with the project's CLI and reads the result", async () => {
		const result = await check(
			{ cwd: root, files: [join(root, "a.ts")] },
			{ node: process.execPath, cli },
		);
		expect(result.base).toBe("main");
		expect(result.files).toMatchObject([
			{
				path: "a.ts",
				baseScore: 10,
				passed: false,
				findings: [{ rule: "too-many-parameters", line: 1 }],
			},
		]);
	});

	it("rejects with the CLI's message when it cannot run", async () => {
		const settings = { node: process.execPath, cli };
		await expect(check({ cwd: tmpdir(), files: [] }, settings)).rejects.toThrow();
	});
});

describe("list", () => {
	it("lists the files below the threshold with the codebase score", async () => {
		const result = await list(root, { node: process.execPath, cli });
		expect(result.below).toEqual([{ path: "a.ts", score: expect.any(Number) }]);
		expect(result.codebase).toBeLessThan(10);
	});
});

describe("repoRoot", () => {
	it("finds the repo root from a folder inside it", async () => {
		mkdirSync(join(root, "sub"), { recursive: true });
		expect(realpathSync.native(await repoRoot(join(root, "sub")))).toBe(realpathSync.native(root));
	});
});

describe("ignoredPaths", () => {
	it("finds the paths git ignores, and answers with none when nothing is ignored", async () => {
		writeFileSync(join(root, ".gitignore"), "dist/\n");
		const built = join(root, "dist", "a.js");
		expect(await ignoredPaths({ cwd: root, paths: [built, join(root, "a.ts")] })).toEqual(
			new Set([built]),
		);
		expect(await ignoredPaths({ cwd: root, paths: [join(root, "a.ts")] })).toEqual(new Set());
	});
});

describe("findCli", () => {
	it("uses the setting when given, and asks to install otherwise", () => {
		expect(findCli(root, { node: "node", cli: "/x/cli.js" })).toBe("/x/cli.js");
		expect(() => findCli(root, { node: "node", cli: "" })).toThrow(NotInstalledError);
	});
});

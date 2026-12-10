import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseBatch, readAllAt } from "../src/git-batch.ts";
import type { RepoPath, RepoRoot, Revision } from "../src/types.ts";

const paths = (...names: string[]) => names as RepoPath[];

describe("parseBatch", () => {
	it("reads each file's content by its byte size, and skips missing ones", () => {
		const out = Buffer.from(
			[
				"aaa blob 6\nconst\n\n",
				"x:gone.ts missing\n",
				// Two bytes in UTF-8: the size counts bytes, not characters.
				"bbb blob 3\né\n\n",
			].join(""),
		);
		const files = parseBatch(out, paths("a.ts", "gone.ts", "b.ts"));
		expect([...files]).toEqual([
			["a.ts", "const\n"],
			["b.ts", "é\n"],
		]);
	});
});

describe("readAllAt against a real repository", () => {
	it("reads every file at the commit with one git process", () => {
		const root = mkdtempSync(join(tmpdir(), "ratchet-batch-"));
		const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
		git("init", "-q", "-b", "main");
		git("config", "user.email", "test@example.invalid");
		git("config", "user.name", "test");
		writeFileSync(join(root, "a.ts"), "export const a = 1;\n");
		writeFileSync(join(root, "b c.ts"), "export const b = 2;\n");
		git("add", ".");
		git("commit", "-q", "-m", "base");
		writeFileSync(join(root, "a.ts"), "changed after the commit\n");
		const commit = git("rev-parse", "HEAD").trim() as Revision;
		const repo = { root: root as RepoRoot, roots: [] };
		const files = readAllAt(repo, commit, paths("a.ts", "b c.ts", "missing.ts"));
		expect(Object.fromEntries(files)).toEqual({
			"a.ts": "export const a = 1;\n",
			"b c.ts": "export const b = 2;\n",
		});
	});
});

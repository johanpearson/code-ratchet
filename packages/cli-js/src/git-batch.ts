// Reads many files at one commit through a single git process.
import { execFileSync } from "node:child_process";
import type { Repo } from "./git.ts";
import type { RepoPath, Revision } from "./types.ts";

/**
 * Many files at `commit`, read by one `git cat-file --batch` process instead of one `git show`
 * each: starting a process is slow, on Windows above all. A path missing at `commit` is left out.
 */
export function readAllAt(repo: Repo, commit: Revision, paths: RepoPath[]): Map<RepoPath, string> {
	const out = execFileSync("git", ["cat-file", "--batch"], {
		cwd: repo.root,
		input: paths.map((path) => `${commit}:${path}\n`).join(""),
		maxBuffer: 1024 * 1024 * 1024,
		stdio: ["pipe", "pipe", "pipe"],
	});
	return parseBatch(out, paths);
}

/** Reads `<oid> <type> <size>\n<content>\n`, or `<name> missing\n`, once per path in order. */
export function parseBatch(out: Buffer, paths: RepoPath[]): Map<RepoPath, string> {
	const files = new Map<RepoPath, string>();
	let at = 0;
	for (const path of paths) {
		const end = out.indexOf(0x0a, at);
		const header = out.toString("utf8", at, end).split(" ");
		at = end + 1;
		if (header.at(-1) === "missing") continue;
		const size = Number(header[2]);
		files.set(path, out.toString("utf8", at, at + size));
		at += size + 1;
	}
	return files;
}

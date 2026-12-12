// Temporary git repos: a `main` with a base commit, and a `work` branch checked out from it.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export interface Repo {
	root: string;
	git(...args: string[]): string;
	write(path: string, text: string): void;
	remove(path: string): void;
	commit(message: string): void;
}

export function makeRepo(): Repo {
	const root = mkdtempSync(join(tmpdir(), "ratchet-conformance-"));
	const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
	const repo: Repo = {
		root,
		git,
		write(path, text) {
			mkdirSync(dirname(join(root, path)), { recursive: true });
			writeFileSync(join(root, path), text);
		},
		remove: (path) => rmSync(join(root, path)),
		commit(message) {
			git("add", "-A");
			git("commit", "-q", "--allow-empty", "-m", message);
		},
	};
	git("init", "-q", "-b", "main");
	git("config", "user.email", "test@example.invalid");
	git("config", "user.name", "test");
	git("config", "commit.gpgsign", "false");
	return repo;
}

/** A repo whose `main` holds `files` and a config that compares with `main`; on branch `work`. */
export function repoWith(files: Record<string, string>, config: object = { base: "main" }): Repo {
	const repo = makeRepo();
	repo.write("code-ratchet.config.json", JSON.stringify(config));
	for (const [path, text] of Object.entries(files)) repo.write(path, text);
	repo.commit("base");
	repo.git("switch", "-q", "-c", "work");
	return repo;
}

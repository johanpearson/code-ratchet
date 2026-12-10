// Asks git where the repo root is. Nothing here imports `vscode`.
import { execFile } from "node:child_process";

/** The repo's root folder: the CLI's paths are relative to it. */
export function repoRoot(cwd: string): Promise<string> {
	return new Promise((resolve, reject) => {
		execFile("git", ["rev-parse", "--show-toplevel"], { cwd }, (error, stdout) => {
			if (error) reject(error);
			else resolve(stdout.trim());
		});
	});
}

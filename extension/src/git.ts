// The git questions the extension asks. Nothing here imports `vscode`.
import { execFile } from "node:child_process";

interface GitCall {
	cwd: string;
	args: string[];
	input?: string;
}

function git({ cwd, args, input }: GitCall): Promise<string> {
	return new Promise((resolve, reject) => {
		const child = execFile("git", args, { cwd }, (error, stdout) => {
			// `check-ignore` exits 1 when no path is ignored; that is an answer, not a failure.
			if (error && error.code !== 1) reject(error);
			else resolve(stdout);
		});
		child.stdin?.end(input ?? "");
	});
}

/** The repo's root folder: the CLI's paths are relative to it. */
export async function repoRoot(cwd: string): Promise<string> {
	return (await git({ cwd, args: ["rev-parse", "--show-toplevel"] })).trim();
}

/** The paths git ignores, such as build output: changes to them don't change any score. */
export async function ignoredPaths(request: {
	cwd: string;
	paths: string[];
}): Promise<Set<string>> {
	const { cwd, paths } = request;
	if (paths.length === 0) return new Set();
	// NUL-separated both ways: without -z, git quotes paths with backslashes, as on Windows.
	const out = await git({ cwd, args: ["check-ignore", "-z", "--stdin"], input: paths.join("\0") });
	return new Set(out.split("\0").filter(Boolean));
}

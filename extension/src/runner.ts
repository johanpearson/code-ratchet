// Runs the project's own code-ratchet, so the editor scores with the same version and config as
// CI. Nothing here imports `vscode`.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { type CheckResult, parseOutput } from "./output.ts";

export interface RunnerSettings {
	/** The node executable. */
	node: string;
	/** The CLI script; empty means the project's `node_modules/code-ratchet/dist/cli.js`. */
	cli: string;
}

export interface CheckRequest {
	/** The folder to run in; code-ratchet finds the repo root from there. */
	cwd: string;
	/** Absolute paths of the files to score. */
	files: string[];
}

/** code-ratchet is not installed in the project, and no path is set. */
export class NotInstalledError extends Error {
	override name = "NotInstalledError";
}

export function findCli(cwd: string, settings: RunnerSettings): string {
	if (settings.cli) return settings.cli;
	const local = join(cwd, "node_modules", "code-ratchet", "dist", "cli.js");
	if (!existsSync(local)) {
		throw new NotInstalledError(
			"code-ratchet is not installed in this project. Run `npm install --save-dev code-ratchet`, or set codeRatchet.cliPath.",
		);
	}
	return local;
}

/** Exit code 1 only means a file failed; the JSON is still complete. */
const COMPLETE = new Set([0, 1]);

function run(cwd: string, args: string[], settings: RunnerSettings): Promise<CheckResult> {
	const cli = findCli(cwd, settings);
	return new Promise((resolve, reject) => {
		execFile(
			settings.node,
			[cli, "--format", "json", ...args],
			{ cwd, maxBuffer: 16 * 1024 * 1024 },
			(error, stdout, stderr) => {
				const code = error ? (typeof error.code === "number" ? error.code : -1) : 0;
				if (!COMPLETE.has(code)) {
					reject(new Error(stderr.trim() || error?.message || `code-ratchet exited with ${code}`));
					return;
				}
				try {
					resolve(parseOutput(stdout));
				} catch (parseError) {
					reject(parseError);
				}
			},
		);
	});
}

/** Scores the given files against the base, changed or not. */
export function check(request: CheckRequest, settings: RunnerSettings): Promise<CheckResult> {
	return run(
		request.cwd,
		request.files.flatMap((file) => ["--file", file]),
		settings,
	);
}

/** Checks the changed files, and lists every file below the threshold. */
export function list(cwd: string, settings: RunnerSettings): Promise<CheckResult> {
	return run(cwd, ["--list"], settings);
}

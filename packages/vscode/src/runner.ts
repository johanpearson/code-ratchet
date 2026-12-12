// Runs the project's own code-ratchet, so the editor scores with the same version and config as
// CI: the npm package from node_modules, or the .NET tool from the project's tool manifest.
// Nothing here imports `vscode`.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { dotnetToolIn } from "./dotnet-tool.ts";
import { type CheckResult, parseOutput } from "./output.ts";

export interface RunnerSettings {
	/** The node executable. */
	node: string;
	/** The CLI script; empty means the project's `node_modules/code-ratchet/dist/cli.js`. */
	cli: string;
	/** The dotnet executable, for the .NET tool. */
	dotnet: string;
}

/** A program and the arguments that come before code-ratchet's own. */
export interface Command {
	program: string;
	args: string[];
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

/**
 * The code-ratchet to run: the one set in the settings, else the npm package in the project's
 * node_modules, else the .NET tool in the nearest tool manifest. When a project has both, the npm
 * package is used.
 */
export function findCommand(cwd: string, settings: RunnerSettings): Command {
	if (settings.cli) return { program: settings.node, args: [settings.cli] };
	const local = join(cwd, "node_modules", "code-ratchet", "dist", "cli.js");
	if (existsSync(local)) return { program: settings.node, args: [local] };
	// `--` ends dotnet's own options; code-ratchet ignores it.
	if (dotnetToolIn(cwd))
		return { program: settings.dotnet, args: ["tool", "run", "code-ratchet", "--"] };
	throw new NotInstalledError(
		"code-ratchet is not installed in this project. Run `npm install --save-dev code-ratchet`, or `dotnet tool install code-ratchet` for C#, or set codeRatchet.cliPath.",
	);
}

/** Exit code 1 only means a file failed; the JSON is still complete. */
const COMPLETE = new Set([0, 1]);

function run(cwd: string, args: string[], settings: RunnerSettings): Promise<CheckResult> {
	const command = findCommand(cwd, settings);
	return new Promise((resolve, reject) => {
		execFile(
			command.program,
			[...command.args, "--format", "json", ...args],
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

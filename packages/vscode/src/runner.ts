// Runs the project's own code-ratchet, so the editor scores with the same version and config as
// CI: the npm package from node_modules for JavaScript and TypeScript, and the .NET tool from the
// project's tool manifest for C#. A project with both gets both, merged.
// Nothing here imports `vscode`.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { dotnetToolIn } from "./dotnet-tool.ts";
import { mergeResults } from "./merge.ts";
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

/** The language a CLI scores: the npm package scores JavaScript and TypeScript, the .NET tool C#. */
export type Language = "javascript" | "csharp";

export interface Cli extends Command {
	language: Language;
}

/**
 * Every code-ratchet the project has: the one set in the settings or the npm package in its
 * node_modules for JavaScript and TypeScript, and the .NET tool in its tool manifest for C#.
 */
export function findClis(cwd: string, settings: RunnerSettings): Cli[] {
	const local = join(cwd, "node_modules", "code-ratchet", "dist", "cli.js");
	const script = settings.cli || (existsSync(local) ? local : undefined);
	const clis: Cli[] = [];
	if (script) clis.push({ language: "javascript", program: settings.node, args: [script] });
	// `--` ends dotnet's own options; code-ratchet ignores it.
	if (dotnetToolIn(cwd)) {
		clis.push({
			language: "csharp",
			program: settings.dotnet,
			args: ["tool", "run", "code-ratchet", "--"],
		});
	}
	if (clis.length > 0) return clis;
	throw new NotInstalledError(
		"code-ratchet is not installed in this project. Run `npm install --save-dev code-ratchet`, or `dotnet tool install code-ratchet` for C#, or set codeRatchet.cliPath.",
	);
}

/** The CLI for a file: its language's, or else the one there is, which skips what it doesn't score. */
function cliFor(file: string, clis: Cli[]): Cli {
	const language: Language = /\.cs$/i.test(file) ? "csharp" : "javascript";
	return clis.find((cli) => cli.language === language) ?? (clis[0] as Cli);
}

/** Exit code 1 only means a file failed; the JSON is still complete. */
const COMPLETE = new Set([0, 1]);

function run(command: Command, cwd: string, args: string[]): Promise<CheckResult> {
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

/** Runs each CLI with its arguments, and merges what they report. */
async function runAll(cwd: string, jobs: [Cli, string[]][]): Promise<CheckResult> {
	const results = await Promise.all(jobs.map(([cli, args]) => run(cli, cwd, args)));
	return mergeResults(results as [CheckResult, ...CheckResult[]]);
}

/** Which CLI scores which files, as `--file` arguments; with no files, every CLI its changes. */
export function runsFor(files: string[], clis: Cli[]): [Cli, string[]][] {
	const groups = new Map<Cli, string[]>();
	for (const file of files) {
		const cli = cliFor(file, clis);
		groups.set(cli, [...(groups.get(cli) ?? []), "--file", file]);
	}
	return groups.size > 0 ? [...groups] : clis.map((cli) => [cli, []]);
}

/** Scores the given files against the base, changed or not, each with its language's CLI. */
export function check(request: CheckRequest, settings: RunnerSettings): Promise<CheckResult> {
	return runAll(request.cwd, runsFor(request.files, findClis(request.cwd, settings)));
}

/** Checks the changed files, and lists every file below the threshold, with every CLI the project has. */
export function list(cwd: string, settings: RunnerSettings): Promise<CheckResult> {
	return runAll(
		cwd,
		findClis(cwd, settings).map((cli) => [cli, ["--list"]]),
	);
}

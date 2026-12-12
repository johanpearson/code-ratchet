// The CLI under test, from CONFORMANCE_CLI, so one suite checks every implementation. It is the
// command split on spaces, such as `dotnet code-ratchet`; by default, the built npm CLI.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const BUILT_JS_CLI = join(import.meta.dirname, "../../cli-js/dist/cli.js");

export interface Result {
	code: number | null;
	stdout: string;
	stderr: string;
}

function command(): string[] {
	const configured = process.env.CONFORMANCE_CLI?.trim();
	if (configured) return configured.split(/\s+/);
	if (!existsSync(BUILT_JS_CLI)) {
		throw new Error("Build the npm CLI first (pnpm build), or set CONFORMANCE_CLI.");
	}
	return [process.execPath, BUILT_JS_CLI];
}

/** Runs the CLI in `cwd`. `env` adds to the environment; RATCHET_BASE is cleared unless given. */
export function runCli(cwd: string, args: string[], env: Record<string, string> = {}): Result {
	const [program = "", ...prefix] = command();
	const { RATCHET_BASE: _, ...inherited } = process.env;
	const result = spawnSync(program, [...prefix, ...args], {
		cwd,
		encoding: "utf8",
		env: { ...inherited, ...env },
	});
	if (result.error) throw result.error;
	return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

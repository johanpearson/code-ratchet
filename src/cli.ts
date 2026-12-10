#!/usr/bin/env node
// `code-ratchet`: checks that this change makes no file's score worse. Exits 1 when a file got
// worse or a new file is below the threshold, and 2 when it cannot run (usage, config, base ref).
// Settings come from `code-ratchet.config.json` at the repo root, if there is one (config.ts).
import { parseCli, USAGE, UsageError } from "./args.ts";
import { CONFIG_FILE, ConfigError, loadConfig } from "./config.ts";
import { formatReport, type OutputLine } from "./format.ts";
import { findRepoRoot } from "./git.ts";
import { toRepoPath } from "./paths.ts";
import { BaseNotFoundError, runRatchet } from "./run.ts";

function write(lines: OutputLine[]): void {
	for (const line of lines) {
		if (line.stream === "stderr") console.error(line.text);
		else console.log(line.text);
	}
}

function fail(message: string): never {
	console.error(message);
	process.exit(2);
}

function main(): void {
	const options = parseCli(process.argv.slice(2));
	if (options.help) {
		console.log(USAGE);
		return;
	}
	const root = findRepoRoot();
	const config = loadConfig({ root, env: process.env });
	const files = options.files.map((file) => toRepoPath(root, file));
	const report = runRatchet({
		root,
		config,
		list: options.list,
		...(files.length ? { files } : {}),
	});
	write(formatReport(report, options));
	if (report.problems.length > 0) process.exitCode = 1;
}

try {
	main();
} catch (error) {
	if (error instanceof UsageError) fail(`${error.message}\n\n${USAGE}`);
	if (error instanceof ConfigError) fail(error.message);
	if (error instanceof BaseNotFoundError) {
		fail(
			`${error.message} Fetch it (in CI, check out the full history), or set \`base\` in ${CONFIG_FILE} or RATCHET_BASE.`,
		);
	}
	throw error;
}

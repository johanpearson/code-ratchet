// The command line. Unknown options fail loudly, because a misspelt flag that is ignored would
// silently change what CI checks.
import { parseArgs } from "node:util";
import { FORMATS, type Format } from "./format.ts";

export interface CliOptions {
	list: boolean;
	format: Format;
	help: boolean;
}

export const USAGE = `Usage: code-ratchet [--list] [--format text|json|github]

  --list            also list every file below the threshold, worst first
  --format <name>   text (default), json, or github (annotations for GitHub Actions)
  --help            show this message

Exit codes: 0 no file got worse, 1 a file got worse or a new file is below the threshold,
2 usage, config or base ref error. Settings: code-ratchet.config.json at the repo root.`;

/** A command line that cannot be run. The CLI prints the message and the usage, and exits 2. */
export class UsageError extends Error {
	override name = "UsageError";
}

const isFormat = (value: string): value is Format => (FORMATS as readonly string[]).includes(value);

export function parseCli(argv: string[]): CliOptions {
	let values: { list?: boolean; format?: string; help?: boolean };
	try {
		// pnpm passes a `--` separator through to the script; it carries no meaning here.
		({ values } = parseArgs({
			args: argv.filter((arg) => arg !== "--"),
			options: {
				list: { type: "boolean" },
				format: { type: "string" },
				help: { type: "boolean", short: "h" },
			},
			strict: true,
			allowPositionals: false,
		}));
	} catch (error) {
		throw new UsageError((error as Error).message);
	}
	const format = values.format ?? "text";
	if (!isFormat(format)) throw new UsageError(`Unknown format: ${format}`);
	return { list: values.list ?? false, format, help: values.help ?? false };
}

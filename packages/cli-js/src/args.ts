// The command line. Unknown options fail loudly, because a misspelt flag that is ignored would
// silently change what CI checks.
import { parseArgs } from "node:util";
import { FORMATS, type Format } from "./format.ts";

export interface CliOptions {
	list: boolean;
	format: Format;
	help: boolean;
	/** Score only these files, changed or not; as typed, relative to the current directory. */
	files: string[];
}

export const USAGE = `Usage: code-ratchet [--list] [--format text|json|github|badge] [--file <path>]...

  --list            also list every file below the threshold, worst first
  --format <name>   text (default), json, github (annotations for GitHub Actions), or badge
                    (shields.io endpoint JSON for the codebase score)
  --file <path>     score only this file against the base, changed or not; repeatable
  --help            show this message

Exit codes: 0 no file got worse, 1 a file got worse or a new file is below the threshold,
2 usage, config or base ref error. Settings: code-ratchet.config.json at the repo root.`;

/** A command line that cannot be run. The CLI prints the message and the usage, and exits 2. */
export class UsageError extends Error {
	override name = "UsageError";
}

const isFormat = (value: string): value is Format => (FORMATS as readonly string[]).includes(value);

export function parseCli(argv: string[]): CliOptions {
	let values: { list?: boolean; format?: string; help?: boolean; file?: string[] };
	try {
		// pnpm passes a `--` separator through to the script; it carries no meaning here.
		({ values } = parseArgs({
			args: argv.filter((arg) => arg !== "--"),
			options: {
				list: { type: "boolean" },
				format: { type: "string" },
				file: { type: "string", multiple: true },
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
	const files = values.file ?? [];
	if (format === "badge" && files.length > 0) {
		throw new UsageError("--format badge scores the whole codebase, so it can't take --file.");
	}
	return {
		list: values.list ?? false,
		format,
		help: values.help ?? false,
		files,
	};
}

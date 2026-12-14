// What a project tells `code-ratchet`: which folders to score, which files are source and which
// are tests, which to leave out, the rules it doesn't want, the score a new file must reach, and
// the ref to compare with. Everything has a
// default, so a project without a config file scores every source file git knows about.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { compileGlobs } from "./glob.ts";
import { RULE_IDS } from "./score.ts";
import { asRevision, type RepoPath, type RepoRoot, type Revision } from "./types.ts";

export const CONFIG_FILE = "code-ratchet.config.json";

/** Which files are scored, and which of those are tests. Paths are relative to the repo root. */
export interface FileRules {
	source: RegExp;
	test: RegExp;
	/** Files left out of scoring, from the `exclude` globs (glob.ts); absent when there are none. */
	exclude?: RegExp;
	/** Rules turned off, in source files and in tests; absent when none are. */
	off?: RulesOff;
}

export interface RulesOff {
	source: readonly string[];
	tests: readonly string[];
}

export interface RatchetConfig {
	roots: RepoPath[];
	files: FileRules;
	/** A new file must score at least this; only a file with no findings scores 10. */
	threshold: number;
	base: Revision;
}

export const DEFAULT_CONFIG: RatchetConfig = {
	/** "." is the whole repo: every file git tracks, plus untracked files it does not ignore. */
	roots: ["."] as RepoPath[],
	files: {
		source: /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/,
		test: /(^|\/)(test|tests|e2e|__tests__)\/|\.(test|spec)\.[a-z]+$/,
	},
	threshold: 10,
	base: asRevision("origin/main"),
};

/** A config file that cannot be used. The CLI reports the message and exits with code 2. */
export class ConfigError extends Error {
	override name = "ConfigError";
}

const pattern = z.string().transform((value, ctx) => {
	try {
		return new RegExp(value);
	} catch {
		ctx.addIssue({ code: "custom", message: `not a valid regular expression: ${value}` });
		return z.NEVER;
	}
});

const globs = z.array(z.string()).transform((patterns, ctx) => {
	if (patterns.length === 0) return undefined;
	const compiled = compileGlobs(patterns);
	for (const problem of compiled.problems ?? []) ctx.addIssue({ code: "custom", message: problem });
	return compiled.problems ? z.NEVER : compiled.matcher;
});

const OFF = z.literal("off");

/** `"off"`, or `{ "source": "off" }` and `{ "tests": "off" }` for one kind of file. */
const rules = z
	.record(
		z.string(),
		z.union([OFF, z.strictObject({ source: OFF.optional(), tests: OFF.optional() })]),
	)
	.superRefine((settings, ctx) => {
		for (const rule of Object.keys(settings)) {
			if (!RULE_IDS.includes(rule)) {
				ctx.addIssue({ code: "custom", message: `unknown rule: ${rule}`, path: [rule] });
			}
		}
	})
	.transform((settings): RulesOff | undefined => {
		const entries = Object.entries(settings);
		const offIn = (kind: "source" | "tests") =>
			entries.filter(([, value]) => value === "off" || value[kind] === "off").map(([rule]) => rule);
		const off = { source: offIn("source"), tests: offIn("tests") };
		return off.source.length + off.tests.length > 0 ? off : undefined;
	});

const ConfigFile = z.strictObject({
	roots: z.array(z.string().min(1)).min(1).optional(),
	source: pattern.optional(),
	test: pattern.optional(),
	exclude: globs.optional(),
	rules: rules.optional(),
	threshold: z.number().min(1).max(10).optional(),
	base: z.string().min(1).optional(),
});

/** Fills the defaults in under a parsed config file; throws a ConfigError if it is not valid. */
export function parseConfig(raw: unknown): RatchetConfig {
	const parsed = ConfigFile.safeParse(raw);
	if (!parsed.success) {
		throw new ConfigError(`${CONFIG_FILE} is not valid:\n${z.prettifyError(parsed.error)}`);
	}
	const file = parsed.data;
	return {
		roots: (file.roots as RepoPath[] | undefined) ?? DEFAULT_CONFIG.roots,
		files: {
			source: file.source ?? DEFAULT_CONFIG.files.source,
			test: file.test ?? DEFAULT_CONFIG.files.test,
			...(file.exclude ? { exclude: file.exclude } : {}),
			...(file.rules ? { off: file.rules } : {}),
		},
		threshold: file.threshold ?? DEFAULT_CONFIG.threshold,
		base: file.base ? asRevision(file.base) : DEFAULT_CONFIG.base,
	};
}

function readConfigFile(root: RepoRoot): unknown {
	let text: string;
	try {
		text = readFileSync(join(root, CONFIG_FILE), "utf8");
	} catch (err) {
		if ((err as NodeJS.ErrnoException).code === "ENOENT") return {};
		throw err;
	}
	try {
		return JSON.parse(text);
	} catch (err) {
		throw new ConfigError(`${CONFIG_FILE} is not valid JSON: ${(err as Error).message}`);
	}
}

export interface ConfigSource {
	root: RepoRoot;
	/** `RATCHET_BASE`, when set, wins over the file's `base`. */
	env: Record<string, string | undefined>;
}

/** Reads the config file at the repo root, if there is one. */
export function loadConfig({ root, env }: ConfigSource): RatchetConfig {
	const config = parseConfig(readConfigFile(root));
	return env.RATCHET_BASE ? { ...config, base: asRevision(env.RATCHET_BASE) } : config;
}

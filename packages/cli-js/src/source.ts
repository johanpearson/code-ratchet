// Which files are scored, which count as tests, and how one file's text becomes a score.
import { analyse } from "./analyse.ts";
import type { FileRules } from "./config.ts";
import type { Scored } from "./ratchet.ts";
import { scoreFile } from "./score.ts";
import type { RepoPath } from "./types.ts";

export interface SourceFile {
	path: RepoPath;
	text: string;
}

// A file marks itself generated with an `@generated` comment near the top.
const GENERATED = /@generated\b/;
// Type declarations hold no logic to score.
const DECLARATION = /\.d\.[mc]?ts$/;
// Installed packages are someone else's code, even in a repo whose .gitignore doesn't list them.
const DEPENDENCY = /(^|\/)node_modules\//;

const matches = (pattern: RegExp, path: RepoPath) => pattern.test(path);

export function isScored(path: RepoPath, rules: FileRules): boolean {
	return (
		matches(rules.source, path) &&
		!DECLARATION.test(path) &&
		!DEPENDENCY.test(path) &&
		!rules.exclude?.test(path)
	);
}

export function isTest(path: RepoPath, rules: FileRules): boolean {
	return matches(rules.test, path);
}

/** Undefined for a generated file, which is not scored. */
export function scoreSource(file: SourceFile, rules: FileRules): Scored | undefined {
	if (GENERATED.test(file.text.split("\n", 5).join("\n"))) return undefined;
	const test = isTest(file.path, rules);
	const off = test ? rules.off?.tests : rules.off?.source;
	return scoreFile(analyse(file.path, file.text, { closeDuplicates: !test }), { test, off });
}

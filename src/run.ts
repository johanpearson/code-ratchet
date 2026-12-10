// One run of the ratchet as data: what changed, what failed, and the codebase figures. Printing is
// left to format.ts, so the same report serves people, CI annotations and other tools.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type CodebaseScores, scoreCodebase } from "./codebase.ts";
import type { FileRules, RatchetConfig } from "./config.ts";
import {
	changedFiles,
	listFiles,
	listFilesAt,
	mergeBase,
	type Repo,
	readAt,
	readIfAt,
} from "./git.ts";
import { type Change, checkChanges, type Problem, type Scored } from "./ratchet.ts";
import { isScored, scoreSource } from "./source.ts";
import type { RepoPath, RepoRoot, Revision } from "./types.ts";

export interface RunOptions {
	root: RepoRoot;
	config: RatchetConfig;
	/** Also list the files below the threshold and the codebase figures at the base. */
	list: boolean;
	/**
	 * Score only these files, changed or not, and skip the codebase figures. An editor uses this
	 * to score the file open in it. Absent: score every file changed since the base.
	 */
	files?: RepoPath[];
}

export interface FileBelow {
	path: RepoPath;
	score: number;
}

export interface RatchetReport {
	/** The ref compared with, as configured, such as `origin/main`. */
	base: Revision;
	/** Where the branch left `base`. */
	mergeBase: Revision;
	threshold: number;
	/** Which files were scored: those changed since the base (the default), or those asked for. */
	scope?: "changes" | "files";
	changes: Change[];
	problems: Problem[];
	/** Every scored file below the threshold, worst first; with `files`, only among those. */
	below: FileBelow[];
	/** Absent with `files`. */
	codebase?: CodebaseScores;
	/** Only with `list`. */
	codebaseAtBase?: CodebaseScores;
}

/** The base ref is not in the local repository, so there is nothing to compare with. */
export class BaseNotFoundError extends Error {
	override name = "BaseNotFoundError";
}

interface Scope {
	repo: Repo;
	rules: FileRules;
}

function readNow({ repo }: Scope, path: RepoPath): string | undefined {
	try {
		return readFileSync(join(repo.root, path), "utf8");
	} catch (err) {
		// Listed by git but deleted in the working tree.
		if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
		throw err;
	}
}

function scoreNow(scope: Scope, path: RepoPath): Scored | undefined {
	const text = readNow(scope, path);
	return text === undefined ? undefined : scoreSource({ path, text }, scope.rules);
}

function changesSince(scope: Scope, base: Revision): Change[] {
	const { repo, rules } = scope;
	return changedFiles(repo, base)
		.filter((file) => isScored(file.path, rules))
		.flatMap((file) => {
			const now = scoreNow(scope, file.path);
			if (!now) return [];
			const before = file.basePath
				? scoreSource({ path: file.basePath, text: readAt(repo, base, file.basePath) }, rules)
				: undefined;
			return [{ path: file.path, now, ...(before ? { base: before } : {}) }];
		});
}

/**
 * The given files as they are now and at the base, whether or not they changed. A file renamed
 * since the base is compared with its old path, as in a full run.
 */
function givenFiles(scope: Scope, base: Revision, paths: RepoPath[]): Change[] {
	const changed = new Map(changedFiles(scope.repo, base).map((file) => [file.path, file]));
	return paths
		.filter((path) => isScored(path, scope.rules))
		.flatMap((path) => {
			const now = scoreNow(scope, path);
			if (!now) return [];
			const file = changed.get(path);
			const basePath = file ? file.basePath : path;
			const text = basePath && readIfAt(scope.repo, base, basePath);
			const before = text ? scoreSource({ path: basePath, text }, scope.rules) : undefined;
			return [{ path, now, ...(before ? { base: before } : {}) }];
		});
}

function scoredPaths({ repo, rules }: Scope): RepoPath[] {
	return listFiles(repo).filter((path) => isScored(path, rules));
}

function belowThreshold(scope: Scope, threshold: number): FileBelow[] {
	return scoredPaths(scope)
		.flatMap((path) => {
			const scored = scoreNow(scope, path);
			return scored && scored.score < threshold ? [{ path, score: scored.score }] : [];
		})
		.sort((a, b) => a.score - b.score);
}

function codebaseNow(scope: Scope): CodebaseScores {
	const files = scoredPaths(scope).flatMap((path) => {
		const text = readNow(scope, path);
		return text === undefined ? [] : [{ path, text }];
	});
	return scoreCodebase(files, scope.rules);
}

function codebaseAt(scope: Scope, commit: Revision): CodebaseScores {
	const { repo, rules } = scope;
	const files = listFilesAt(repo, commit)
		.filter((path) => isScored(path, rules))
		.map((path) => ({ path, text: readAt(repo, commit, path) }));
	return scoreCodebase(files, rules);
}

function belowAmong(changes: Change[], threshold: number): FileBelow[] {
	return changes
		.filter((change) => change.now.score < threshold)
		.map((change) => ({ path: change.path, score: change.now.score }))
		.sort((a, b) => a.score - b.score);
}

/** Scores the working tree against the base. Throws BaseNotFoundError if the base is missing. */
export function runRatchet({ root, config, list, files }: RunOptions): RatchetReport {
	const scope: Scope = { repo: { root, roots: config.roots }, rules: config.files };
	const commit = mergeBase(scope.repo, config.base);
	if (!commit) throw new BaseNotFoundError(`Cannot find ${config.base} to compare with.`);
	const { threshold } = config;
	const common = { base: config.base, mergeBase: commit, threshold };
	if (files) {
		const changes = givenFiles(scope, commit, files);
		const problems = checkChanges(changes, threshold);
		return { ...common, scope: "files", changes, problems, below: belowAmong(changes, threshold) };
	}
	const changes = changesSince(scope, commit);
	return {
		...common,
		scope: "changes",
		changes,
		problems: checkChanges(changes, threshold),
		below: belowThreshold(scope, threshold),
		codebase: codebaseNow(scope),
		...(list ? { codebaseAtBase: codebaseAt(scope, commit) } : {}),
	};
}

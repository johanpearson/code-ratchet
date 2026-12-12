// One figure for the whole codebase, so progress on a refactoring shows at a glance. Informational
// only: the gate stays per file.
import type { FileRules } from "./config.ts";
import { isTest, type SourceFile, scoreSource } from "./source.ts";
import type { RepoPath } from "./types.ts";

export interface FileSize {
	score: number;
	lines: number;
}

export interface CodebaseScore {
	files: number;
	/** Mean of file scores weighted by lines, so a large bad file counts for more. */
	weighted: number;
	mean: number;
	atTen: number;
}

export function codebaseScore(files: FileSize[]): CodebaseScore {
	const lines = files.reduce((sum, f) => sum + f.lines, 0);
	const weightedSum = files.reduce((sum, f) => sum + f.score * f.lines, 0);
	const scoreSum = files.reduce((sum, f) => sum + f.score, 0);
	return {
		files: files.length,
		weighted: lines === 0 ? 10 : weightedSum / lines,
		mean: files.length === 0 ? 10 : scoreSum / files.length,
		atTen: files.filter((f) => f.score >= 10).length,
	};
}

export interface CodebaseScores {
	source: CodebaseScore;
	tests: CodebaseScore;
}

export const lineCount = (text: string) => text.split(/\r?\n/).length;

/** A file's score and size, already worked out. */
export interface SizedFile {
	path: RepoPath;
	score: number;
	lines: number;
}

/** Sums up files already scored: source and tests separately. */
export function summarizeCodebase(files: SizedFile[], rules: FileRules): CodebaseScores {
	const tests = files.filter((file) => isTest(file.path, rules));
	const source = files.filter((file) => !isTest(file.path, rules));
	return { source: codebaseScore(source), tests: codebaseScore(tests) };
}

/** Scores source and tests separately; generated files are not scored, so they are left out. */
export function scoreCodebase(files: SourceFile[], rules: FileRules): CodebaseScores {
	const sized = files.flatMap((file) => {
		const scored = scoreSource(file, rules);
		return scored ? [{ path: file.path, score: scored.score, lines: lineCount(file.text) }] : [];
	});
	return summarizeCodebase(sized, rules);
}

// One figure for the whole codebase, so progress on a refactoring shows at a glance. Informational
// only: the gate stays per file.
import type { FileRules } from "./config.ts";
import type { Scored } from "./ratchet.ts";
import { isTest, type SourceFile, scoreSource } from "./source.ts";
import type { RepoPath } from "./types.ts";

export interface FileSize {
	score: number;
	lines: number;
	/** Its findings accepted with a `code-ratchet-ignore` comment. */
	suppressed?: number;
}

export interface CodebaseScore {
	files: number;
	/** The files' lines, which weigh their scores: so a tool can combine two codebases. */
	lines: number;
	/** Mean of file scores weighted by lines, so a large bad file counts for more. */
	weighted: number;
	mean: number;
	atTen: number;
	/** Findings accepted with a `code-ratchet-ignore` comment, which cost nothing. */
	suppressed: number;
}

export function codebaseScore(files: FileSize[]): CodebaseScore {
	const lines = files.reduce((sum, f) => sum + f.lines, 0);
	const weightedSum = files.reduce((sum, f) => sum + f.score * f.lines, 0);
	const scoreSum = files.reduce((sum, f) => sum + f.score, 0);
	return {
		files: files.length,
		lines,
		weighted: lines === 0 ? 10 : weightedSum / lines,
		mean: files.length === 0 ? 10 : scoreSum / files.length,
		atTen: files.filter((f) => f.score >= 10).length,
		suppressed: files.reduce((sum, f) => sum + (f.suppressed ?? 0), 0),
	};
}

export interface CodebaseScores {
	source: CodebaseScore;
	tests: CodebaseScore;
}

export const lineCount = (text: string) => text.split(/\r?\n/).length;

/** A file's score and size, already worked out. */
export interface SizedFile extends FileSize {
	path: RepoPath;
}

/** A scored file's size and its suppressed findings, for the codebase figures. */
export function sized(path: RepoPath, text: string, scored: Scored): SizedFile {
	const suppressed = scored.findings.filter((finding) => finding.suppressed).length;
	return { path, score: scored.score, lines: lineCount(text), suppressed };
}

/** Sums up files already scored: source and tests separately. */
export function summarizeCodebase(files: SizedFile[], rules: FileRules): CodebaseScores {
	const tests = files.filter((file) => isTest(file.path, rules));
	const source = files.filter((file) => !isTest(file.path, rules));
	return { source: codebaseScore(source), tests: codebaseScore(tests) };
}

/** Scores source and tests separately; generated files are not scored, so they are left out. */
export function scoreCodebase(files: SourceFile[], rules: FileRules): CodebaseScores {
	const all = files.flatMap((file) => {
		const scored = scoreSource(file, rules);
		return scored ? [sized(file.path, file.text, scored)] : [];
	});
	return summarizeCodebase(all, rules);
}

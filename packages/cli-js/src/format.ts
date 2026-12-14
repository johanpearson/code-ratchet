// Turns a report into output. Text is for people, JSON for other tools, GitHub annotations put
// each finding on the pull request diff, and the badge is shields.io's endpoint JSON. Problems go to stderr in text mode, as they always have.
import { badgeFor } from "./badge.ts";
import type { CodebaseScore, CodebaseScores } from "./codebase.ts";
import type { Problem } from "./ratchet.ts";
import type { RatchetReport } from "./run.ts";
import type { Finding } from "./score.ts";

export const FORMATS = ["text", "json", "github", "badge"] as const;
export type Format = (typeof FORMATS)[number];

export interface OutputLine {
	stream: "stdout" | "stderr";
	text: string;
}

export interface FormatOptions {
	format: Format;
	/** List the files below the threshold and the codebase figures at the base. */
	list: boolean;
}

/** The JSON output's shape. Bump `schemaVersion` on any change that could break a reader. */
export interface JsonReport {
	schemaVersion: 1;
	passed: boolean;
	base: string;
	mergeBase: string;
	threshold: number;
	files: JsonFile[];
	below: { path: string; score: number }[];
	/** Absent when only given files were scored (`--file`). */
	codebase?: CodebaseScores;
	codebaseAtBase?: CodebaseScores;
}

export interface JsonFile {
	path: string;
	score: number;
	/** The score at the merge base; null for a new file. */
	baseScore: number | null;
	passed: boolean;
	/** Why the file failed; null when it passed. */
	problem: string | null;
	findings: Finding[];
}

const out = (text: string): OutputLine => ({ stream: "stdout", text });
const err = (text: string): OutputLine => ({ stream: "stderr", text });

/** The findings that cost points; suppressed ones are only in the JSON and the codebase figures. */
const scoredFindings = (problem: Problem) => problem.findings.filter((f) => !f.suppressed);

function problemLines(problem: Problem): OutputLine[] {
	return [
		err(`\n${problem.path} ${problem.message}`),
		...scoredFindings(problem).map((f) =>
			err(`  ${problem.path}:${f.line}  ${f.rule}  ${f.message}  (−${f.penalty.toFixed(2)})`),
		),
	];
}

interface CodebaseFigures {
	label: string;
	scores: CodebaseScores;
}

function describe({ files, weighted, mean, atTen, suppressed }: CodebaseScore): string {
	const accepted = suppressed > 0 ? ` (${suppressed} finding(s) suppressed)` : "";
	return `${weighted.toFixed(2)} weighted by lines, ${mean.toFixed(2)} mean, ${atTen} of ${files} files at 10${accepted}`;
}

function codebaseLines({ label, scores }: CodebaseFigures): OutputLine[] {
	return [
		out(`${label} source: ${describe(scores.source)}`),
		out(`${label} tests: ${describe(scores.tests)}`),
	];
}

function textLines(report: RatchetReport, { list }: FormatOptions): OutputLine[] {
	const { base, threshold, changes, problems, below, codebase, codebaseAtBase } = report;
	const checked = report.scope === "files" ? "file(s)" : "changed file(s)";
	const where = report.scope === "files" ? "of them" : "in the repo";
	const summary = `${changes.length} ${checked} checked against ${base}; ${below.length} file(s) ${where} below ${threshold}.`;
	return [
		...problems.flatMap(problemLines),
		...(list ? below.map((file) => out(`${file.score.toFixed(2)}  ${file.path}`)) : []),
		...(codebase ? codebaseLines({ label: "Codebase", scores: codebase }) : []),
		...(codebaseAtBase
			? codebaseLines({ label: `Codebase at ${base}`, scores: codebaseAtBase })
			: []),
		problems.length > 0
			? err(`\nCode ratchet: ${problems.length} file(s) failed. ${summary}`)
			: out(`Code ratchet: no file got worse. ${summary}`),
	];
}

export function toJson(report: RatchetReport): JsonReport {
	const failed = new Map(report.problems.map((p) => [p.path, p.message]));
	return {
		schemaVersion: 1,
		passed: report.problems.length === 0,
		base: report.base,
		mergeBase: report.mergeBase,
		threshold: report.threshold,
		files: report.changes.map((change) => ({
			path: change.path,
			score: change.now.score,
			baseScore: change.base?.score ?? null,
			passed: !failed.has(change.path),
			problem: failed.get(change.path) ?? null,
			findings: change.now.findings,
		})),
		below: report.below,
		...(report.codebase ? { codebase: report.codebase } : {}),
		...(report.codebaseAtBase ? { codebaseAtBase: report.codebaseAtBase } : {}),
	};
}

// Workflow commands escape these characters; property values also escape `:` and `,`.
const escapeData = (text: string) =>
	text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
const escapeProperty = (text: string) =>
	escapeData(text).replaceAll(":", "%3A").replaceAll(",", "%2C");

function annotation(problem: Problem, finding: Finding): OutputLine {
	const file = escapeProperty(problem.path);
	const title = escapeProperty(`${finding.rule} (−${finding.penalty.toFixed(2)})`);
	return out(
		`::error file=${file},line=${finding.line},title=${title}::${escapeData(finding.message)}`,
	);
}

function githubLines(report: RatchetReport, options: FormatOptions): OutputLine[] {
	const annotations = report.problems.flatMap((problem) => [
		out(`::error file=${escapeProperty(problem.path)}::${escapeData(problem.message)}`),
		...scoredFindings(problem).map((finding) => annotation(problem, finding)),
	]);
	return [...annotations, ...textLines(report, options)];
}

function badgeLines(report: RatchetReport): OutputLine[] {
	// args.ts refuses `--format badge` with `--file`, the one way to get a report without figures.
	if (!report.codebase) throw new Error("The badge needs the codebase figures.");
	return [out(JSON.stringify(badgeFor(report.codebase.source)))];
}

const FORMATTERS: Record<Format, (report: RatchetReport, options: FormatOptions) => OutputLine[]> =
	{
		text: textLines,
		json: (report) => [out(JSON.stringify(toJson(report), null, 2))],
		github: githubLines,
		badge: badgeLines,
	};

export function formatReport(report: RatchetReport, options: FormatOptions): OutputLine[] {
	return FORMATTERS[options.format](report, options);
}

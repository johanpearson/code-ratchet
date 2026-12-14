// Findings a project has accepted, marked in the code with a comment and a reason. A comment that
// starts `code-ratchet-ignore <rule>[, <rule>…]: <reason>` covers the function right below it,
// and one that starts `code-ratchet-ignore-file` the whole file. This file reads the comments;
// suppressed.ts applies them to the findings. Every code-ratchet CLI reads these comments the
// same way; this file knows nothing of JavaScript.

/** A comment in the source, without its delimiters. */
export interface Comment {
	text: string;
	/** The 1-based lines it starts and ends on. */
	line: number;
	endLine: number;
}

/** A function's first and last line. */
export interface LineRange {
	line: number;
	end: number;
}

export interface Suppression {
	/** Where the comment is. */
	line: number;
	rules: string[];
	reason: string;
	/** `code-ratchet-ignore-file`: it covers every line. */
	wholeFile: boolean;
	/** The lines whose findings it covers: a function's, or for a file every line. */
	from: number;
	to: number;
	/** The functions nested in it, whose own findings it doesn't cover. */
	except: LineRange[];
}

export interface BadSuppression {
	line: number;
	problem: string;
}

export interface Suppressions {
	suppressions: Suppression[];
	invalid: BadSuppression[];
}

// Letters spelled out, as `\w` means more in some regex engines than in others.
const MARKER = /^code-ratchet-ignore(-file)?(?![A-Za-z0-9_-])/;
const RULES_AND_REASON = /^([a-z0-9-]+(?:\s*,\s*[a-z0-9-]+)*)\s*:\s*(\S[\s\S]*)$/;
/** What may stand between a comment and its function: blank lines, comments, decorators, attributes. */
const BETWEEN = /^\s*($|\/\/|\/\*|\*|@|\[)/;

export const NEEDS_REASON =
	"needs a rule id and a reason, as in code-ratchet-ignore long-function: why it is accepted";
export const NO_FUNCTION =
	"has no function right below it; put it on the line above the function, or use code-ratchet-ignore-file for the file";

/** A comment that starts with the marker, before its rules and reason are read. */
interface Marked {
	comment: Comment;
	wholeFile: boolean;
	body: string;
}

/** The file's text, for what lies between a comment and the function below it. */
export interface Source {
	lines: readonly string[];
	functions: readonly LineRange[];
}

/**
 * The suppression comments among `comments`, each tied to the function right below it or to the
 * file. Undefined when there are none, as in most files.
 */
export function readSuppressions(
	comments: readonly Comment[],
	source: Source,
): Suppressions | undefined {
	const marked = comments.flatMap(markedComment);
	if (marked.length === 0) return undefined;
	const result: Suppressions = { suppressions: [], invalid: [] };
	for (const read of marked.map((m) => readOne(m, source))) {
		if ("problem" in read) result.invalid.push(read);
		else result.suppressions.push(read);
	}
	return result;
}

/**
 * A comment's words, without the `*` or `/` a doc comment starts its lines with, so
 * `/** code-ratchet-ignore … *\/` reads as `// code-ratchet-ignore …` does.
 */
export function commentWords(text: string): string {
	return text
		.split("\n")
		.map((line) =>
			line
				.trim()
				.replace(/^[/*]+/, "")
				.replace(/\*+\/?$/, "")
				.trim(),
		)
		.filter((line) => line !== "")
		.join(" ");
}

function markedComment(comment: Comment): Marked[] {
	const text = commentWords(comment.text);
	const marker = MARKER.exec(text);
	if (!marker) return [];
	return [
		{ comment, wholeFile: marker[1] !== undefined, body: text.slice(marker[0].length).trim() },
	];
}

function readOne(
	{ comment, wholeFile, body }: Marked,
	source: Source,
): Suppression | BadSuppression {
	const [, rules, reason] = RULES_AND_REASON.exec(body) ?? [];
	if (!rules || !reason) return { line: comment.line, problem: NEEDS_REASON };
	const target = wholeFile ? WHOLE_FILE : functionBelow(source, comment.endLine);
	if (!target) return { line: comment.line, problem: NO_FUNCTION };
	return {
		line: comment.line,
		rules: rules.split(",").map((rule) => rule.trim()),
		reason: reason.replace(/\s+/g, " ").trim(),
		wholeFile,
		from: target.line,
		to: target.end,
		except: wholeFile ? [] : nestedIn(target, source.functions),
	};
}

const WHOLE_FILE: LineRange = { line: 1, end: Number.MAX_SAFE_INTEGER };

/**
 * The function right below `line`, with nothing but blank lines, comments, decorators and
 * attributes between; of two on the same line, the outer one.
 */
function functionBelow({ lines, functions }: Source, line: number): LineRange | undefined {
	const next = functions
		.filter((fn) => fn.line > line)
		.sort((a, b) => a.line - b.line || b.end - a.end)[0];
	if (!next) return undefined;
	const between = lines.slice(line, next.line - 1);
	return between.every((text) => BETWEEN.test(text)) ? next : undefined;
}

/** Functions that start inside `outer`, after its first line. */
function nestedIn(outer: LineRange, functions: readonly LineRange[]): LineRange[] {
	return functions.filter((fn) => fn.line > outer.line && fn.end <= outer.end);
}

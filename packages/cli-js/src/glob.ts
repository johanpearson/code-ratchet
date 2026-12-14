// The glob patterns of the `exclude` setting. Every code-ratchet CLI reads them the same way, so
// the syntax is a small, defined set rather than any one library's:
//   **   any number of folders, none included, when it is a whole path segment
//   *    any characters except `/`
//   ?    one character except `/`
// Everything else matches itself. A pattern matches the whole repo path, or a folder and all
// that is in it, so `src/legacy`, `src/legacy/` and `src/legacy/**` all exclude that folder. A
// leading `./` is the repo root, as no leading slash is.

/** A pattern as written in the config file, such as `src/legacy/**`. */
export type Glob = string;

export type Compiled = { matcher: RegExp; problems?: undefined } | { problems: string[] };

/** The patterns as one regular expression, or why some of them can't be used. */
export function compileGlobs(patterns: readonly Glob[]): Compiled {
	const problems = patterns.flatMap((pattern) => {
		const problem = problemWith(pattern);
		return problem ? [`${JSON.stringify(pattern)}: ${problem}`] : [];
	});
	if (problems.length > 0) return { problems };
	const sources = patterns.map((pattern) => sourceOf(normalized(pattern)));
	return { matcher: new RegExp(`^(?:${sources.join("|")})(?:/.*)?$`) };
}

/** Without a leading `./` or trailing slashes, which mean nothing more. */
const normalized = (pattern: Glob) => pattern.replace(/^(\.\/)+/, "").replace(/\/+$/, "");

function problemWith(pattern: Glob): string | undefined {
	if (normalized(pattern) === "") return "a pattern cannot be empty";
	if (pattern.startsWith("/")) return "patterns are relative to the repo root, without a leading /";
	if (pattern.startsWith("!")) return "negated patterns are not supported";
	if (pattern.includes("\\")) return "use / between folders";
	if (/[[\]{}]/.test(pattern)) return "only **, * and ? are supported";
	return undefined;
}

const SPECIAL: Record<string, string> = { "*": "[^/]*", "?": "[^/]" };

function sourceOf(pattern: Glob): string {
	const segments = pattern.split("/");
	const last = segments.length - 1;
	return segments
		.map((segment, i) => {
			// `a/**/b` also matches `a/b`: the folders, and the slash after them, are optional.
			if (segment === "**") return i === last ? ".*" : "(?:.*/)?";
			const source = segment.replace(/[.*+?^${}()|[\]\\]/g, (c) => SPECIAL[c] ?? `\\${c}`);
			return i === last ? source : `${source}/`;
		})
		.join("");
}

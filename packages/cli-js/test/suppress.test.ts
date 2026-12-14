import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config.ts";
import { scoreSource } from "../src/source.ts";
import type { RepoPath } from "../src/types.ts";

const nested = (name: string) => `function ${name}(a: number) {
	if (a) { if (a > 1) { if (a > 2) { if (a > 3) { return 4; } } } }
	return 0;
}
`;

function score(text: string, path = "src/a.ts") {
	const scored = scoreSource({ path: path as RepoPath, text }, DEFAULT_CONFIG.files);
	if (!scored) throw new Error("not scored");
	return scored;
}

/** Two copied, unrelated functions also have other findings, which are beside the point here. */
const rulesOf = (text: string) =>
	score(text)
		.findings.filter(({ rule }) => rule === "nesting-depth" || rule === "invalid-suppression")
		.map(({ rule, suppressed }) => (suppressed ? `${rule} (suppressed)` : rule));

describe("code-ratchet-ignore", () => {
	it("suppresses the rule in the next function: reported with its reason, at no cost", () => {
		const scored = score(
			`// code-ratchet-ignore nesting-depth: a lookup table, see #12\n${nested("f")}`,
		);
		expect(scored.score).toBe(10);
		expect(scored.findings).toEqual([
			expect.objectContaining({
				rule: "nesting-depth",
				line: 2,
				suppressed: true,
				reason: "a lookup table, see #12",
			}),
		]);
	});
});

describe("what a code-ratchet-ignore comment covers", () => {
	it.each([
		[
			"covers only the next function and the rules it names",
			`/* code-ratchet-ignore long-function, nesting-depth: by hand */\n${nested("f")}${nested("g")}`,
			["nesting-depth (suppressed)", "nesting-depth"],
		],
		[
			"suppresses nothing when the function has no finding for its rules",
			`// code-ratchet-ignore long-function: no\n${nested("f")}`,
			["nesting-depth"],
		],
		[
			"reaches the function past blank lines, comments and decorators",
			"class C {\n\t// code-ratchet-ignore nesting-depth: why\n\n\t// more\n\t@log\n\tm(a: number) {\n\t\tif (a) { if (a > 1) { if (a > 2) { if (a > 3) { return 4; } } } }\n\t\treturn 0;\n\t}\n}\n",
			["nesting-depth (suppressed)"],
		],
		[
			"is read from a doc comment",
			`/**\n * code-ratchet-ignore nesting-depth: a lookup table\n */\n${nested("f")}`,
			["nesting-depth (suppressed)"],
		],
		[
			"doesn't cover a function nested in the one below it",
			`// code-ratchet-ignore nesting-depth: the outer one only\nfunction outer() {\n\treturn ${nested("inner").replace("function inner", "function")};\n}\n`,
			["nesting-depth"],
		],
		[
			"covers the whole file with code-ratchet-ignore-file",
			`// code-ratchet-ignore-file nesting-depth: ported as is\n${nested("f")}${nested("g")}`,
			["nesting-depth (suppressed)", "nesting-depth (suppressed)"],
		],
		[
			"can't suppress an invalid suppression",
			`// code-ratchet-ignore-file invalid-suppression: no\n// code-ratchet-ignore nesting-depth\n${nested("f")}`,
			["invalid-suppression", "invalid-suppression", "nesting-depth"],
		],
		[
			"ignores comments that only mention it, and strings that look like it",
			`// see code-ratchet-ignore in the README\nconst s = "// code-ratchet-ignore x";\n// code-ratchet-ignored\n${nested("f")}`,
			["nesting-depth"],
		],
	])("%s", (_, text, expected) => {
		expect(rulesOf(text)).toEqual(expected);
	});
});

describe("a code-ratchet-ignore comment that can't be used", () => {
	it.each([
		["no reason", "// code-ratchet-ignore nesting-depth", /needs a rule id and a reason/],
		["an empty reason", "// code-ratchet-ignore nesting-depth:   ", /needs a rule id and a reason/],
		["no rule", "// code-ratchet-ignore: because", /needs a rule id and a reason/],
		["an unknown rule", "// code-ratchet-ignore deep-nesting: why", /unknown rule: deep-nesting/],
		[
			"a rule about the whole file",
			"// code-ratchet-ignore long-file: why",
			/use code-ratchet-ignore-file/,
		],
		[
			"code between it and the function",
			"// code-ratchet-ignore nesting-depth: why\nconst x = 1;",
			/right below it/,
		],
	])("reports a comment with %s as a finding, and suppresses nothing", (_, comment, message) => {
		const scored = score(`${comment}\n${nested("f")}`);
		expect(scored.findings.filter((f) => f.rule !== "unrelated-groups")).toEqual([
			expect.objectContaining({
				rule: "invalid-suppression",
				line: 1,
				message: expect.stringMatching(message),
			}),
			expect.objectContaining({ rule: "nesting-depth" }),
		]);
		expect(scored.findings.some((f) => f.suppressed)).toBe(false);
	});

	it("reports a comment with no function after it", () => {
		const scored = score(`${nested("f")}// code-ratchet-ignore nesting-depth: why\n`);
		expect(scored.findings.map((f) => f.rule)).toEqual(["nesting-depth", "invalid-suppression"]);
		expect(scored.score).toBeLessThan(10);
	});
});

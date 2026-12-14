import { describe, expect, it } from "vitest";
import { compileGlobs } from "../src/glob.ts";

function matcher(patterns: string[]): RegExp {
	const compiled = compileGlobs(patterns);
	if (compiled.problems) throw new Error(compiled.problems.join("; "));
	return compiled.matcher;
}

const matches = (pattern: string, path: string) => matcher([pattern]).test(path);

describe("exclude globs", () => {
	it.each([
		["src/legacy/**", "src/legacy/a.ts", true],
		["src/legacy/**", "src/legacy/deep/b.ts", true],
		["src/legacy/**", "src/legacyx/a.ts", false],
		["src/legacy", "src/legacy/deep/b.ts", true],
		["src/legacy", "lib/src/legacy/a.ts", false],
		["src/legacy/", "src/legacy/deep/b.ts", true],
		["./src/legacy", "src/legacy/a.ts", true],
		["**/*.stories.tsx", "Button.stories.tsx", true],
		["**/*.stories.tsx", "src/ui/Button.stories.tsx", true],
		["**/*.stories.tsx", "src/ui/Button.tsx", false],
		["**/Migrations/**", "src/Data/Migrations/0001_Init.cs", true],
		["**/Migrations/**", "src/Data/MigrationsOld/a.cs", false],
		["src/*.ts", "src/a.ts", true],
		["src/*.ts", "src/deep/a.ts", false],
		["src/a/**/b.ts", "src/a/b.ts", true],
		["src/a/**/b.ts", "src/a/x/y/b.ts", true],
		["src/?.ts", "src/a.ts", true],
		["src/?.ts", "src/ab.ts", false],
		["src/a+b.ts", "src/a+b.ts", true],
		["src/a.ts", "src/axts", false],
		["**", "anything/at/all.ts", true],
	])("%s on %s is %s", (pattern, path, expected) => {
		expect(matches(pattern, path)).toBe(expected);
	});

	it("matches any of several patterns", () => {
		const exclude = matcher(["a/**", "**/*.g.ts"]);
		expect(["a/x.ts", "b/y.g.ts"].map((path) => exclude.test(path))).toEqual([true, true]);
		expect(exclude.test("b/y.ts")).toBe(false);
	});

	it.each(["", "./", "/src/**", "!src/**", "src\\legacy", "src/[ab].ts", "src/*.{ts,tsx}"])(
		"refuses %j",
		(pattern) => {
			expect(compileGlobs(["ok/**", pattern]).problems).toHaveLength(1);
		},
	);
});

import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CONFIG_FILE, ConfigError, DEFAULT_CONFIG, loadConfig } from "../src/config.ts";
import { isScored, isTest, scoreSource } from "../src/source.ts";
import type { RepoPath, RepoRoot } from "../src/types.ts";

function repoWith(config?: string): RepoRoot {
	const root = mkdtempSync(join(tmpdir(), "ratchet-config-")) as RepoRoot;
	if (config !== undefined) writeFileSync(join(root, CONFIG_FILE), config);
	return root;
}

const load = (config?: string, env: Record<string, string> = {}) =>
	loadConfig({ root: repoWith(config), env });

const path = (value: string) => value as RepoPath;

describe("loadConfig", () => {
	it("uses the defaults when there is no config file", () => {
		expect(load()).toEqual(DEFAULT_CONFIG);
		expect(load("{}")).toEqual(DEFAULT_CONFIG);
	});

	it("scores JavaScript and TypeScript files anywhere in the repo by default", () => {
		const rules = DEFAULT_CONFIG.files;
		expect(DEFAULT_CONFIG.roots).toEqual(["."]);
		const scored = [
			"src/a.ts",
			"src/b.tsx",
			"lib/c.js",
			"d.mjs",
			"e.cjs",
			"f.mts",
			"g.cts",
			"h.jsx",
		];
		for (const file of scored) expect(isScored(path(file), rules)).toBe(true);
		const skipped = [
			"src/types.d.ts",
			"src/types.d.mts",
			"README.md",
			"data.json",
			"node_modules/pkg/index.js",
			"packages/app/node_modules/pkg/lib/a.ts",
		];
		for (const file of skipped) expect(isScored(path(file), rules)).toBe(false);
	});

	it("knows the usual test locations and names", () => {
		const rules = DEFAULT_CONFIG.files;
		const tests = [
			"test/a.ts",
			"tests/a.ts",
			"e2e/smoke.ts",
			"src/__tests__/a.js",
			"src/a.spec.tsx",
		];
		for (const file of tests) expect(isTest(path(file), rules)).toBe(true);
		expect(isTest(path("src/server.ts"), rules)).toBe(false);
	});

	it("takes roots, patterns, threshold and base from the file, and defaults the rest", () => {
		const config = load(
			JSON.stringify({ roots: ["src"], source: "\\.js$", test: "__tests__/", threshold: 8 }),
		);
		expect(config).toMatchObject({ roots: ["src"], threshold: 8, base: "origin/main" });
		expect(isScored(path("src/a.js"), config.files)).toBe(true);
		expect(isScored(path("src/a.ts"), config.files)).toBe(false);
		expect(isTest(path("src/__tests__/a.js"), config.files)).toBe(true);
		expect(load(JSON.stringify({ base: "origin/trunk" })).base).toBe("origin/trunk");
	});

	it("leaves out the files the exclude globs match, and nothing by default", () => {
		const { files } = load(JSON.stringify({ exclude: ["src/legacy/**", "**/*.stories.tsx"] }));
		const paths = ["src/legacy/old.ts", "src/ui/Button.stories.tsx", "src/ui/Button.tsx"];
		expect(paths.filter((file) => isScored(path(file), files))).toEqual(["src/ui/Button.tsx"]);
		expect(DEFAULT_CONFIG.files.exclude).toBeUndefined();
		expect(load(JSON.stringify({ exclude: [] }))).toEqual(DEFAULT_CONFIG);
	});

	it("turns rules off everywhere, or in source files or tests only", () => {
		const config = {
			"long-file": "off",
			"nested-blocks": { source: "off" },
			"nesting-depth": { tests: "off" },
		};
		const { files } = load(JSON.stringify({ rules: config }));
		expect(files.off).toEqual({
			source: ["long-file", "nested-blocks"],
			tests: ["long-file", "nesting-depth"],
		});
		const text =
			"export function f(a: number) {\n\tif (a) { if (a > 1) { if (a > 2) { if (a > 3) { return 4; } } } }\n\treturn 0;\n}\n";
		const rulesIn = (file: RepoPath) =>
			scoreSource({ path: file, text }, files)?.findings.map((f) => f.rule);
		expect(rulesIn(path("src/a.ts"))).toEqual(["nesting-depth"]);
		expect(rulesIn(path("test/a.test.ts"))).toEqual([]);
		expect(load(JSON.stringify({ rules: {} })).files.off).toBeUndefined();
	});

	it("lets RATCHET_BASE win over the file's base", () => {
		const config = JSON.stringify({ base: "origin/trunk" });
		expect(load(config, { RATCHET_BASE: "v1.0" }).base).toBe("v1.0");
		expect(load(undefined, { RATCHET_BASE: "v1.0" }).base).toBe("v1.0");
	});

	it.each([
		["broken JSON", "{ roots: [", /not valid JSON/],
		["an unknown key", JSON.stringify({ root: ["src"] }), /root/],
		["a bad pattern", JSON.stringify({ source: "(" }), /not a valid regular expression/],
		["a threshold over 10", JSON.stringify({ threshold: 11 }), /threshold/],
		["no roots", JSON.stringify({ roots: [] }), /roots/],
		["an exclude that is not a list", JSON.stringify({ exclude: "src/**" }), /exclude/],
		[
			"an unknown rule",
			JSON.stringify({ rules: { "deep-nesting": "off" } }),
			/unknown rule: deep-nesting/,
		],
		[
			"a rule that can't be turned off",
			JSON.stringify({ rules: { "invalid-suppression": "off" } }),
			/unknown rule/,
		],
		["a value other than off", JSON.stringify({ rules: { "long-file": "on" } }), /rules/],
		[
			"an unsupported glob",
			JSON.stringify({ exclude: ["src/*.{ts,tsx}"] }),
			/only \*\*, \* and \?/,
		],
	])("rejects %s with a ConfigError that says what is wrong", (_, config, message) => {
		expect(() => load(config)).toThrow(ConfigError);
		expect(() => load(config)).toThrow(message);
	});
});

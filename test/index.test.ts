import { describe, expect, it } from "vitest";
import type { RepoPath } from "../src/index.ts";
import * as api from "../src/index.ts";

describe("library API", () => {
	it("exports what an editor needs to score a file like the CLI does", () => {
		const scored = api.scoreSource(
			{ path: "src/a.ts" as RepoPath, text: "export function f(a, b, c, d, e) { return a; }\n" },
			api.DEFAULT_CONFIG.files,
		);
		expect(scored?.findings.map((f) => f.rule)).toEqual(["too-many-parameters"]);
		expect(api.parseConfig({ threshold: 8 }).threshold).toBe(8);
		expect(Object.keys(api).sort()).toEqual([
			"BaseNotFoundError",
			"CONFIG_FILE",
			"ConfigError",
			"DEFAULT_CONFIG",
			"FORMATS",
			"checkChanges",
			"formatReport",
			"isScored",
			"isTest",
			"loadConfig",
			"parseConfig",
			"runRatchet",
			"scoreSource",
			"toJson",
		]);
	});
});

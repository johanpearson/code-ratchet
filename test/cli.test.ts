import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { schemaErrors } from "./output-schema.ts";

const cli = join(import.meta.dirname, "../src/cli.ts");
let root = "";

const NESTED = `export function f(a: number) {
	if (a) { if (a > 1) { if (a > 2) { if (a > 3) { return 4; } } } }
	return 0;
}
`;

// A repo whose branch adds one clean file and one file with a finding.
beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), "ratchet-cli-"));
	const git = (...args: string[]) => execFileSync("git", args, { cwd: root });
	git("init", "-q", "-b", "main");
	git("config", "user.email", "test@example.invalid");
	git("config", "user.name", "test");
	writeFileSync(join(root, "kept.ts"), "export const a = 1;\n");
	git("add", ".");
	git("commit", "-q", "-m", "base");
	git("switch", "-q", "-c", "work");
	writeFileSync(join(root, "clean.ts"), "export const b = 2;\n");
	writeFileSync(join(root, "nested.ts"), NESTED);
});

function run(...args: string[]) {
	const result = spawnSync(process.execPath, [cli, ...args], {
		cwd: root,
		encoding: "utf8",
		env: { ...process.env, RATCHET_BASE: "main" },
	});
	return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe("code-ratchet", () => {
	it("fails a new file below 10 and exits 1", () => {
		const { code, stderr } = run();
		expect(code).toBe(1);
		expect(stderr).toContain("nested.ts is new and scores");
		expect(stderr).toContain("nesting-depth");
	});

	it("prints JSON that names the failing file", () => {
		const { code, stdout } = run("--format", "json", "--list");
		expect(code).toBe(1);
		const report = JSON.parse(stdout);
		expect(schemaErrors(report)).toEqual([]);
		expect(report.passed).toBe(false);
		expect(report.files.map((f: { path: string; passed: boolean }) => [f.path, f.passed])).toEqual([
			["clean.ts", true],
			["nested.ts", false],
		]);
		expect(report.codebaseAtBase.source.files).toBe(1);
	});

	it("prints GitHub annotations at the finding's line", () => {
		expect(run("--format", "github").stdout).toMatch(
			/^::error file=nested\.ts,line=1,title=nesting-depth/m,
		);
	});

	it("prints a shields.io badge for the codebase score", () => {
		const badge = JSON.parse(run("--format", "badge").stdout);
		expect(badge).toEqual({
			schemaVersion: 1,
			label: "code-ratchet",
			message: expect.stringMatching(/^\d+\.\d\d$/),
			color: expect.any(String),
		});
	});

	it("scores only the given files with --file, changed or not, and skips the codebase", () => {
		const { stdout } = run(
			"--format",
			"json",
			"--file",
			"kept.ts",
			"--file",
			join(root, "nested.ts"),
		);
		const report = JSON.parse(stdout);
		expect(schemaErrors(report)).toEqual([]);
		expect(
			report.files.map((f: { path: string; baseScore: number | null }) => [f.path, f.baseScore]),
		).toEqual([
			["kept.ts", 10],
			["nested.ts", null],
		]);
		expect(report.passed).toBe(false);
		expect(report.codebase).toBeUndefined();
	});

	it("compares a renamed --file with its old path", () => {
		execFileSync("git", ["mv", "kept.ts", "renamed.ts"], { cwd: root });
		const report = JSON.parse(run("--format", "json", "--file", "renamed.ts").stdout);
		execFileSync("git", ["mv", "renamed.ts", "kept.ts"], { cwd: root });
		expect(report.files).toMatchObject([{ path: "renamed.ts", baseScore: 10 }]);
	});

	it("skips a --file that the config does not score", () => {
		writeFileSync(join(root, "notes.md"), "# notes\n");
		const report = JSON.parse(run("--format", "json", "--file", "notes.md").stdout);
		expect(report.files).toEqual([]);
		expect(report.passed).toBe(true);
	});

	it("exits 2 with the usage on a bad option, and 0 with --help", () => {
		const bad = run("--format", "xml");
		expect(bad.code).toBe(2);
		expect(bad.stderr).toContain("Usage: code-ratchet");
		expect(run("--help")).toMatchObject({ code: 0 });
	});

	it("exits 2 when the base ref is missing", () => {
		const result = spawnSync(process.execPath, [cli], {
			cwd: root,
			encoding: "utf8",
			env: { ...process.env, RATCHET_BASE: "no-such-ref" },
		});
		expect(result.status).toBe(2);
		expect(result.stderr).toContain("Cannot find no-such-ref");
	});
});

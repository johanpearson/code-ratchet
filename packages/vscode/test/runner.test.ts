import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { dotnetToolIn } from "../src/dotnet-tool.ts";
import { ignoredPaths, repoRoot } from "../src/git.ts";
import { type Cli, check, findClis, list, NotInstalledError, runsFor } from "../src/runner.ts";

// The real CLI from packages/cli-js, run from source, against a temporary git repo.
// Vitest runs from the extension folder.
const cli = resolve("../cli-js/src/cli.ts");
const settings = { node: process.execPath, cli, dotnet: "dotnet" };
let root = "";

beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), "ratchet-ext-"));
	const git = (...args: string[]) => execFileSync("git", args, { cwd: root });
	git("init", "-q", "-b", "main");
	git("config", "user.email", "test@example.invalid");
	git("config", "user.name", "test");
	writeFileSync(join(root, "code-ratchet.config.json"), JSON.stringify({ base: "main" }));
	writeFileSync(join(root, "a.ts"), "export const a = 1;\n");
	git("add", ".");
	git("commit", "-q", "-m", "base");
	writeFileSync(join(root, "a.ts"), "export function f(a, b, c, d, e) {\n\treturn a;\n}\n");
});

describe("check", () => {
	it("scores the file with the project's CLI and reads the result", async () => {
		const result = await check({ cwd: root, files: [join(root, "a.ts")] }, settings);
		expect(result.base).toBe("main");
		expect(result.files).toMatchObject([
			{
				path: "a.ts",
				baseScore: 10,
				passed: false,
				findings: [{ rule: "too-many-parameters", line: 1 }],
			},
		]);
	});

	it("rejects with the CLI's message when it cannot run", async () => {
		await expect(check({ cwd: tmpdir(), files: [] }, settings)).rejects.toThrow();
	});
});

describe("list", () => {
	it("lists the files below the threshold with the codebase score", async () => {
		const result = await list(root, settings);
		expect(result.below).toEqual([{ path: "a.ts", score: expect.any(Number) }]);
		expect(result.codebase).toBeLessThan(10);
	});
});

describe("repoRoot", () => {
	it("finds the repo root from a folder inside it", async () => {
		mkdirSync(join(root, "sub"), { recursive: true });
		expect(realpathSync.native(await repoRoot(join(root, "sub")))).toBe(realpathSync.native(root));
	});
});

describe("ignoredPaths", () => {
	it("finds the paths git ignores, and answers with none when nothing is ignored", async () => {
		writeFileSync(join(root, ".gitignore"), "dist/\n");
		const built = join(root, "dist", "a.js");
		expect(await ignoredPaths({ cwd: root, paths: [built, join(root, "a.ts")] })).toEqual(
			new Set([built]),
		);
		expect(await ignoredPaths({ cwd: root, paths: [join(root, "a.ts")] })).toEqual(new Set());
	});
});

/**
 * A folder with a dotnet tool manifest that lists `tools`, and a sub-folder in it. The manifest is
 * in `.config`, as SDKs before .NET 10 put it, or in the folder itself, as .NET 10 does.
 */
function withManifest(
	tools: string[],
	at = ".config",
	folder = mkdtempSync(join(tmpdir(), "ratchet-manifest-")),
	isRoot = false,
): { folder: string; sub: string } {
	const entries = Object.fromEntries(
		tools.map((tool) => [tool, { version: "0.4.0", commands: [tool] }]),
	);
	mkdirSync(join(folder, at), { recursive: true });
	writeFileSync(
		join(folder, at, "dotnet-tools.json"),
		JSON.stringify({ version: 1, isRoot, tools: entries }),
	);
	const sub = join(folder, "src", "App");
	mkdirSync(sub, { recursive: true });
	return { folder, sub };
}

const NPM: Cli = { language: "javascript", program: "node", args: ["/x/cli.js"] };
const DOTNET: Cli = {
	language: "csharp",
	program: "dotnet",
	args: ["tool", "run", "code-ratchet", "--"],
};

describe("findClis", () => {
	const unset = { node: "node", cli: "", dotnet: "dotnet" };

	it("uses the setting when given, and asks to install otherwise", () => {
		expect(findClis(root, { ...unset, cli: "/x/cli.js" })).toEqual([NPM]);
		expect(() => findClis(root, unset)).toThrow(NotInstalledError);
	});

	it("runs the .NET tool when the nearest tool manifest lists it", () => {
		const { sub } = withManifest(["dotnet-ef", "Code-Ratchet"]);
		expect(dotnetToolIn(sub)).toBe(true);
		expect(findClis(sub, unset)).toEqual([DOTNET]);
	});

	it("finds a manifest at the folder's root, where .NET 10 creates it", () => {
		expect(dotnetToolIn(withManifest(["code-ratchet"], ".").sub)).toBe(true);
	});

	it("reads past a nearer manifest without code-ratchet, unless it is the root", () => {
		const { folder } = withManifest(["code-ratchet"]);
		const project = join(folder, "src", "App");
		withManifest(["dotnet-ef"], ".", project);
		expect(dotnetToolIn(project)).toBe(true);
		const rooted = join(folder, "src", "Rooted");
		withManifest(["dotnet-ef"], ".", rooted, true);
		expect(dotnetToolIn(rooted)).toBe(false);
	});

	it("ignores a manifest without code-ratchet", () => {
		expect(dotnetToolIn(withManifest(["dotnet-ef"]).sub)).toBe(false);
	});

	it("finds both in a project that has both", () => {
		const { folder } = withManifest(["code-ratchet"]);
		const local = join(folder, "node_modules", "code-ratchet", "dist");
		mkdirSync(local, { recursive: true });
		writeFileSync(join(local, "cli.js"), "");
		expect(findClis(folder, unset).map((cli) => [cli.language, cli.args[0]])).toEqual([
			["javascript", join(local, "cli.js")],
			["csharp", "tool"],
		]);
	});
});

describe("runsFor", () => {
	it("sends C# files to the .NET tool and the rest to the npm package", () => {
		expect(runsFor(["/r/a.ts", "/r/B.cs", "/r/c.js"], [NPM, DOTNET])).toEqual([
			[NPM, ["--file", "/r/a.ts", "--file", "/r/c.js"]],
			[DOTNET, ["--file", "/r/B.cs"]],
		]);
	});

	it("sends every file to the one CLI a project has, which skips what it doesn't score", () => {
		expect(runsFor(["/r/a.ts", "/r/B.cs"], [DOTNET])).toEqual([
			[DOTNET, ["--file", "/r/a.ts", "--file", "/r/B.cs"]],
		]);
	});

	it("runs every CLI on its changes when no file is given", () => {
		expect(runsFor([], [NPM, DOTNET])).toEqual([
			[NPM, []],
			[DOTNET, []],
		]);
	});
});

describe("the .NET tool", () => {
	it("is run through dotnet with code-ratchet's arguments after `--`", async () => {
		// A stand-in for dotnet that checks how it was called, then runs the npm CLI in its place.
		const bin = mkdtempSync(join(tmpdir(), "ratchet-dotnet-"));
		const fake = join(bin, "dotnet");
		writeFileSync(
			fake,
			`#!${process.execPath}
const [tool, run, name, separator, ...rest] = process.argv.slice(2);
if ([tool, run, name, separator].join(" ") !== "tool run code-ratchet --") process.exit(9);
const { status } = require("node:child_process").spawnSync(process.execPath, [${JSON.stringify(cli)}, ...rest], { stdio: "inherit" });
process.exit(status ?? 1);
`,
		);
		chmodSync(fake, 0o755);
		mkdirSync(join(root, ".config"), { recursive: true });
		writeFileSync(
			join(root, ".config", "dotnet-tools.json"),
			JSON.stringify({ tools: { "code-ratchet": {} } }),
		);
		const result = await check(
			{ cwd: root, files: [join(root, "a.ts")] },
			{ node: "node", cli: "", dotnet: fake },
		);
		expect(result.files).toMatchObject([{ path: "a.ts", passed: false }]);
	});
});

// Starts VS Code with the extension and a temporary repo, and runs suite.ts inside it. Needs a
// display: CI runs it under xvfb.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runTests } from "@vscode/test-electron";

const extensionDir = resolve(__dirname, "../../..");
const repoRoot = resolve(extensionDir, "../..");

function fixtureRepo(): string {
	const root = mkdtempSync(join(tmpdir(), "ratchet-e2e-"));
	const git = (...args: string[]) => execFileSync("git", args, { cwd: root });
	git("init", "-q", "-b", "main");
	git("config", "user.email", "test@example.invalid");
	git("config", "user.name", "test");
	writeFileSync(join(root, "code-ratchet.config.json"), JSON.stringify({ base: "main" }));
	writeFileSync(join(root, "a.ts"), "export const a = 1;\n");
	git("add", ".");
	git("commit", "-q", "-m", "base");
	writeFileSync(join(root, "a.ts"), "export function f(a, b, c, d, e) {\n\treturn a;\n}\n");
	// The extension runs the CLI from the built package, as it would from node_modules.
	const settings = {
		"codeRatchet.cliPath": join(repoRoot, "packages", "cli-js", "dist", "cli.js"),
	};
	execFileSync("mkdir", ["-p", join(root, ".vscode")]);
	writeFileSync(join(root, ".vscode", "settings.json"), JSON.stringify(settings));
	return root;
}

async function main(): Promise<void> {
	const workspace = fixtureRepo();
	await runTests({
		extensionDevelopmentPath: extensionDir,
		extensionTestsPath: resolve(__dirname, "suite.js"),
		launchArgs: [workspace, "--disable-extensions"],
	});
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});

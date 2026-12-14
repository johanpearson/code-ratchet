// Takes a README's VS Code screenshot: starts VS Code with the extension on a small demo repo,
// and screenshot-suite.ts arranges the window and captures it. Windows only, because the capture
// uses PowerShell. Run with `pnpm --filter code-ratchet-vscode screenshot`, or with `-- csharp`
// for the .NET tool's picture (demo.ts).
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { runTests } from "@vscode/test-electron";
import { type Demo, demoNamed } from "./demo.ts";

const extensionDir = resolve(__dirname, "../../..");
const repoRoot = resolve(extensionDir, "../..");
/** The folder name is in VS Code's window title, so the capture can find the window. */
const FOLDER = "acme-shop";

/** VS Code settings for a clean, light picture. */
const SETTINGS = {
	"workbench.colorTheme": "Default Light Modern",
	"workbench.startupEditor": "none",
	"workbench.tips.enabled": false,
	"workbench.layoutControl.enabled": false,
	"workbench.secondarySideBar.defaultVisibility": "hidden",
	"chat.commandCenter.enabled": false,
	"chat.disableAIFeatures": true,
	// A plain title, though VS Code still prefixes "[Extension Development Host]".
	// biome-ignore lint/suspicious/noTemplateCurlyInString: VS Code's own title variables.
	"window.title": "${activeEditorShort} - ${rootName}",
	"window.commandCenter": false,
	"editor.minimap.enabled": false,
	"editor.fontSize": 14,
	"editor.hover.delay": 0,
	"git.enabled": false,
	"breadcrumbs.enabled": false,
};

function demoRepo(demo: Demo): string {
	const root = join(mkdtempSync(join(tmpdir(), "ratchet-shot-")), FOLDER);
	const write = (files: Record<string, string>) => {
		for (const [path, text] of Object.entries(files)) {
			mkdirSync(dirname(join(root, path)), { recursive: true });
			writeFileSync(join(root, path), text);
		}
	};
	mkdirSync(root, { recursive: true });
	const git = (...args: string[]) => execFileSync("git", args, { cwd: root });
	git("init", "-q", "-b", "main");
	git("config", "user.email", "demo@example.invalid");
	git("config", "user.name", "demo");
	demo.install?.(root);
	write({ "code-ratchet.config.json": JSON.stringify({ base: "main" }), ...demo.base });
	git("add", ".");
	git("commit", "-q", "-m", "base");
	write(demo.changed);
	const settings = { ...SETTINGS, ...demo.settings };
	write({ ".vscode/settings.json": JSON.stringify(settings, null, "\t") });
	return root;
}

async function main(): Promise<void> {
	const name = process.argv[2] ?? "typescript";
	const demo = demoNamed(name);
	const workspace = demoRepo(demo);
	await runTests({
		extensionDevelopmentPath: extensionDir,
		extensionTestsPath: resolve(__dirname, "screenshot-suite.js"),
		extensionTestsEnv: {
			SHOT_TITLE: FOLDER,
			SHOT_SCRIPT: resolve(extensionDir, "test", "e2e", "shot.ps1"),
			SHOT_OUT: resolve(repoRoot, "docs", "images", demo.image),
			SHOT_DEMO: name,
		},
		launchArgs: [workspace, "--disable-extensions"],
	});
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});

// Runs inside VS Code for screenshot.ts: opens the sidebar with the failing file expanded, puts
// the cursor on a finding with its hover showing, and captures the window.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import * as vscode from "vscode";
import type { Api } from "../../src/extension.ts";

interface ShotEnv {
	/** Part of the window title, to find the window. */
	title: string;
	/** shot.ps1, which resizes and captures the window. */
	script: string;
	/** Where the PNG goes. */
	out: string;
}

interface Target {
	file: string;
	/** 1-based, as code-ratchet reports it. */
	line: number;
	column: number;
}

/** Lets VS Code finish drawing after a change. */
const settle = () => new Promise((done) => setTimeout(done, 1000));

function shotEnv(): ShotEnv {
	const [title, script, out] = ["SHOT_TITLE", "SHOT_SCRIPT", "SHOT_OUT"].map((name) => {
		const value = process.env[name];
		if (!value) throw new Error(`${name} is not set; run this through screenshot.ts`);
		return value;
	});
	return { title: title ?? "", script: script ?? "", out: out ?? "" };
}

function shot(mode: "resize" | "capture", env: ShotEnv): string {
	const powershell = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", env.script];
	const args = ["-Title", env.title, "-Mode", mode, "-Out", env.out];
	return execFileSync("powershell", [...powershell, ...args])
		.toString()
		.trim();
}

async function openSidebar(): Promise<void> {
	const extension = vscode.extensions.getExtension<Api>("johanpearson.code-ratchet-vscode");
	const api = extension?.isActive ? extension.exports : await extension?.activate();
	await vscode.commands.executeCommand("workbench.view.extension.codeRatchet");
	await api?.listedPaths();
	await settle();
	await vscode.commands.executeCommand("codeRatchet.files.focus");
	// The first row is the "Got worse" group, open already; the file under it shows its findings.
	await vscode.commands.executeCommand("list.focusFirst");
	await vscode.commands.executeCommand("list.focusDown");
	await vscode.commands.executeCommand("list.expand");
	await settle();
}

/** Opens the file with the cursor on the target and the finding's hover showing. */
async function hoverAt(target: Target): Promise<void> {
	const folder = vscode.workspace.workspaceFolders?.[0];
	if (!folder) throw new Error("No workspace folder");
	const uri = vscode.Uri.file(join(folder.uri.fsPath, target.file));
	const editor = await vscode.window.showTextDocument(uri);
	for (let i = 0; i < 30 && !vscode.languages.getDiagnostics(uri).length; i++) await settle();
	const position = new vscode.Position(target.line - 1, target.column);
	editor.selection = new vscode.Selection(position, position);
	editor.revealRange(new vscode.Range(position, position));
	await settle();
	await vscode.commands.executeCommand("editor.action.showHover");
	await settle();
}

export async function run(): Promise<void> {
	const env = shotEnv();
	mkdirSync(dirname(env.out), { recursive: true });
	shot("resize", env);
	await settle();
	await openSidebar();
	await vscode.commands.executeCommand("notifications.clearAll");
	// The cursor on `total`, whose nesting finding is reported on its first line.
	await hoverAt({ file: "src/invoice.ts", line: 11, column: 17 });
	console.log(shot("capture", env));
}

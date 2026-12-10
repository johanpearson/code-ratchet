// Runs inside VS Code for screenshot.ts: opens the sidebar with the failing file expanded, puts
// the cursor on a finding with its hover showing, and captures the window.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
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

async function extensionApi(): Promise<Api | undefined> {
	const extension = vscode.extensions.getExtension<Api>("johanpearson.code-ratchet-vscode");
	return extension?.isActive ? extension.exports : await extension?.activate();
}

function workspaceFolder(): vscode.WorkspaceFolder {
	const folder = vscode.workspace.workspaceFolders?.[0];
	if (!folder) throw new Error("No workspace folder");
	return folder;
}

async function openSidebar(): Promise<void> {
	const api = await extensionApi();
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

/** A draft file, worst first, so the Overview's trend dips and recovers before the picture. */
const DRAFTS = [
	`export function rate(a, b, c, d, e, f) {
	if (a) { if (b) { if (c) { if (d) { return e; } } } }
	return f;
}
`,
	`export function rate(a: number, b: number): number {
	if (a > 0) { if (b > 0) { return a * b; } }
	return 0;
}
`,
	`export function rate(a: number, b: number): number {
	return a > 0 && b > 0 ? a * b : 0;
}
`,
];

/** Rescoring the repo waits 3 s for more changes, then takes a moment. */
const RESCORED_MS = 6000;

/**
 * Writes each draft, then deletes it, waiting each time for the whole-repo rescore, which adds a
 * point to the trend.
 */
async function buildTrend(): Promise<void> {
	const api = await extensionApi();
	// The first whole-repo list is the trend's first point.
	await api?.listedPaths();
	const folder = workspaceFolder();
	const draft = join(folder.uri.fsPath, "src", "rate.ts");
	const rescored = () => new Promise((done) => setTimeout(done, RESCORED_MS));
	for (const text of DRAFTS) {
		writeFileSync(draft, text);
		await rescored();
	}
	// Without the draft, the codebase is back below main, as invoice.ts got worse.
	rmSync(draft);
	await rescored();
}

/** Opens the file with the cursor on the target and the finding's hover showing. */
async function hoverAt(target: Target): Promise<void> {
	const folder = workspaceFolder();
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
	await buildTrend();
	await openSidebar();
	await vscode.commands.executeCommand("notifications.clearAll");
	// The cursor on `total`, whose nesting finding is reported on its first line.
	await hoverAt({ file: "src/invoice.ts", line: 11, column: 17 });
	console.log(shot("capture", env));
}

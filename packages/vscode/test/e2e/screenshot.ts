// Takes the README's VS Code screenshot: starts VS Code with the extension on a small demo repo,
// and screenshot-suite.ts arranges the window and captures it. Windows only, because the capture
// uses PowerShell. Run with `pnpm --filter code-ratchet-vscode screenshot`.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runTests } from "@vscode/test-electron";

const extensionDir = resolve(__dirname, "../../..");
const repoRoot = resolve(extensionDir, "../..");
/** The folder name is in VS Code's window title, so the capture can find the window. */
const FOLDER = "acme-shop";

const INVOICE = `export interface Line {
	price: number;
	quantity: number;
	taxable: boolean;
}

export function subtotal(lines: Line[]): number {
	return lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
}
`;

const TOTAL = `
export function total(lines: Line[], country: string): number {
	let sum = 0;
	for (const line of lines) {
		if (line.quantity > 0) {
			if (line.taxable) {
				if (country === "SE") {
					sum += subtotal([line]) * 1.25;
				} else {
					sum += subtotal([line]) * 1.2;
				}
			} else {
				sum += subtotal([line]);
			}
		}
	}
	return sum;
}
`;

const REPORT = `export function summarize(rows, columns, filter, sort, limit, format) {
	const out = [];
	for (const row of rows) {
		if (filter(row)) {
			for (const column of columns) {
				if (row[column] !== undefined) {
					out.push(format === "csv" ? String(row[column]) : JSON.stringify(row[column]));
				}
			}
		}
	}
	return sort ? out.sort().slice(0, limit) : out.slice(0, limit);
}
`;

/**
 * A clean file at 10. The codebase score is weighted by lines, so without it the lines added to
 * invoice.ts would lift the average above report.js and the picture would show a rise.
 */
const CART = `import type { Line } from "./invoice";

export class Cart {
	private readonly lines: Line[] = [];

	constructor(readonly currency: string) {}

	add(line: Line): void {
		this.lines.push(line);
	}

	remove(index: number): void {
		this.lines.splice(index, 1);
	}

	count(): number {
		return this.lines.reduce((count, line) => count + line.quantity, 0);
	}

	isEmpty(): boolean {
		return this.lines.length === 0;
	}

	taxable(): Line[] {
		return this.lines.filter((line) => line.taxable);
	}

	largest(): Line | undefined {
		const cost = (line: Line) => line.price * line.quantity;
		return [...this.lines].sort((a, b) => cost(b) - cost(a))[0];
	}

	clear(): void {
		this.lines.length = 0;
	}
}
`;

/** VS Code settings for a clean, light picture. */
const SETTINGS = {
	"codeRatchet.cliPath": join(repoRoot, "packages", "cli-js", "dist", "cli.js"),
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

function demoRepo(): string {
	const root = join(mkdtempSync(join(tmpdir(), "ratchet-shot-")), FOLDER);
	mkdirSync(join(root, "src"), { recursive: true });
	const git = (...args: string[]) => execFileSync("git", args, { cwd: root });
	git("init", "-q", "-b", "main");
	git("config", "user.email", "demo@example.invalid");
	git("config", "user.name", "demo");
	writeFileSync(join(root, "code-ratchet.config.json"), JSON.stringify({ base: "main" }));
	writeFileSync(join(root, "src", "invoice.ts"), INVOICE);
	writeFileSync(join(root, "src", "report.js"), REPORT);
	writeFileSync(join(root, "src", "cart.ts"), CART);
	git("add", ".");
	git("commit", "-q", "-m", "base");
	writeFileSync(join(root, "src", "invoice.ts"), INVOICE + TOTAL);
	mkdirSync(join(root, ".vscode"));
	writeFileSync(join(root, ".vscode", "settings.json"), JSON.stringify(SETTINGS, null, "\t"));
	return root;
}

async function main(): Promise<void> {
	const workspace = demoRepo();
	await runTests({
		extensionDevelopmentPath: extensionDir,
		extensionTestsPath: resolve(__dirname, "screenshot-suite.js"),
		extensionTestsEnv: {
			SHOT_TITLE: FOLDER,
			SHOT_SCRIPT: resolve(extensionDir, "test", "e2e", "shot.ps1"),
			SHOT_OUT: resolve(repoRoot, "docs", "images", "vscode.png"),
		},
		launchArgs: [workspace, "--disable-extensions"],
	});
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});

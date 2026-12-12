// The Overview panel above the file list: a webview that draws overview.ts's figures. The page's
// script is webview/overview-page.mts; this sends it the figures and says when to flash.
import { randomBytes } from "node:crypto";
import * as vscode from "vscode";
import type { Overview } from "./overview.ts";
import { type Pulse, pulseFor } from "./pulse.ts";

const BODY = `
<div id="empty">Scoring the codebase…</div>
<div id="overview" hidden>
	<div class="head">
		<div class="ring">
			<svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
				<circle id="ring-track" cx="42" cy="42" r="34"></circle>
				<circle id="ring-value" cx="42" cy="42" r="34"></circle>
			</svg>
			<div id="score"></div>
		</div>
		<div class="facts">
			<div>Codebase score</div>
			<div id="change"></div>
			<div id="summary"></div>
		</div>
	</div>
	<div class="section">
		<div class="caption">Trend, dashed line: the base</div>
		<svg class="trend" viewBox="0 0 300 48" preserveAspectRatio="none" aria-hidden="true">
			<line id="trend-base" x1="0" x2="300"></line>
			<polyline id="trend-line"></polyline>
		</svg>
		<div id="trend-note">The trend fills in as the score changes.</div>
	</div>
	<div class="section">
		<div class="caption">How the files score</div>
		<div id="buckets"></div>
	</div>
</div>`;

function html(webview: vscode.Webview, root: vscode.Uri): string {
	const nonce = randomBytes(16).toString("base64");
	const css = webview.asWebviewUri(vscode.Uri.joinPath(root, "media", "overview.css"));
	const script = webview.asWebviewUri(
		vscode.Uri.joinPath(root, "out", "webview", "overview-page.mjs"),
	);
	const csp = `default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}' ${webview.cspSource};`;
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<link rel="stylesheet" href="${css}">
</head>
<body>${BODY}
<script type="module" nonce="${nonce}" src="${script}"></script>
</body>
</html>`;
}

export class OverviewPanel implements vscode.WebviewViewProvider {
	private view: vscode.WebviewView | undefined;
	private current: Overview | null = null;

	constructor(private readonly root: vscode.Uri) {}

	resolveWebviewView(view: vscode.WebviewView): void {
		this.view = view;
		const roots = ["media", "out"].map((folder) => vscode.Uri.joinPath(this.root, folder));
		view.webview.options = { enableScripts: true, localResourceRoots: roots };
		view.webview.html = html(view.webview, this.root);
		// The page asks for the figures once it has loaded, and again each time it is shown.
		view.webview.onDidReceiveMessage(() => this.post(null));
		view.onDidDispose(() => {
			this.view = undefined;
		});
	}

	/** Shows new figures, flashing when something got worse or better. */
	show(next: Overview | null): void {
		const pulse = next ? pulseFor(this.current, next) : null;
		this.current = next;
		this.post(pulse);
	}

	private post(pulse: Pulse | null): void {
		void this.view?.webview.postMessage({ overview: this.current, pulse });
	}
}

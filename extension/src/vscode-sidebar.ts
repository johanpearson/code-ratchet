// The code-ratchet sidebar: the files below the threshold, each with its findings. What it shows
// is worked out in sidebar.ts; this adapts it to a VS Code tree.
import { join } from "node:path";
import * as vscode from "vscode";
import { repoRoot } from "./git.ts";
import { check, list, NotInstalledError, type RunnerSettings } from "./runner.ts";
import { type ItemSpec, type SidebarFile, sidebarView } from "./sidebar.ts";
import { findingEntries } from "./sidebar-findings.ts";

interface FileNode {
	kind: "file";
	file: SidebarFile;
	item: ItemSpec;
	uri: vscode.Uri;
}

interface FindingNode {
	kind: "finding";
	line: number;
	item: ItemSpec;
	uri: vscode.Uri;
	failing: boolean;
}

type Node = FileNode | FindingNode;

/** Which welcome text shows when the list is empty; `when` clauses in package.json read it. */
type ViewState = "loading" | "ready" | "notInstalled" | "error";

export interface SidebarHost {
	settings(): RunnerSettings;
	log(message: string): void;
	showOutput(): void;
}

/** The languages code-ratchet scores. */
export const SCORED_LANGUAGES = new Set([
	"typescript",
	"typescriptreact",
	"javascript",
	"javascriptreact",
]);

function setState(state: ViewState): void {
	void vscode.commands.executeCommand("setContext", "codeRatchet.view", state);
}

function openAt(uri: vscode.Uri, line?: number): vscode.Command {
	const position = new vscode.Position(Math.max(0, (line ?? 1) - 1), 0);
	const selection = new vscode.Range(position, position);
	return { title: "Open", command: "vscode.open", arguments: [uri, { selection }] };
}

function treeItem(spec: ItemSpec, collapsible: vscode.TreeItemCollapsibleState): vscode.TreeItem {
	const item = new vscode.TreeItem(spec.label, collapsible);
	item.description = spec.description;
	item.tooltip = spec.tooltip;
	return item;
}

const warning = () =>
	new vscode.ThemeIcon("warning", new vscode.ThemeColor("list.warningForeground"));

function fileTreeItem(node: FileNode): vscode.TreeItem {
	const item = treeItem(node.item, vscode.TreeItemCollapsibleState.Collapsed);
	item.resourceUri = node.uri;
	if (node.file.failing) item.iconPath = warning();
	item.contextValue = "file";
	return item;
}

function findingTreeItem(node: FindingNode): vscode.TreeItem {
	const item = treeItem(node.item, vscode.TreeItemCollapsibleState.None);
	item.iconPath = node.failing ? warning() : new vscode.ThemeIcon("info");
	item.command = openAt(node.uri, node.line);
	return item;
}

export class RatchetTree implements vscode.TreeDataProvider<Node> {
	private readonly changed = new vscode.EventEmitter<void>();
	readonly onDidChangeTreeData = this.changed.event;
	view: vscode.TreeView<Node> | undefined;

	constructor(private readonly host: SidebarHost) {
		setState("loading");
	}

	refresh(): void {
		this.changed.fire();
	}

	getTreeItem(node: Node): vscode.TreeItem {
		return node.kind === "file" ? fileTreeItem(node) : findingTreeItem(node);
	}

	getChildren(node?: Node): Promise<Node[]> | Node[] {
		if (!node) return this.files();
		return node.kind === "file" ? this.findings(node) : [];
	}

	/** The paths listed at the top level, for the e2e test. */
	async listedPaths(): Promise<string[]> {
		return (await this.files()).map((node) => node.file.path);
	}

	private folder(): string | undefined {
		return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
	}

	private async files(): Promise<FileNode[]> {
		const folder = this.folder();
		if (!folder) return [];
		try {
			const [root, result] = await Promise.all([
				repoRoot(folder),
				list(folder, this.host.settings()),
			]);
			const view = sidebarView(result);
			this.show(view.message, view.badge);
			setState("ready");
			return view.files.map(({ file, item }) => ({
				kind: "file",
				file,
				item,
				uri: vscode.Uri.file(join(root, file.path)),
			}));
		} catch (error) {
			this.fail(error);
			return [];
		}
	}

	private async findings(node: FileNode): Promise<FindingNode[]> {
		const folder = this.folder() ?? "";
		try {
			const result = await check({ cwd: folder, files: [node.uri.fsPath] }, this.host.settings());
			return findingEntries(result.files[0]?.findings ?? []).map(({ finding, item }) => ({
				kind: "finding",
				line: finding.line,
				item,
				uri: node.uri,
				failing: node.file.failing,
			}));
		} catch (error) {
			this.host.log(String(error instanceof Error ? error.message : error));
			return [];
		}
	}

	private show(message: string, failing: number): void {
		if (!this.view) return;
		this.view.message = message;
		this.view.badge = failing
			? { value: failing, tooltip: `${failing} file(s) got worse` }
			: undefined;
	}

	private fail(error: unknown): void {
		this.show("", 0);
		if (error instanceof NotInstalledError) {
			setState("notInstalled");
			return;
		}
		setState("error");
		this.host.log(String(error instanceof Error ? error.message : error));
	}
}

/** Refreshing after a burst of saves runs the whole-repo list once, not once per file. */
const REFRESH_DELAY_MS = 1000;

/** Runs `action` once, `delay` ms after the last of a burst of calls. */
function debounce(action: () => void, delay: number): vscode.Disposable & { call(): void } {
	let timer: ReturnType<typeof setTimeout> | undefined;
	return {
		call: () => {
			clearTimeout(timer);
			timer = setTimeout(action, delay);
		},
		dispose: () => clearTimeout(timer),
	};
}

/** Adds the sidebar, refreshed after saves and from its title bar. */
export function registerSidebar(context: vscode.ExtensionContext, host: SidebarHost): RatchetTree {
	const tree = new RatchetTree(host);
	tree.view = vscode.window.createTreeView("codeRatchet.files", { treeDataProvider: tree });
	const refreshSoon = debounce(() => tree.refresh(), REFRESH_DELAY_MS);
	const onSave = (document: vscode.TextDocument) =>
		SCORED_LANGUAGES.has(document.languageId) && refreshSoon.call();
	context.subscriptions.push(
		tree.view,
		refreshSoon,
		vscode.workspace.onDidSaveTextDocument(onSave),
		vscode.commands.registerCommand("codeRatchet.refresh", () => tree.refresh()),
		vscode.commands.registerCommand("codeRatchet.showOutput", () => host.showOutput()),
	);
	return tree;
}

// The code-ratchet sidebar: the files below the threshold, each with its findings. What it shows
// is worked out in sidebar.ts; this adapts it to a VS Code tree.
import { join } from "node:path";
import * as vscode from "vscode";
import { repoRoot } from "./git.ts";
import { withFile } from "./list-patch.ts";
import type { CheckResult, FileResult } from "./output.ts";
import { check, list, NotInstalledError, type RunnerSettings } from "./runner.ts";
import {
	type GroupKind,
	type ItemSpec,
	type SidebarFile,
	type SidebarGroup,
	sidebarView,
} from "./sidebar.ts";
import { findingEntries } from "./sidebar-findings.ts";

interface GroupNode {
	kind: "group";
	group: SidebarGroup;
	root: string;
}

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

type Node = GroupNode | FileNode | FindingNode;

/** The last whole-repo list, patched as single files are rescored. */
export interface Listing {
	root: string;
	result: CheckResult;
}

/** After files change on disk, how long to wait for more changes before scoring the repo again. */
const REFRESH_DELAY_MS = 3000;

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
	"csharp",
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

const GROUP_ICONS: Record<GroupKind, () => vscode.ThemeIcon> = {
	worse: warning,
	improved: () => new vscode.ThemeIcon("arrow-up", new vscode.ThemeColor("charts.green")),
	below: () => new vscode.ThemeIcon("list-ordered"),
};

function groupTreeItem(node: GroupNode): vscode.TreeItem {
	const expanded = node.group.kind === "below" ? "Collapsed" : "Expanded";
	const item = treeItem(node.group.item, vscode.TreeItemCollapsibleState[expanded]);
	item.iconPath = GROUP_ICONS[node.group.kind]();
	item.id = `group:${node.group.kind}`;
	return item;
}

function fileNodes(node: GroupNode): FileNode[] {
	return node.group.files.map(({ file, item }) => ({
		kind: "file",
		file,
		item,
		uri: vscode.Uri.file(join(node.root, file.path)),
	}));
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
	private readonly listed = new vscode.EventEmitter<Listing>();
	/** A new list, or the last one with a rescored file in it. */
	readonly onDidChangeListing = this.listed.event;
	view: vscode.TreeView<Node> | undefined;
	private listing: Listing | undefined;
	private loading: Promise<Listing | undefined> | undefined;
	private refreshTimer: ReturnType<typeof setTimeout> | undefined;

	constructor(private readonly host: SidebarHost) {
		setState("loading");
	}

	/** Scores the whole repo again. The old list stays on screen until the new one is ready. */
	refresh(): void {
		void this.load().then(() => this.changed.fire());
	}

	/**
	 * Scores the whole repo once files stop changing, so the codebase score catches up with
	 * edits; until then, update() keeps the list current.
	 */
	refreshSoon(): void {
		clearTimeout(this.refreshTimer);
		this.refreshTimer = setTimeout(() => this.refresh(), REFRESH_DELAY_MS);
	}

	/** Puts a freshly scored file in the list, without scoring the repo again. */
	update(files: FileResult[]): void {
		if (!this.listing || files.length === 0) return;
		const result = files.reduce(withFile, this.listing.result);
		this.setListing({ ...this.listing, result });
		this.changed.fire();
	}

	dispose(): void {
		clearTimeout(this.refreshTimer);
		this.changed.dispose();
		this.listed.dispose();
	}

	private setListing(listing: Listing): void {
		this.listing = listing;
		this.listed.fire(listing);
	}

	getTreeItem(node: Node): vscode.TreeItem {
		if (node.kind === "group") return groupTreeItem(node);
		return node.kind === "file" ? fileTreeItem(node) : findingTreeItem(node);
	}

	getChildren(node?: Node): Promise<Node[]> | Node[] {
		if (!node) return this.groups();
		if (node.kind === "group") return fileNodes(node);
		return node.kind === "file" ? this.findings(node) : [];
	}

	/** The paths listed, in every group, for the e2e test. */
	async listedPaths(): Promise<string[]> {
		const groups = await this.groups();
		return groups.flatMap((node) => node.group.files.map(({ file }) => file.path));
	}

	private folder(): string | undefined {
		return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
	}

	/** Runs the whole-repo list once at a time; callers during a run share it. */
	private load(): Promise<Listing | undefined> {
		this.loading ??= this.list().finally(() => {
			this.loading = undefined;
		});
		return this.loading;
	}

	private async list(): Promise<Listing | undefined> {
		const folder = this.folder();
		if (!folder) return undefined;
		try {
			const [root, result] = await Promise.all([
				repoRoot(folder),
				list(folder, this.host.settings()),
			]);
			this.setListing({ root, result });
			setState("ready");
		} catch (error) {
			this.fail(error);
		}
		return this.listing;
	}

	private async groups(): Promise<GroupNode[]> {
		const listing = this.listing ?? (await this.load());
		if (!listing) return [];
		const view = sidebarView(listing.result);
		this.show(view.message, view.badge);
		return view.groups.map((group) => ({ kind: "group", group, root: listing.root }));
	}

	/** A changed file's findings are in the list already; any other file is scored now. */
	private async findingsOf(node: FileNode): Promise<FileResult | undefined> {
		const known = this.listing?.result.files.find((file) => file.path === node.file.path);
		if (known) return known;
		const folder = this.folder() ?? "";
		const result = await check({ cwd: folder, files: [node.uri.fsPath] }, this.host.settings());
		return result.files[0];
	}

	private async findings(node: FileNode): Promise<FindingNode[]> {
		try {
			const file = await this.findingsOf(node);
			return findingEntries(file?.findings ?? []).map(({ finding, item }) => ({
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

/** Adds the sidebar, with a refresh button in its title bar. */
export function registerSidebar(context: vscode.ExtensionContext, host: SidebarHost): RatchetTree {
	const tree = new RatchetTree(host);
	tree.view = vscode.window.createTreeView("codeRatchet.files", { treeDataProvider: tree });
	context.subscriptions.push(
		tree,
		tree.view,
		vscode.commands.registerCommand("codeRatchet.refresh", () => tree.refresh()),
		vscode.commands.registerCommand("codeRatchet.showOutput", () => host.showOutput()),
	);
	return tree;
}

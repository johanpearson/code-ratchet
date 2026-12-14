// A demo repo for a README screenshot: what main holds, what the branch changed, the drafts that
// give the Overview a trend, and the finding whose hover the picture shows. One per language.
import { csharpDemo } from "./demo-csharp.ts";
import { typescriptDemo } from "./demo-typescript.ts";

export interface Target {
	file: string;
	/** 1-based, as code-ratchet reports it. */
	line: number;
	column: number;
}

export interface Demo {
	/** The PNG's name in docs/images. */
	image: string;
	/** Files on main, by path. */
	base: Record<string, string>;
	/** Files the branch changed, uncommitted. */
	changed: Record<string, string>;
	/** A file written in these versions, worst first, then deleted, so the trend dips and recovers. */
	draft: { path: string; texts: string[] };
	/** The finding to hover. */
	hover: Target;
	/** VS Code settings beyond the shared ones. */
	settings: Record<string, unknown>;
	/** Installs code-ratchet in the demo repo, when the extension can't be pointed at a build. */
	install?(root: string): void;
}

const DEMOS: Record<string, Demo> = { typescript: typescriptDemo, csharp: csharpDemo };

/** The demo SHOT_DEMO or the command line names; typescript by default. */
export function demoNamed(name = "typescript"): Demo {
	const demo = DEMOS[name];
	if (!demo) throw new Error(`No demo named ${name}; there are ${Object.keys(DEMOS).join(", ")}.`);
	return demo;
}

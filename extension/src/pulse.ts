// When the Overview panel flashes. No `vscode` import, so it is unit tested.
import type { Overview } from "./overview.ts";

export type Pulse = "worse" | "better";

/** Red when a file failed or the score fell since `before`, green when either got better. */
export function pulseFor(before: Overview | null, after: Overview): Pulse | null {
	if (!before) return null;
	if (after.failing > before.failing || after.score < before.score) return "worse";
	if (after.failing < before.failing || after.score > before.score) return "better";
	return null;
}

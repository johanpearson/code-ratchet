// Folds one freshly scored file into the last whole-repo list, so a save updates the sidebar
// without scoring the repo again. No `vscode` import, so it is unit tested.
import type { CheckResult, FileResult } from "./output.ts";

/**
 * The list with `file` in place of its old entry. The codebase scores stay as they were: they
 * need every file's size, so only a full run updates them.
 */
export function withFile(result: CheckResult, file: FileResult): CheckResult {
	const others = (entry: { path: string }) => entry.path !== file.path;
	const below = result.below.filter(others);
	if (file.score < result.threshold) below.push({ path: file.path, score: file.score });
	return {
		...result,
		files: [...result.files.filter(others), file],
		below: below.sort((a, b) => a.score - b.score),
	};
}

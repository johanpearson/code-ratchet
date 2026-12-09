// Paths arrive from the command line or an editor as absolute or cwd-relative text. The ratchet
// works with paths relative to the repo root, so they are converted once, here.
import { relative, resolve, sep } from "node:path";
import type { RepoPath, RepoRoot } from "./types.ts";

/** A path as typed on the command line or sent by an editor, relative to the repo root. */
export function toRepoPath(root: RepoRoot, input: string): RepoPath {
	return relative(root, resolve(input)).split(sep).join("/") as RepoPath;
}

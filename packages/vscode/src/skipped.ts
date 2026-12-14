// Files that are never scored, whatever opens or changes them. No `vscode` import, so it is unit
// tested.

/** Dependencies and build output: node_modules, git's own files, and .NET's bin and obj. */
const SKIPPED = /[\\/](node_modules|\.git|bin|obj)[\\/]/;

/**
 * True for a file in dependencies or build output. VS Code opens such files by itself, for
 * example on Go to Definition, and their findings belong to someone else's code.
 */
export const isSkipped = (path: string): boolean => SKIPPED.test(path);

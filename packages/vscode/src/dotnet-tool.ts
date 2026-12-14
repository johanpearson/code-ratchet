// Finds the code-ratchet .NET tool the way dotnet does: in the tool manifests from a folder
// upwards. A folder's manifest is `dotnet-tools.json` (where the .NET 10 SDK's
// `dotnet new tool-manifest` puts it) or `.config/dotnet-tools.json` (where earlier SDKs did).
// Nothing here imports `vscode`.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * Whether a tool manifest from `cwd` upwards lists code-ratchet. As dotnet does, it reads every
 * manifest on the way up, and stops after one marked `"isRoot": true`.
 */
export function dotnetToolIn(cwd: string): boolean {
	const manifests = manifestsIn(cwd).map(readManifest);
	if (manifests.some((manifest) => manifest.listsCodeRatchet)) return true;
	const parent = dirname(cwd);
	const last = parent === cwd || manifests.some((manifest) => manifest.isRoot);
	return !last && dotnetToolIn(parent);
}

function manifestsIn(folder: string): string[] {
	return [join(folder, "dotnet-tools.json"), join(folder, ".config", "dotnet-tools.json")].filter(
		(manifest) => existsSync(manifest),
	);
}

interface Manifest {
	listsCodeRatchet: boolean;
	isRoot: boolean;
}

/** Tool ids are case-insensitive, as on NuGet. A manifest that can't be read lists nothing. */
function readManifest(path: string): Manifest {
	try {
		const json = JSON.parse(readFileSync(path, "utf8")) as { tools?: object; isRoot?: boolean };
		const tools = Object.keys(json.tools ?? {});
		return {
			listsCodeRatchet: tools.some((name) => name.toLowerCase() === "code-ratchet"),
			isRoot: json.isRoot === true,
		};
	} catch {
		return { listsCodeRatchet: false, isRoot: false };
	}
}

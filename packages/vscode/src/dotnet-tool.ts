// Finds the code-ratchet .NET tool the way dotnet does: in the nearest `.config/dotnet-tools.json`
// from a folder upwards. Nothing here imports `vscode`.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** Whether the nearest tool manifest from `cwd` upwards lists code-ratchet. */
export function dotnetToolIn(cwd: string): boolean {
	const manifest = nearestManifest(cwd);
	return manifest !== undefined && listsCodeRatchet(manifest);
}

function nearestManifest(folder: string): string | undefined {
	const manifest = join(folder, ".config", "dotnet-tools.json");
	if (existsSync(manifest)) return manifest;
	const parent = dirname(folder);
	return parent === folder ? undefined : nearestManifest(parent);
}

/** Tool ids are case-insensitive, as on NuGet. */
function listsCodeRatchet(manifest: string): boolean {
	try {
		const tools = (JSON.parse(readFileSync(manifest, "utf8")) as { tools?: object }).tools ?? {};
		return Object.keys(tools).some((name) => name.toLowerCase() === "code-ratchet");
	} catch {
		return false;
	}
}

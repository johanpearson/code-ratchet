// A shields.io endpoint badge for the codebase score: https://shields.io/badges/endpoint-badge
// CI writes it somewhere public (such as a `badges` branch) and the README points shields.io at it.
import type { CodebaseScore } from "./codebase.ts";

/** The JSON shields.io's endpoint badge reads. */
export interface Badge {
	schemaVersion: 1;
	label: string;
	message: string;
	color: string;
}

// From the lowest score each colour needs; anything below the last is red.
const COLOURS: [minimum: number, colour: string][] = [
	[10, "brightgreen"],
	[9.5, "green"],
	[9, "yellowgreen"],
	[8, "yellow"],
	[7, "orange"],
];

/** Rounds down, so 9.996 shows as 9.99 and only a codebase that is all 10 shows 10. */
function display(score: number): string {
	// The epsilon keeps 9.2, stored as 9.1999…, from showing as 9.19.
	const floored = Math.floor(score * 100 + 1e-9) / 100;
	return floored >= 10 ? "10" : floored.toFixed(2);
}

const colourFor = (score: number) => COLOURS.find(([minimum]) => score >= minimum)?.[1] ?? "red";

/** The badge for the source files' score, weighted by lines (the figure the text output leads with). */
export function badgeFor(source: CodebaseScore): Badge {
	return {
		schemaVersion: 1,
		label: "code-ratchet",
		message: display(source.weighted),
		color: colourFor(source.weighted),
	};
}

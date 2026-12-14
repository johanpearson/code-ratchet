// A file's findings in the sidebar, in line order. No `vscode` import, so it is unit tested.
import type { Finding } from "./output.ts";
import type { ItemSpec } from "./sidebar.ts";

export interface FindingEntry {
	finding: Finding;
	item: ItemSpec;
}

const cost = (finding: Finding) =>
	finding.suppressed
		? `(suppressed: ${finding.reason ?? "no reason given"})`
		: `(−${finding.penalty.toFixed(2)})`;

/** Each finding leads with its message, then its rule and line. */
export function findingEntries(findings: readonly Finding[]): FindingEntry[] {
	return [...findings]
		.sort((a, b) => a.line - b.line)
		.map((finding) => ({
			finding,
			item: {
				label: finding.message,
				description: `${finding.rule}, line ${finding.line}${finding.suppressed ? ", suppressed" : ""}`,
				tooltip: `${finding.rule} on line ${finding.line}: ${finding.message} ${cost(finding)}`,
			},
		}));
}

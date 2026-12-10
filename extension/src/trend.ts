// The codebase score over the last runs, for the Overview panel. No `vscode` import, so it is
// unit tested.

/** How many scores the trend keeps. */
export const TREND_LENGTH = 20;

/** The trend with `score` added, unless it is the same as the last one. */
export function withScore(trend: readonly number[], score: number): number[] {
	const rounded = Math.round(score * 100) / 100;
	if (trend.at(-1) === rounded) return [...trend];
	return [...trend, rounded].slice(-TREND_LENGTH);
}

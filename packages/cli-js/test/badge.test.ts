import { describe, expect, it } from "vitest";
import { badgeFor } from "../src/badge.ts";

const source = (weighted: number) => ({
	files: 3,
	lines: 100,
	weighted,
	mean: weighted,
	atTen: 1,
	suppressed: 0,
});

describe("badgeFor", () => {
	it.each([
		[10, "10", "brightgreen"],
		[9.996, "9.99", "green"],
		[9.5, "9.50", "green"],
		[9.2, "9.20", "yellowgreen"],
		[8.4, "8.40", "yellow"],
		[7, "7.00", "orange"],
		[6.99, "6.99", "red"],
	])("shows %d as %s in %s", (weighted, message, color) => {
		expect(badgeFor(source(weighted))).toEqual({
			schemaVersion: 1,
			label: "code-ratchet",
			message,
			color,
		});
	});
});

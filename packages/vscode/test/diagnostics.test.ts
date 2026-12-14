import { describe, expect, it } from "vitest";
import { diagnosticsFor } from "../src/diagnostics.ts";
import type { FileResult } from "../src/output.ts";
import { findingEntries } from "../src/sidebar-findings.ts";
import { statusFor } from "../src/status.ts";

const finding = { rule: "nesting-depth", line: 7, message: "f: nested 4 deep", penalty: 0.4 };
const accepted = { ...finding, line: 2, suppressed: true, reason: "a lookup table" };

const file = (passed: boolean): FileResult => ({
	path: "src/a.ts",
	score: passed ? 10 : 9.6,
	baseScore: null,
	passed,
	problem: passed ? null : "is new",
	findings: [accepted, finding],
});

describe("diagnostics", () => {
	it("warns on a failing file's findings, informs on a passing one's", () => {
		expect(diagnosticsFor(file(false))[1]).toMatchObject({ line: 6, severity: "warning" });
		expect(diagnosticsFor(file(true))[1]).toMatchObject({ severity: "information" });
	});

	it("shows a suppressed finding as a hint with its reason, failing file or not", () => {
		for (const passed of [true, false]) {
			expect(diagnosticsFor(file(passed))[0]).toEqual({
				line: 1,
				message: "f: nested 4 deep (suppressed: a lookup table)",
				code: "nesting-depth",
				severity: "hint",
			});
		}
	});

	it("marks it suppressed in the sidebar and counts it apart in the status bar", () => {
		const [entry] = findingEntries([accepted]);
		expect(entry?.item.description).toBe("nesting-depth, line 2, suppressed");
		expect(entry?.item.tooltip).toContain("(suppressed: a lookup table)");
		expect(statusFor(file(false), { base: "main" }).tooltip).toContain(
			"1 finding(s), 1 suppressed",
		);
	});
});

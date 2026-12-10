import { describe, expect, it } from "vitest";
import { parseCli, UsageError } from "../src/args.ts";

describe("parseCli", () => {
	it("defaults to text without the list", () => {
		expect(parseCli([])).toEqual({ list: false, format: "text", help: false, files: [] });
	});

	it("reads --list, --format and --help, and ignores pnpm's -- separator", () => {
		expect(parseCli(["--", "--list", "--format", "json"])).toEqual({
			list: true,
			format: "json",
			help: false,
			files: [],
		});
		expect(parseCli(["--format=github", "-h"])).toMatchObject({ format: "github", help: true });
	});

	it("collects each --file", () => {
		expect(parseCli(["--file", "a.ts", "--file=b/c.ts"]).files).toEqual(["a.ts", "b/c.ts"]);
	});

	it.each([
		["an unknown option", ["--lsit"], /lsit/],
		["an unknown format", ["--format", "xml"], /Unknown format: xml/],
		["a positional argument", ["src"], /src/],
		["a badge of given files", ["--format", "badge", "--file", "a.ts"], /can't take --file/],
	])("rejects %s", (_, argv, message) => {
		expect(() => parseCli(argv)).toThrow(UsageError);
		expect(() => parseCli(argv)).toThrow(message);
	});
});

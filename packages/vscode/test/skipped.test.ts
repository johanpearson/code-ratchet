import { describe, expect, it } from "vitest";
import { isSkipped } from "../src/skipped.ts";

describe("isSkipped", () => {
	it("skips dependencies and build output, on either kind of separator", () => {
		expect(isSkipped("/repo/node_modules/pkg/index.js")).toBe(true);
		expect(isSkipped("C:\\repo\\node_modules\\pkg\\index.js")).toBe(true);
		expect(isSkipped("C:\\repo\\src\\Shop\\obj\\Debug\\Shop.AssemblyInfo.cs")).toBe(true);
		expect(isSkipped("/repo/src/Shop/bin/Release/Thing.cs")).toBe(true);
	});

	it("keeps source files, including ones whose names only contain those words", () => {
		expect(isSkipped("/repo/src/index.ts")).toBe(false);
		expect(isSkipped("/repo/src/node_modules.ts")).toBe(false);
		expect(isSkipped("/repo/src/objects/cart.ts")).toBe(false);
	});
});

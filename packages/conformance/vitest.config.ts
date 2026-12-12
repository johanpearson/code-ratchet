import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		include: ["test/**/*.test.ts"],
		// Each test makes a git repo and runs the CLI, which a .NET tool starts more slowly.
		testTimeout: 60_000,
		hookTimeout: 60_000,
	},
});

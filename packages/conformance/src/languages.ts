// What the suite needs to know about a language: where its files go and a few snippets with a
// known outcome. Each CLI's language gets a profile here; CONFORMANCE_LANGUAGE picks one.

export interface Language {
	name: string;
	/** A source file's repo path for a name, such as `src/alpha.ts`. */
	sourcePath(name: string): string;
	/** A test file's repo path for a name, such as `test/alpha.test.ts`. */
	testPath(name: string): string;
	/** Source with no finding, so it scores 10. Names differ, so files don't duplicate each other. */
	clean(name: string): string;
	/** Source with one function nested too deep, so it has a `nesting-depth` finding. */
	nested(name: string): string;
	/** A test file with no finding. */
	test(name: string): string;
	/** Put first in a file, it marks the file as generated, so it is not scored. */
	generatedHeader: string;
}

const typescript: Language = {
	name: "typescript",
	sourcePath: (name) => `src/${name}.ts`,
	testPath: (name) => `test/${name}.test.ts`,
	clean: (name) => `export const ${name} = 1;\n`,
	nested: (name) => `export function ${name}(a: number) {
	if (a) { if (a > 1) { if (a > 2) { if (a > 3) { return 4; } } } }
	return 0;
}
`,
	test: (name) => `export const ${name}Case = "${name}";\n`,
	generatedHeader: "// @generated",
};

const LANGUAGES: Record<string, Language> = { typescript };

/** The profile CONFORMANCE_LANGUAGE names; typescript by default. */
export function language(): Language {
	const name = process.env.CONFORMANCE_LANGUAGE ?? "typescript";
	const profile = LANGUAGES[name];
	if (!profile) throw new Error(`No language profile named ${name}.`);
	return profile;
}

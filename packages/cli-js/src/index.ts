// The library API: what an editor extension or another tool needs to score code the way the CLI
// does. Anything not exported here is internal and may change in any release.
export type { CodebaseScore, CodebaseScores } from "./codebase.ts";
export {
	CONFIG_FILE,
	ConfigError,
	type ConfigSource,
	DEFAULT_CONFIG,
	type FileRules,
	loadConfig,
	parseConfig,
	type RatchetConfig,
	type RulesOff,
} from "./config.ts";
export {
	FORMATS,
	type Format,
	type FormatOptions,
	formatReport,
	type JsonFile,
	type JsonReport,
	type OutputLine,
	toJson,
} from "./format.ts";
export { type Change, checkChanges, type Problem, type Scored } from "./ratchet.ts";
export {
	BaseNotFoundError,
	type FileBelow,
	type RatchetReport,
	type RunOptions,
	runRatchet,
} from "./run.ts";
export type { Finding } from "./score.ts";
export { isScored, isTest, type SourceFile, scoreSource } from "./source.ts";
export type { RepoPath, RepoRoot, Revision } from "./types.ts";

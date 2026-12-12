// Checks JSON against schema/output.schema.json, the contract for `--format json`.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";

const schema = JSON.parse(
	readFileSync(join(import.meta.dirname, "../../../schema/output.schema.json"), "utf8"),
);
const validate = new Ajv2020({ allErrors: true, strict: true }).compile(schema);

/** The validation errors as text, so a failure says what is wrong; empty when it is valid. */
export function schemaErrors(json: unknown): string[] {
	validate(json);
	return (validate.errors ?? []).map((e) => `${e.instancePath || "/"} ${e.message}`);
}

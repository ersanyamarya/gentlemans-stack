/**
 * Writes schemas/<name>.schema.json for every config file (see lib/schemas.ts).
 *
 * Usage: pnpm nx run capture:schemas [-- --check]
 *   --check  write nothing; fail if a schema file differs from what the Zod schema produces
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SCHEMA_NAMES, schemaJson } from "./lib/schemas.ts";

export type SchemaRun = {
	/** Schema files that differ from the Zod schema (check mode only). */
	stale: string[];
	/** Schema files written (write mode only). */
	written: string[];
};

/** Writes every schema into `dir`, or in check mode only reports the files that differ. */
export const runSchemas = (options: { check: boolean; dir: string }): SchemaRun => {
	const stale: string[] = [];
	const written: string[] = [];
	for (const name of SCHEMA_NAMES) {
		const file = path.join(options.dir, `${name}.schema.json`);
		const data = schemaJson(name);
		if (options.check) {
			if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== data) {
				stale.push(file);
			}
			continue;
		}
		fs.mkdirSync(options.dir, { recursive: true });
		fs.writeFileSync(file, data);
		written.push(file);
	}
	return { stale, written };
};

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
	const result = runSchemas({
		check: process.argv.includes("--check"),
		dir: path.join(import.meta.dirname, "..", "schemas"),
	});
	for (const file of result.written) {
		console.log(`wrote ${path.relative(process.cwd(), file)}`);
	}
	if (result.stale.length > 0) {
		console.error(
			`out of date: ${result.stale.map((file) => path.relative(process.cwd(), file)).join(", ")}\nRun \`pnpm nx run capture:schemas\`.`
		);
		process.exit(1);
	}
}

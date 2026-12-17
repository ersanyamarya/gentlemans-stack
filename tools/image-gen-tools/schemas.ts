/**
 * Writes schemas/<name>.schema.json for every config file and the config reference in README.md (see lib/schemas.ts).
 *
 * Usage: pnpm nx run image-gen-tools:schemas [-- --check]
 *   --check  write nothing; fail if a schema file or the README reference differs from what the Zod schemas and lib/schema-docs.ts produce
 */
import fs from "node:fs";
import path from "node:path";
import { SCHEMA_NAMES, schemaJson, withReference } from "./lib/schemas.ts";

const dir = path.join(import.meta.dirname, "schemas");
const check = process.argv.includes("--check");
const stale: string[] = [];

for (const name of SCHEMA_NAMES) {
	const file = path.join(dir, `${name}.schema.json`);
	const data = schemaJson(name);
	if (check) {
		if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== data) {
			stale.push(path.relative(process.cwd(), file));
		}
		continue;
	}
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(file, data);
	console.log(`wrote ${path.relative(process.cwd(), file)}`);
}

const readmeFile = path.join(import.meta.dirname, "README.md");
const readme = fs.readFileSync(readmeFile, "utf8");
const updated = withReference(readme);
if (check) {
	if (updated !== readme) {
		stale.push(path.relative(process.cwd(), readmeFile));
	}
} else {
	fs.writeFileSync(readmeFile, updated);
	console.log(`wrote ${path.relative(process.cwd(), readmeFile)}`);
}

if (stale.length > 0) {
	console.error(`out of date: ${stale.join(", ")}\nRun \`pnpm nx run image-gen-tools:schemas\`.`);
	process.exit(1);
}

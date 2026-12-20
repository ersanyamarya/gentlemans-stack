/**
 * Write an OpenAPI document without the website-only parts.
 *
 * Drops the operations tagged "Web" and the schemas only they used, so a mobile app does not generate clients for them. The
 * function `filterAppSpec` is also exported.
 *
 * Used by: `sync-api-schema.mjs`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HTTP_METHODS = ["delete", "get", "head", "options", "patch", "post", "put", "trace"];
const SCHEMA_REF = "#/components/schemas/";

/** Every schema name reachable from `root` through `$ref`, following references between schemas. */
const reachableSchemas = (root, schemas) => {
	const found = new Set();
	const visit = (node) => {
		if (!node || typeof node !== "object") {
			return;
		}
		for (const [key, value] of Object.entries(node)) {
			if (key === "$ref" && typeof value === "string" && value.startsWith(SCHEMA_REF)) {
				const name = value.slice(SCHEMA_REF.length);
				if (!found.has(name)) {
					found.add(name);
					visit(schemas[name]);
				}
			} else {
				visit(value);
			}
		}
	};
	visit(root);
	return found;
};

/**
 * Returns a copy of an OpenAPI document without the operations tagged `excludedTag` (website-only endpoints, say) and
 * without the component schemas that only those operations referenced. Schemas nothing referenced are kept.
 */
export const filterAppSpec = (input, { excludedTag = "Web" } = {}) => {
	const spec = structuredClone(input);
	const schemas = spec.components?.schemas ?? {};
	const removed = [];

	for (const [path, item] of Object.entries(spec.paths ?? {})) {
		for (const method of HTTP_METHODS) {
			if (item[method]?.tags?.includes(excludedTag)) {
				removed.push(item[method]);
				delete item[method];
			}
		}
		if (!HTTP_METHODS.some((method) => item[method])) {
			delete spec.paths[path];
		}
	}

	const kept = reachableSchemas(spec.paths ?? {}, schemas);
	for (const name of reachableSchemas(removed, schemas)) {
		if (!kept.has(name)) {
			delete schemas[name];
		}
	}
	return spec;
};

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
	const args = process.argv.slice(2);
	const HELP = {
		description: 'Write an OpenAPI document without the operations tagged "Web" and the schemas only they used.',
		options: [{ description: "Show this help message.", flag: "--help, -h" }],
		usage: "node scripts/flutter/filter-app-spec.mjs <input.json> <output.json>",
	};
	if (isHelpRequested(args)) {
		printHelp(HELP);
		process.exit(0);
	}
	const [input, output] = args;
	if (!(input && output)) {
		throw new Error(`Usage: ${HELP.usage}`);
	}
	const filtered = filterAppSpec(JSON.parse(readFileSync(input, "utf8")));
	writeFileSync(output, `${JSON.stringify(filtered, null, 2)}\n`);
	console.log(`Wrote ${output}`);
}

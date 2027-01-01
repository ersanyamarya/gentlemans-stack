/**
 * Regenerate a Flutter app's Dart code: the `swagger_parser` clients from `schemes/`, then `build_runner`, then format.
 *
 * Used by: `codegen.mjs` (also its `--check` mode, which CI runs) and `sync-api-schema.mjs`.
 */
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { specNames } from "./api-specs.mjs";
import { DRY_RUN, run, step } from "./devices.mjs";

// What swagger_parser writes for a single spec. With several, each spec has a folder of its own.
const SINGLE_SPEC_OUTPUT = /^(?:clients|models|export\.dart|.*_client(?:\.g)?\.dart)$/u;

const swaggerParserYaml = (app) => join(app.root, "swagger_parser.yaml");

/** The app's `swagger_parser.yaml`, or `""` without one. */
export const readSwaggerParserYaml = (app) =>
	existsSync(swaggerParserYaml(app)) ? readFileSync(swaggerParserYaml(app), "utf8") : "";

/** Every `.dart` file under `lib/`, as a map of path to content. */
export const snapshotDart = (app) =>
	new Map(
		readdirSync(join(app.root, "lib"), { recursive: true, withFileTypes: true })
			.filter((entry) => entry.isFile() && entry.name.endsWith(".dart"))
			.map((entry) => join(entry.parentPath, entry.name))
			.map((path) => [relative(app.root, path), readFileSync(path, "utf8")])
	);

/** The paths that were added, removed or changed between two snapshots, sorted. */
export const changedFiles = (before, after) =>
	[...new Set([...before.keys(), ...after.keys()])].filter((path) => before.get(path) !== after.get(path)).sort();

export const generateDart = (app) => {
	const apiDir = join(app.root, "lib/data/api");
	// A new app has no schemes/ until `sync-api` first runs, so there is nothing to generate clients from.
	if (app.swaggerParser && existsSync(join(app.root, "schemes"))) {
		// swagger_parser only writes; it never deletes a file whose schema vanished. Clear the generated tree first
		// (README.md and hand-written files stay), so a removed schema cannot leave an orphan client or model behind.
		const names = specNames(readSwaggerParserYaml(app));
		if (existsSync(apiDir) && !DRY_RUN) {
			for (const entry of readdirSync(apiDir)) {
				if (names.includes(entry) || (names.length === 1 && SINGLE_SPEC_OUTPUT.test(entry))) {
					rmSync(join(apiDir, entry), { force: true, recursive: true });
				}
			}
		}
		step("Running swagger_parser...");
		run("dart", ["run", "swagger_parser"], app.root);
	}
	// Plain Dio clients with plain codecs have no build step; Retrofit or json_serializable output needs build_runner.
	if (app.buildRunner) {
		step("Running build_runner...");
		run("dart", ["run", "build_runner", "build"], app.root);
	}
	if (app.swaggerParser && existsSync(apiDir)) {
		run("dart", ["format", apiDir], app.root);
	}
};

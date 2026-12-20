/**
 * Fetch the backend OpenAPI documents a Flutter app reads and write them into the app.
 *
 * Drops the website-only operations (tag "Web") and writes `schemes/<name>.json`. The names come from the app's
 * `swagger_parser.yaml`; without one it writes `schemes/openapi.json`. If the app uses `swagger_parser`, it also regenerates the
 * Dart clients. The backends must be running.
 *
 * Used by: the opt-in `sync-api` target (the `--syncApi` flag of the `mobile-app` generator).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { filterAppSpec } from "./filter-app-spec.mjs";
import { DEFAULT_SPEC_URLS, resolveSpecUrls, specNames } from "./lib/api-specs.mjs";
import { DEFAULT_APP, resolveApp } from "./lib/app.mjs";
import { DRY_RUN, run, step } from "./lib/devices.mjs";

const HELP = {
	description:
		"Fetch each backend OpenAPI document an app reads, drop the website-only operations (tag \"Web\") and write the app's schemes/<name>.json. The names come from the app's swagger_parser.yaml (schema_path: schemes/<name>.json); without one it writes schemes/openapi.json. If the app uses swagger_parser, also regenerate its Dart clients.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: `Flutter app under apps/ (default: ${DEFAULT_APP}).`, flag: "[app]" },
		{
			description: `Override one spec's URL (defaults: ${Object.entries(DEFAULT_SPEC_URLS)
				.map(([name, url]) => `${name}=${url}`)
				.join(", ")}). A bare URL works when the app reads one spec. Repeatable. The backends must be running.`,
			flag: "--url <name>=<url>",
		},
	],
	usage: "node scripts/flutter/sync-api-schema.mjs [app] [--url <name>=<url>]...",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const urlArgs = [];
const positional = [];
for (let i = 0; i < args.length; i += 1) {
	if (args[i] === "--url") {
		const value = args[i + 1];
		if (!value || value.startsWith("-")) {
			throw new Error("--url requires a value.");
		}
		urlArgs.push(value);
		i += 1;
	} else if (!args[i].startsWith("-")) {
		positional.push(args[i]);
	}
}
const app = resolveApp(positional[0] ?? DEFAULT_APP);
const swaggerParserYaml = join(app.root, "swagger_parser.yaml");
const specs = resolveSpecUrls(specNames(existsSync(swaggerParserYaml) ? readFileSync(swaggerParserYaml, "utf8") : ""), urlArgs);

for (const { name, url } of specs) {
	step(`Fetching the ${name} schema from ${url}...`);
	if (DRY_RUN) {
		step(`[dry-run] would fetch ${url} and save apps/${app.name}/schemes/${name}.json`);
		continue;
	}
	// biome-ignore lint/performance/noAwaitInLoops: one spec at a time, so a failure names one backend
	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(`Failed to fetch ${url} (HTTP ${response.status}). Is the backend running?`);
	}
	mkdirSync(join(app.root, "schemes"), { recursive: true });
	writeFileSync(join(app.root, `schemes/${name}.json`), `${JSON.stringify(filterAppSpec(await response.json()), null, 2)}\n`);
	step(`Schema saved to apps/${app.name}/schemes/${name}.json.`);
}

if (app.swaggerParser) {
	// swagger_parser only writes; it never deletes a file whose schema vanished. Clear the generated tree first
	// (README.md and hand-written files stay), so a removed schema cannot leave an orphan client or model behind.
	// With several specs, each generates into lib/data/api/<name>, which is cleared whole.
	const apiDir = join(app.root, "lib/data/api");
	const generatedDirs = new Set(specs.length > 1 ? specs.map(({ name }) => name) : []);
	if (existsSync(apiDir) && !DRY_RUN) {
		for (const entry of readdirSync(apiDir)) {
			const generated =
				generatedDirs.has(entry) ||
				entry === "clients" ||
				entry === "models" ||
				entry === "export.dart" ||
				/_client\.dart$/u.test(entry);
			if (generated) {
				rmSync(join(apiDir, entry), { force: true, recursive: true });
			}
		}
	}
	step("Running swagger_parser...");
	run("dart", ["run", "swagger_parser"], app.root);
	// Plain Dio clients with plain codecs have no build step; Retrofit or json_serializable output needs build_runner.
	if (app.buildRunner) {
		run("dart", ["run", "build_runner", "build", "-d"], app.root);
	}
	if (existsSync(apiDir)) {
		run("dart", ["format", apiDir], app.root);
	}
	step("Done. Run `flutter analyze` and update any handwritten mappings.");
} else {
	step(`apps/${app.name} does not use swagger_parser: no Dart client to generate.`);
}

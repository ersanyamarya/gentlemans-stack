import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { filterAppSpec } from "./filter-app-spec.mjs";
import { DEFAULT_APP, resolveApp } from "./lib/app.mjs";
import { DRY_RUN, run, step } from "./lib/devices.mjs";

const DEFAULT_URL = "http://localhost:33002/openapi.json";

const HELP = {
	description:
		"Fetch a backend's OpenAPI document, drop the website-only operations (tag \"Web\") and write the app's schemes/openapi.json. If the app uses swagger_parser, also regenerate its Dart client.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: `Flutter app under apps/ (default: ${DEFAULT_APP}).`, flag: "[app]" },
		{ description: `Schema URL (default: ${DEFAULT_URL}). The backend must be running.`, flag: "--url <url>" },
	],
	usage: "node scripts/flutter/sync-api-schema.mjs [app] [--url <url>]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const urlIndex = args.indexOf("--url");
const url = urlIndex === -1 ? DEFAULT_URL : args[urlIndex + 1];
if (!url || url.startsWith("-")) {
	throw new Error("--url requires a value.");
}
const positional = args.filter((arg, i) => !arg.startsWith("-") && i !== urlIndex + 1);
const app = resolveApp(positional[0] ?? DEFAULT_APP);

step(`Fetching schema from ${url}...`);
if (DRY_RUN) {
	step(`[dry-run] would fetch ${url} and save apps/${app.name}/schemes/openapi.json`);
} else {
	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(`Failed to fetch ${url} (HTTP ${response.status}). Is the backend running?`);
	}
	const filtered = filterAppSpec(await response.json());

	const schemaFile = join(app.root, "schemes/openapi.json");
	mkdirSync(join(app.root, "schemes"), { recursive: true });
	writeFileSync(schemaFile, `${JSON.stringify(filtered, null, 2)}\n`);
	step(`Schema saved to apps/${app.name}/schemes/openapi.json.`);
}

if (app.swaggerParser) {
	// swagger_parser only writes; it never deletes a file whose schema vanished. Clear the generated tree first
	// (README.md and hand-written files stay), so a removed schema cannot leave an orphan client or model behind.
	const apiDir = join(app.root, "lib/data/api");
	if (existsSync(apiDir) && !DRY_RUN) {
		for (const entry of readdirSync(apiDir)) {
			if (entry === "clients" || entry === "models" || entry === "export.dart" || /_client\.dart$/.test(entry)) {
				rmSync(join(apiDir, entry), { force: true, recursive: true });
			}
		}
	}
	step("Running swagger_parser and build_runner...");
	run("dart", ["run", "swagger_parser"], app.root);
	run("dart", ["run", "build_runner", "build", "-d"], app.root);
	if (existsSync(apiDir)) {
		run("dart", ["format", apiDir], app.root);
	}
	step("Done. Run `flutter analyze` and update any handwritten mappings.");
} else {
	step(`apps/${app.name} does not use swagger_parser: no Dart client to generate.`);
}

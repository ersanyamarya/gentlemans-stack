/**
 * Regenerate a Flutter app's Dart code once, without a backend.
 *
 * Runs `swagger_parser` on the checked-in `schemes/` if the app uses it, then `build_runner` if the app has it
 * (Retrofit, `json_serializable` and similar), then formats the clients. With `--check` it fails when the committed code
 * differs from what it generates.
 *
 * Used by: the opt-in `codegen` target (the `--codegen` flag of the `mobile-app` generator) and `codegen-check`.
 */
import { APP_ARGUMENT, parseApp } from "./lib/app.mjs";
import { changedFiles, generateDart, snapshotDart } from "./lib/dart-codegen.mjs";
import { DRY_RUN, run, step } from "./lib/devices.mjs";

const HELP = {
	description:
		"Regenerate the app's Dart code: swagger_parser clients from the checked-in schemes/, then build_runner (Retrofit, json_serializable and similar). Use --dry-run to print the commands only.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: APP_ARGUMENT, flag: "[app]" },
		{
			description: "Regenerate from a clean build cache and fail if a Dart file under lib/ changed. The new files stay.",
			flag: "--check",
		},
		{ description: "Print the commands without running them.", flag: "--dry-run" },
	],
	usage: "node scripts/flutter/codegen.mjs [app] [--check] [--dry-run]",
};

const app = parseApp(HELP);
if (!(app.buildRunner || app.swaggerParser)) {
	throw new Error(`apps/${app.name} has neither build_runner nor swagger_parser in pubspec.yaml.`);
}

const check = process.argv.includes("--check");
const before = check ? snapshotDart(app) : undefined;
// An incremental build can leave a hand-edited output alone, so a check starts from nothing.
if (check && app.buildRunner) {
	run("dart", ["run", "build_runner", "clean"], app.root);
}

step(`Generating Dart code in apps/${app.name}...`);
generateDart(app);

if (check && !DRY_RUN) {
	const stale = changedFiles(before, snapshotDart(app));
	if (stale.length > 0) {
		console.error(`Stale generated code in apps/${app.name}:\n${stale.map((path) => `  ${path}`).join("\n")}`);
		console.error(`Run \`pnpm nx run ${app.name}:codegen\` and commit the result.`);
		process.exit(1);
	}
	step("Generated code is up to date.");
}

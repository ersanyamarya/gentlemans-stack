import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { DEFAULT_APP, resolveApp } from "./lib/app.mjs";
import { run, step } from "./lib/devices.mjs";

const HELP = {
	description:
		"Run build_runner once to regenerate the app's Dart code (json_serializable and similar). Needs build_runner in pubspec.yaml. Use --dry-run to print the command only.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: `Flutter app under apps/ (default: ${DEFAULT_APP}).`, flag: "[app]" },
		{ description: "Print the command without running it.", flag: "--dry-run" },
	],
	usage: "node scripts/flutter/codegen.mjs [app] [--dry-run]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const app = resolveApp(args.find((arg) => !arg.startsWith("-")) ?? DEFAULT_APP);
if (!app.buildRunner) {
	throw new Error(`apps/${app.name} has no build_runner in pubspec.yaml.`);
}

step(`Running build_runner in apps/${app.name}...`);
run("dart", ["run", "build_runner", "build", "-d"], app.root);

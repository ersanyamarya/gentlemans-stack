import { existsSync } from "node:fs";
import { join } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { DEFAULT_APP, resolveApp } from "./lib/app.mjs";
import { run, step } from "./lib/devices.mjs";

const HELP = {
	description:
		"Regenerate the launcher icons and the native splash screens from the artwork in the app's assets/icon/ and its flutter_launcher_icons.yaml and flutter_native_splash.yaml. Overwrites the committed platform files, so run it when the artwork changes.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: `Flutter app under apps/ (default: ${DEFAULT_APP}).`, flag: "[app]" },
		{ description: "Print the commands without running them.", flag: "--dry-run" },
	],
	usage: "node scripts/flutter/generate-assets.mjs [app] [--dry-run]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const app = resolveApp(args.find((arg) => !arg.startsWith("-")) ?? DEFAULT_APP);
const configs = ["flutter_launcher_icons.yaml", "flutter_native_splash.yaml"];
const missing = configs.filter((file) => !existsSync(join(app.root, file)));
if (missing.length > 0) {
	throw new Error(`apps/${app.name} is missing ${missing.join(" and ")}.`);
}

step(`Generating launcher icons in apps/${app.name}...`);
run("dart", ["run", "flutter_launcher_icons"], app.root);
step(`Generating native splash screens in apps/${app.name}...`);
run("dart", ["run", "flutter_native_splash:create", "--path=flutter_native_splash.yaml"], app.root);

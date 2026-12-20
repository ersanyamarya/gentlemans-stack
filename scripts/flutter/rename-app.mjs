/**
 * Set a Flutter app's display name on every platform folder it has.
 *
 * Uses the `rename` package (`setAppName`), which it activates globally first.
 *
 * Used by: the `rename-app` target of every generated Flutter app.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { DEFAULT_APP, resolveApp } from "./lib/app.mjs";
import { run, step } from "./lib/devices.mjs";

const PLATFORM_FOLDERS = ["android", "ios", "macos", "web", "windows", "linux"];

const HELP = {
	description:
		"Set the display name of a Flutter app on every platform folder it has, with the rename package (setAppName). Activates the rename package globally first.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: `Flutter app under apps/ (default: ${DEFAULT_APP}).`, flag: "[app]" },
		{ description: 'Display name to set, for example --name "My App".', flag: "--name <name>" },
		{ description: "Print the commands without running them.", flag: "--dry-run" },
	],
	usage: 'node scripts/flutter/rename-app.mjs [app] --name "<name>" [--dry-run]',
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const nameIndex = args.indexOf("--name");
const name = nameIndex === -1 ? undefined : args[nameIndex + 1];
if (!name || name.startsWith("-")) {
	throw new Error('--name requires a value, for example --name "My App".');
}
const positional = args.filter((arg, i) => !arg.startsWith("-") && i !== nameIndex + 1);
const app = resolveApp(positional[0] ?? DEFAULT_APP);
const targets = PLATFORM_FOLDERS.filter((platform) => existsSync(join(app.root, platform)));

step("Activating the rename package...");
run("dart", ["pub", "global", "activate", "rename"], app.root);
step(`Setting the display name to "${name}" on ${targets.join(", ")}...`);
run("rename", ["setAppName", "--targets", targets.join(","), "--value", name], app.root);

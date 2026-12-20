/**
 * Regenerate a Flutter app's launcher icons and native splash screens from its artwork.
 *
 * Reads `assets/icon/`, `flutter_launcher_icons.yaml` and `flutter_native_splash.yaml`. It overwrites the committed platform
 * files, so run it when the artwork changes, not on every build. A step whose YAML file is missing is skipped.
 *
 * Used by: the `generate-assets` target of every generated Flutter app.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_APP, parseApp } from "./lib/app.mjs";
import { DRY_RUN, run, step } from "./lib/devices.mjs";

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

const app = parseApp(HELP);
const steps = [
	{
		args: ["run", "flutter_launcher_icons"],
		config: "flutter_launcher_icons.yaml",
		label: "launcher icons",
	},
	{
		args: ["run", "flutter_native_splash:create", "--path=flutter_native_splash.yaml"],
		config: "flutter_native_splash.yaml",
		label: "native splash screens",
	},
];

// The YAML comes from the mobile-app generator or `pnpm brand`; without it there is nothing to run.
const ready = steps.filter(({ config }) => existsSync(join(app.root, config)));
if (ready.length === 0) {
	step(`apps/${app.name} has no flutter_launcher_icons.yaml or flutter_native_splash.yaml; nothing to generate.`);
	process.exit(0);
}
if (!(DRY_RUN || existsSync(join(app.root, "assets/icon/light.png")))) {
	throw new Error(`apps/${app.name} has no assets/icon/light.png. Create the artwork first (pnpm brand).`);
}

for (const { args: stepArgs, label } of ready) {
	step(`Generating ${label} in apps/${app.name}...`);
	run("dart", stepArgs, app.root);
}

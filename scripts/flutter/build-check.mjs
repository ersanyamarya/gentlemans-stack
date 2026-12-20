/**
 * Debug-build every platform a Flutter app has, to prove it still compiles.
 *
 * Builds the Android APK, iOS without codesigning, macOS and web, and stops at the first failure.
 *
 * Used by: the `build-check` target of every generated Flutter app.
 */
import { DEFAULT_APP, parseApp } from "./lib/app.mjs";
import { run, step } from "./lib/devices.mjs";

const HELP = {
	description:
		"Debug build of every platform a Flutter app has: Android APK, iOS without codesigning, macOS and web. Stops at the first failure.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: `Flutter app under apps/ (default: ${DEFAULT_APP}).`, flag: "[app]" },
		{ description: "Print the commands without running them.", flag: "--dry-run" },
	],
	usage: "node scripts/flutter/build-check.mjs [app] [--dry-run]",
};

const app = parseApp(HELP);
const builds = [
	app.android && ["build", "apk", "--debug"],
	app.ios && ["build", "ios", "--debug", "--no-codesign"],
	app.macos && ["build", "macos", "--debug"],
	app.web && ["build", "web"],
].filter(Boolean);

if (builds.length === 0) {
	throw new Error(`apps/${app.name} has no buildable platform.`);
}

for (const build of builds) {
	step(`flutter ${build.join(" ")}`);
	run("flutter", build, app.root);
}
step(`Built ${builds.length} platform(s) for ${app.name}.`);

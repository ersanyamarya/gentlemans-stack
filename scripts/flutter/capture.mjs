import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { DEFAULT_APP, resolveApp } from "./lib/app.mjs";
import { step } from "./lib/devices.mjs";
import { runImageGen, splitArgs } from "./lib/image-gen.mjs";

const HELP = {
	description:
		"Capture the app's configured screens (light and dark) with flutter drive on booted simulators and this Mac, through image-gen-tools. Reads apps/<app>/image-gen.config.json and runs integration_test/capture_test.dart.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: `Flutter app under apps/ (default: ${DEFAULT_APP}).`, flag: "[app]" },
		{ description: "Devices to capture (iphone, ipad, macos). Default: every device in capture.devices.", flag: "[device...]" },
		{ description: "Print the command without running it.", flag: "--dry-run" },
	],
	usage: "node scripts/flutter/capture.mjs [app] [device...] [--dry-run]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const { app: name, extra } = splitArgs(args, DEFAULT_APP);
const app = resolveApp(name);
step(`Capturing screens for apps/${app.name}...`);
runImageGen("capture", app.name, extra);

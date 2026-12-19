import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { DEFAULT_APP, resolveApp } from "./lib/app.mjs";
import { runBrandAssets, splitArgs } from "./lib/brand-assets.mjs";
import { step } from "./lib/devices.mjs";

const HELP = {
	description:
		"Render the store cards, Play feature graphic and store listing icons from the captures, through brand-assets. Reads apps/<app>/brand-assets.config.json; output goes to dist/<app>/store/. Run capture first.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: `Flutter app under apps/ (default: ${DEFAULT_APP}).`, flag: "[app]" },
		{ description: "Extra arguments for the tool's store target, for example a store target name.", flag: "[arg...]" },
		{ description: "Print the command without running it.", flag: "--dry-run" },
	],
	usage: "node scripts/flutter/store-assets.mjs [app] [arg...] [--dry-run]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const { app: name, extra } = splitArgs(args, DEFAULT_APP);
const app = resolveApp(name);
step(`Rendering store assets for apps/${app.name}...`);
runBrandAssets("store", app.name, extra);

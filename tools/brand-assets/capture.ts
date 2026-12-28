/**
 * Captures the app's screens and writes them to dist/<app>/captures, the folder store, website and youtube read.
 *
 * An app with a capture.yaml in its folder is captured by the capture tool (`@gentlemans-stack/capture`, SPEC 7): its
 * devices, screens and themes come from that file. An app with only the 1.3.0 `capture` block in
 * brand-assets.config.json keeps the old `flutter drive` run (lib/legacy-capture.ts).
 *
 * Usage: pnpm nx run brand-assets:capture [-- --app=<name>] [device...]
 * With no device named it captures every device of the app's captures.
 */
import fs from "node:fs";
import path from "node:path";
import { runCapture } from "@gentlemans-stack/capture";
import { parseCli } from "./lib/cli.ts";
import { CAPTURE_FILE } from "./lib/config.ts";
import { createContext } from "./lib/context.ts";
import { runLegacyCapture } from "./lib/legacy-capture.ts";

const { app, positionals, root } = parseCli({
	description: "Capture the app's screens in light and dark, on simulators and this Mac.",
	options: [
		{
			description: "Devices to capture: the names in capture.yaml (iphone, ipad, duo, duo-closed, macos). Default: every device.",
			flag: "[device...]",
		},
	],
	usage: "brand-assets capture [--app=<name>] [device...]",
});
const ctx = createContext(app, root);

if (fs.existsSync(path.join(ctx.appRoot, CAPTURE_FILE))) {
	const result = await runCapture({
		app: ctx.app,
		// The tool looks here first, so the app can be in any folder.
		cwd: ctx.appRoot,
		devices: positionals,
		log: (line) => console.log(line),
		root: ctx.repoRoot,
	});
	for (const error of result.errors) {
		console.error(error);
	}
	if (result.exitCode !== 0) {
		process.exit(result.exitCode);
	}
	console.log("\nDone. Run `brand-assets store` and `brand-assets website` to render from these captures.");
} else {
	const code = await runLegacyCapture(ctx, positionals);
	if (code !== 0) {
		process.exit(code);
	}
	console.log("\nDone. Run `brand-assets store` and `brand-assets website` to render from these captures.");
}

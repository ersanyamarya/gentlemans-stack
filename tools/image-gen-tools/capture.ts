/**
 * Captures every configured screen of the app on the first booted iPhone simulator, in light and dark.
 *
 * It builds the app for the simulator, installs it, then for each theme and each screen opens the screen's deep link
 * (`<scheme>://<path>`, see image-gen.config.json) and takes a screenshot with `simctl`. Light shots land in
 * captures/ios/<screen>.png and dark ones in captures/ios/dark/<screen>.png.
 *
 * The app must handle the scheme (go_router reads the path of an incoming link). Until it does, a capture shows whatever
 * screen is on top.
 *
 * Usage: pnpm nx run image-gen-tools:capture [-- --skip-build]
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { isHelpRequested, printHelp } from "./lib/cli.ts";
import { APP_ROOT, appFile, CAPTURES, config, type Tone } from "./lib/config.ts";
import { bootedIphones, simctl } from "./lib/simulator.ts";

const TEST_BUNDLE = /tests?$/i;

const HELP = {
	description: "Capture the app's screens on the first booted iPhone simulator, in light and dark.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Reuse the app already installed on the simulator.", flag: "--skip-build" },
	],
	usage: "pnpm nx run image-gen-tools:capture [-- --skip-build]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The iOS bundle id, read from the app's Xcode project so nothing is hardcoded. */
const bundleId = (): string => {
	const pbxproj = fs.readFileSync(appFile("ios/Runner.xcodeproj/project.pbxproj"), "utf8");
	const id = [...pbxproj.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = "?([^";\n]+)"?;/g)]
		.map((m) => m[1] ?? "")
		.find((v) => v !== "" && !TEST_BUNDLE.test(v));
	if (!id) {
		throw new Error(`No PRODUCT_BUNDLE_IDENTIFIER in apps/${config.project}/ios/Runner.xcodeproj.`);
	}
	return id;
};

const [simulator] = bootedIphones();
if (!simulator) {
	throw new Error("No booted iPhone simulator. Boot one in Xcode or with `xcrun simctl boot <device>` first.");
}
console.log(`Capturing on ${simulator.name} (${simulator.udid})`);

if (!args.includes("--skip-build")) {
	console.log("Building the app for the simulator...");
	execFileSync("flutter", ["build", "ios", "--simulator", "--debug"], { cwd: APP_ROOT, stdio: "inherit" });
	simctl(["install", simulator.udid, appFile("build/ios/iphonesimulator/Runner.app")]);
}

const id = bundleId();
const themes: readonly Tone[] = ["light", "dark"];
for (const theme of themes) {
	const dir = theme === "dark" ? path.join(CAPTURES, "ios", "dark") : path.join(CAPTURES, "ios");
	fs.mkdirSync(dir, { recursive: true });
	simctl(["ui", simulator.udid, "appearance", theme]);
	simctl(["launch", simulator.udid, id]);
	for (const screen of config.captures.screens) {
		simctl(["openurl", simulator.udid, `${config.captures.scheme}://${screen.path}`]);
		// biome-ignore lint/performance/noAwaitInLoops: simctl acts on one simulator at a time, so each screen waits for the last
		await sleep(1500);
		const file = path.join(dir, `${screen.name}.png`);
		simctl(["io", simulator.udid, "screenshot", "--type=png", file]);
		console.log(`wrote ${path.relative(CAPTURES, file)} (${theme})`);
	}
}
simctl(["ui", simulator.udid, "appearance", "light"]);
console.log("\nDone. Run `pnpm nx run image-gen-tools:store` and `:website` to render from these captures.");

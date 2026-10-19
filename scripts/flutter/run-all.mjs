import { join } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { DEFAULT_APP, resolveApp } from "./lib/app.mjs";
import {
	androidSerials,
	DRY_RUN,
	installAndroid,
	iosUdids,
	launchAndroid,
	macosAvailable,
	planned,
	quitMacos,
	run,
	startIosDebugRun,
	step,
} from "./lib/devices.mjs";

const HELP = {
	description:
		"Build, install and launch a debug build of a Flutter app on every connected Android phone, iPhone and this Mac. Android goes through adb, iOS keeps `flutter run` alive in the background, macOS opens the debug .app.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: `Flutter app under apps/ (default: ${DEFAULT_APP}).`, flag: "[app]" },
	],
	usage: "node scripts/flutter/run-all.mjs [app]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const app = resolveApp(args.find((arg) => !arg.startsWith("-")) ?? DEFAULT_APP);
const androidDevices = app.android ? planned(androidSerials(), "<android-device>") : [];
const iosDevices = app.ios ? planned(iosUdids(), "<ios-device>") : [];
const macos = DRY_RUN ? app.macos !== null : macosAvailable(app);

if (androidDevices.length === 0 && iosDevices.length === 0 && !macos) {
	throw new Error("No devices found (checked adb, xcrun devicectl and this Mac).");
}

if (androidDevices.length > 0) {
	step("Building debug APK...");
	run("flutter", ["build", "apk", "--debug"], app.root);
	const apk = join(app.root, "build/app/outputs/flutter-apk/app-debug.apk");
	for (const serial of androidDevices) {
		step(`Installing on Android device ${serial}...`);
		installAndroid(serial, apk);
		launchAndroid(serial, app.android.debugLaunchComponent);
	}
}

for (const udid of iosDevices) {
	// biome-ignore lint/performance/noAwaitInLoops: flutter run sessions share one build folder, so they start one at a time
	await startIosDebugRun(app, udid);
}

if (macos) {
	step("Building debug macOS app...");
	run("flutter", ["build", "macos", "--debug"], app.root);
	await quitMacos(app.macos.appName);
	run("open", [join(app.root, `build/macos/Build/Products/Debug/${app.macos.appName}.app`)]);
}

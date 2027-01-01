/**
 * Build, install and launch a debug build of a Flutter app on every connected device.
 *
 * Android goes through `adb`, iOS keeps `flutter run` alive in the background, and macOS opens the debug `.app`.
 *
 * Used by: the `run-all` target of every generated Flutter app.
 */
import { join } from "node:path";
import { APP_ARGUMENT, parseApp } from "./lib/app.mjs";
import { connectedDevices, installAndroid, launchAndroid, quitMacos, run, startIosDebugRun, step } from "./lib/devices.mjs";

const HELP = {
	description:
		"Build, install and launch a debug build of a Flutter app on every connected Android phone, iPhone and this Mac. Android goes through adb, iOS keeps `flutter run` alive in the background, macOS opens the debug .app.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: APP_ARGUMENT, flag: "[app]" },
	],
	usage: "node scripts/flutter/run-all.mjs [app]",
};

const app = parseApp(HELP);
const { android: androidDevices, ios: iosDevices, macos } = connectedDevices(app);

if (androidDevices.length > 0) {
	step("Building debug APK...");
	run("flutter", ["build", "apk", "--debug"], app.root);
	const apk = join(app.root, `build/app/outputs/flutter-apk/${app.flavor ? `app-${app.flavor}-debug.apk` : "app-debug.apk"}`);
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
	const name = app.macos.developmentAppName;
	await quitMacos(name);
	run("open", [join(app.root, `build/macos/Build/Products/${app.flavor ? `Debug-${app.flavor}` : "Debug"}/${name}.app`)]);
}

import { mkdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { DEFAULT_APP, resolveApp } from "./lib/app.mjs";
import {
	androidSerials,
	DRY_RUN,
	installAndroid,
	installIos,
	iosUdids,
	launchAndroid,
	launchIos,
	macosAvailable,
	planned,
	quitMacos,
	run,
	step,
} from "./lib/devices.mjs";

const HELP = {
	description:
		"Build, install and launch a RELEASE build of a Flutter app on every connected Android phone, iPhone and this Mac. A release build runs standalone, so unplug afterwards. macOS is installed to ~/Applications, replacing any earlier copy.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: `Flutter app under apps/ (default: ${DEFAULT_APP}).`, flag: "[app]" },
	],
	usage: "node scripts/flutter/build-release.mjs [app]",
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
	step("Building release APK...");
	run("flutter", ["build", "apk", "--release"], app.root);
	const apk = join(app.root, "build/app/outputs/flutter-apk/app-release.apk");
	for (const serial of androidDevices) {
		step(`Installing release build on Android device ${serial}...`);
		installAndroid(serial, apk);
		launchAndroid(serial, app.android.launchComponent);
	}
}

if (iosDevices.length > 0) {
	step("Building release iOS app...");
	run("flutter", ["build", "ios", "--release"], app.root);
	for (const udid of iosDevices) {
		step(`Installing release build on iOS device ${udid}...`);
		installIos(udid, join(app.root, "build/ios/iphoneos/Runner.app"));
		launchIos(udid, app.ios.bundleId);
	}
}

if (macos) {
	step("Building release macOS app...");
	run("flutter", ["build", "macos", "--release"], app.root);
	const name = app.macos.appName;
	const installDir = join(homedir(), "Applications");
	const installed = join(installDir, `${name}.app`);
	await quitMacos(name);
	mkdirSync(installDir, { recursive: true });
	rmSync(installed, { force: true, recursive: true });
	run("ditto", [join(app.root, `build/macos/Build/Products/Release/${name}.app`), installed]);
	run("open", [installed]);
	step(`Launched release build on macOS (${installed}).`);
}

step("Done. Safe to disconnect USB and test manually.");

/**
 * Build, install and launch a release build of a Flutter app on every connected device.
 *
 * Targets every connected Android phone, iPhone and this Mac. A release build runs standalone, so you can unplug afterwards.
 * macOS is installed to `~/Applications`, replacing any earlier copy. An app with flavors gets its development app this way;
 * store builds are the `bundle` target.
 *
 * Used by: the `build-release` target of every generated Flutter app.
 */
import { mkdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { APP_ARGUMENT, parseApp } from "./lib/app.mjs";
import { connectedDevices, installAndroid, installIos, launchAndroid, launchIos, quitMacos, run, step } from "./lib/devices.mjs";

const HELP = {
	description:
		"Build, install and launch a RELEASE build of a Flutter app on every connected Android phone, iPhone and this Mac. A release build runs standalone, so unplug afterwards. macOS is installed to ~/Applications, replacing any earlier copy.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: APP_ARGUMENT, flag: "[app]" },
	],
	usage: "node scripts/flutter/build-release.mjs [app]",
};

const app = parseApp(HELP);
const flavored = (name) => (app.flavor ? name(app.flavor) : undefined);
const { android: androidDevices, ios: iosDevices, macos } = connectedDevices(app);

if (androidDevices.length > 0) {
	step("Building release APK...");
	run("flutter", ["build", "apk", "--release"], app.root);
	const apk = join(
		app.root,
		`build/app/outputs/flutter-apk/${flavored((flavor) => `app-${flavor}-release.apk`) ?? "app-release.apk"}`
	);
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
		launchIos(udid, app.ios.developmentBundleId);
	}
}

if (macos) {
	step("Building release macOS app...");
	run("flutter", ["build", "macos", "--release"], app.root);
	const name = app.macos.developmentAppName;
	const installDir = join(homedir(), "Applications");
	const installed = join(installDir, `${name}.app`);
	await quitMacos(name);
	mkdirSync(installDir, { recursive: true });
	rmSync(installed, { force: true, recursive: true });
	run("ditto", [
		join(app.root, `build/macos/Build/Products/${flavored((flavor) => `Release-${flavor}`) ?? "Release"}/${name}.app`),
		installed,
	]);
	run("open", [installed]);
	step(`Launched release build on macOS (${installed}).`);
}

step("Done. Safe to disconnect USB and test manually.");

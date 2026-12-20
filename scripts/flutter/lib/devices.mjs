/**
 * Process and device helpers for the Flutter scripts: `run` (prints instead of running under `--dry-run`), `step`, and listing
 * and installing to connected Android and iOS devices.
 *
 * Used by: the scripts in `scripts/flutter/`.
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { REPO_ROOT } from "./app.mjs";

/** Runs a command and returns stdout, or `null` when the tool is missing or fails. */
const tryOutput = (command, args) => {
	try {
		return execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
	} catch {
		return null;
	}
};

const ANDROID_DEVICE_LINE = /^(?<serial>\S+)\s+device$/u;
const FLUTTER_READY = /A Dart VM Service|Flutter run key commands/u;

const readOr = (file, fallback = "") => (existsSync(file) ? readFileSync(file, "utf8") : fallback);

export const step = (message) => console.log(`\x1b[1;34m[dev]\x1b[0m ${message}`);

/** `--dry-run` on any script prints each `run` call instead of making it. */
export const DRY_RUN = process.argv.includes("--dry-run");

/** Under `--dry-run` an empty device list gets one placeholder, so the planned steps still print. */
export const planned = (found, placeholder) => (found.length > 0 || !DRY_RUN ? found : [placeholder]);

/**
 * Runs a command in `cwd` (default: the repo root), streaming its output. Throws when it fails. Under `--dry-run` it only
 * prints the command.
 */
export const run = (command, args, cwd = REPO_ROOT) => {
	if (DRY_RUN) {
		console.log(`[dry-run] cd ${cwd} && ${[command, ...args].join(" ")}`);
		return;
	}
	return execFileSync(command, args, { cwd, stdio: "inherit" });
};

/** Serials of Android devices in the `device` state (unauthorized and offline ones are skipped). */
export const androidSerials = () =>
	(tryOutput("adb", ["devices"]) ?? "")
		.split("\n")
		.map((line) => line.match(ANDROID_DEVICE_LINE)?.[1])
		.filter(Boolean);

const deviceCtlDevices = () => {
	const out = tryOutput("xcrun", ["devicectl", "list", "devices", "--json-output", "-"]);
	return out ? (JSON.parse(out).result?.devices ?? []) : [];
};

/**
 * UDIDs of connected iPhones. A paired iPhone reports `tunnelState: disconnected` until something talks to it, so each
 * paired one is touched first to open the tunnel.
 */
export const iosUdids = () => {
	if (process.platform !== "darwin") {
		return [];
	}
	for (const device of deviceCtlDevices()) {
		const hw = device.hardwareProperties ?? {};
		if (hw.deviceType === "iPhone" && device.connectionProperties?.pairingState === "paired") {
			tryOutput("xcrun", ["devicectl", "device", "info", "details", "--device", hw.udid, "--timeout", "10"]);
		}
	}
	return deviceCtlDevices()
		.filter(
			(d) =>
				d.hardwareProperties?.deviceType === "iPhone" &&
				d.hardwareProperties?.reality === "physical" &&
				d.connectionProperties?.tunnelState === "connected"
		)
		.map((d) => d.hardwareProperties.udid);
};

export const installAndroid = (serial, apkPath) => run("adb", ["-s", serial, "install", "-r", apkPath]);

export const launchAndroid = (serial, component) => run("adb", ["-s", serial, "shell", "am", "start", "-n", component]);

export const installIos = (udid, appPath) => run("xcrun", ["devicectl", "device", "install", "app", "--device", udid, appPath]);

export const launchIos = (udid, bundleId) => run("xcrun", ["devicectl", "device", "process", "launch", "--device", udid, bundleId]);

const isAlive = (pid) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
};

/**
 * Debug iOS runs need the Dart VM service that `flutter run` attaches, so `flutter run` stays alive detached until the
 * app reports it is up. Reuses a run that is still alive for the same device.
 */
export const startIosDebugRun = async (app, udid) => {
	if (DRY_RUN) {
		console.log(`[dry-run] flutter run -d ${udid} --debug (kept alive in the background)`);
		return;
	}
	const runDir = join(REPO_ROOT, "dist", app.name, "run");
	mkdirSync(runDir, { recursive: true });
	const logFile = join(runDir, `${udid}.log`);
	const pidFile = join(runDir, `${udid}.pid`);
	const previous = Number(readOr(pidFile).trim());
	if (previous && isAlive(previous)) {
		step(`flutter run already active for iOS device ${udid} (pid ${previous}); reusing it.`);
		return;
	}

	step(`Building, installing and launching (flutter run) on iOS device ${udid}...`);
	const fd = openSync(logFile, "w");
	const child = spawn("flutter", ["run", "-d", udid, "--debug"], {
		cwd: app.root,
		detached: true,
		stdio: ["ignore", fd, fd],
	});
	child.unref();
	writeFileSync(pidFile, String(child.pid));

	for (let waited = 0; waited < 180; waited += 2) {
		if (FLUTTER_READY.test(readOr(logFile))) {
			step(`iOS device ${udid} is running (log: ${logFile}).`);
			return;
		}
		if (!isAlive(child.pid)) {
			throw new Error(`flutter run exited before starting; see ${logFile}`);
		}
		// biome-ignore lint/performance/noAwaitInLoops: each poll waits for flutter run, one step at a time
		await delay(2000);
	}
	throw new Error(`Timed out waiting for flutter run on iOS device ${udid}; see ${logFile}`);
};

const macosRunning = (appName) => tryOutput("pgrep", ["-x", appName]) !== null;

/** Quits the running macOS app and waits for it to exit, so `open` starts a fresh copy. */
export const quitMacos = async (appName) => {
	if (DRY_RUN) {
		console.log(`[dry-run] quit ${appName} if it is running`);
		return;
	}
	if (!macosRunning(appName)) {
		return;
	}
	tryOutput("pkill", ["-x", appName]);
	for (let waited = 0; waited < 20 && macosRunning(appName); waited += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: each poll waits for the app to quit, one step at a time
		await delay(500);
	}
};

/** macOS builds run only when the app has a macos/ target and this machine is a Mac. */
export const macosAvailable = (app) => app.macos !== null && process.platform === "darwin";

/** The Android serials, iOS UDIDs and macOS availability for `app`; throws when nothing is connected. */
export const connectedDevices = (app) => {
	const android = app.android ? planned(androidSerials(), "<android-device>") : [];
	const ios = app.ios ? planned(iosUdids(), "<ios-device>") : [];
	const macos = DRY_RUN ? app.macos !== null : macosAvailable(app);
	if (android.length === 0 && ios.length === 0 && !macos) {
		throw new Error("No devices found (checked adb, xcrun devicectl and this Mac).");
	}
	return { android, ios, macos };
};

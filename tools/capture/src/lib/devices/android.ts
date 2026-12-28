import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ProgramRunner } from "./program.ts";
import { runProgram } from "./program.ts";

/** One running Android emulator: its AVD name and the serial `adb` knows it by. */
export type Emulator = { readonly name: string; readonly serial: string };

const ADB_INSTALL = "adb is not installed. Run: brew install --cask android-platform-tools";
/** Where a screenshot waits on the emulator until it is pulled. */
const REMOTE_SHOT = "/sdcard/stack-capture.png";
const DEVICE_LINE = /^(?<serial>\S+)\t(?<state>\S+)/u;
const DENSITY = /(?:Override|Physical) density: (?<dpi>\d+)/gu;
const NIGHT_MODE = /Night mode: (?<mode>\w+)/u;
/** dp are pixels at 160 dpi. */
const BASE_DPI = 160;

const adb = (programs: ProgramRunner, serial: string, args: readonly string[]): string => {
	const result = programs("adb", ["-s", serial, ...args]);
	if (result.error !== undefined || result.status !== 0) {
		const said = result.error ?? (result.stderr.trim() || result.stdout.trim());
		throw new Error(`adb ${args.slice(0, 2).join(" ")} failed: ${said}`);
	}
	return result.stdout.trim();
};

/** The serials `adb` can talk to, emulators and phones. */
const connected = (programs: ProgramRunner): string[] => {
	const result = programs("adb", ["devices"]);
	if (result.error !== undefined) {
		throw new Error(ADB_INSTALL);
	}
	if (result.status !== 0) {
		throw new Error(`adb devices failed: ${result.stderr.trim()}`);
	}
	return result.stdout.split("\n").flatMap((line) => {
		const found = DEVICE_LINE.exec(line.trim())?.groups;
		return found?.state === "device" && found.serial !== undefined ? [found.serial] : [];
	});
};

const runningEmulators = (serials: readonly string[], programs: ProgramRunner): Emulator[] =>
	serials
		.filter((serial) => serial.startsWith("emulator-"))
		.map((serial) => ({ name: adb(programs, serial, ["emu", "avd", "name"]).split("\n")[0]?.trim() ?? serial, serial }));

/**
 * Finds the one running emulator a device means (SPEC 5.3). It never starts one, and never picks a phone: only serials
 * that start with `emulator-` count.
 */
export const findEmulator = (device: string, wanted: string | undefined, programs: ProgramRunner = runProgram): Emulator => {
	const serials = connected(programs);
	if (wanted !== undefined && serials.includes(wanted) && !wanted.startsWith("emulator-")) {
		throw new Error(`${device}: "${wanted}" is a physical device; capture supports emulators only`);
	}
	const running = runningEmulators(serials, programs);
	const matching = wanted === undefined ? running : running.filter((emulator) => emulator.name === wanted);
	const [first] = matching;
	if (matching.length === 1 && first !== undefined) {
		return first;
	}
	if (matching.length > 1) {
		const names = matching.map((emulator) => emulator.name).join(", ");
		throw new Error(`${device}: ${matching.length} emulators are running (${names}). Set emulator to one of these names.`);
	}
	if (wanted !== undefined && running.length > 0) {
		throw new Error(`${device}: emulator "${wanted}" is not running. Start it: emulator -avd ${wanted}`);
	}
	throw new Error(`${device}: no Android emulator is running. Start one: emulator -avd ${wanted ?? "<name>"}`);
};

export const readTheme = (serial: string, programs: ProgramRunner): string =>
	NIGHT_MODE.exec(adb(programs, serial, ["shell", "cmd", "uimode", "night"]))?.groups?.mode ?? "no";

export const setTheme = (serial: string, mode: string, programs: ProgramRunner): void => {
	adb(programs, serial, ["shell", "cmd", "uimode", "night", mode]);
};

const demoMode = (serial: string, programs: ProgramRunner, command: string, extras: readonly string[] = []): void => {
	adb(programs, serial, ["shell", "am", "broadcast", "-a", "com.android.systemui.demo", "-e", "command", command, ...extras]);
};

/** A fixed status bar (9:41, full battery, no notifications), so that two pictures of one screen are the same. */
export const fixStatusBar = (serial: string, programs: ProgramRunner): void => {
	adb(programs, serial, ["shell", "settings", "put", "global", "sysui_demo_allowed", "1"]);
	demoMode(serial, programs, "enter");
	demoMode(serial, programs, "clock", ["-e", "hhmm", "0941"]);
	demoMode(serial, programs, "battery", ["-e", "level", "100", "-e", "plugged", "false"]);
	demoMode(serial, programs, "network", ["-e", "wifi", "show", "-e", "level", "4"]);
	demoMode(serial, programs, "notifications", ["-e", "visible", "false"]);
};

export const restoreStatusBar = (serial: string, programs: ProgramRunner): void => {
	demoMode(serial, programs, "exit");
};

/** A picture of the whole screen, written to `file` on this computer. */
export const screenshot = (serial: string, file: string, programs: ProgramRunner): void => {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	adb(programs, serial, ["shell", "screencap", "-p", REMOTE_SHOT]);
	adb(programs, serial, ["pull", REMOTE_SHOT, file]);
	adb(programs, serial, ["shell", "rm", REMOTE_SHOT]);
};

/** Pixels per dp: the last density `wm` prints wins, which is the override when there is one. */
export const pixelsPerDp = (serial: string, programs: ProgramRunner): number => {
	const dpi = [...adb(programs, serial, ["shell", "wm", "density"]).matchAll(DENSITY)].at(-1)?.groups?.dpi;
	return dpi === undefined ? 1 : Number(dpi) / BASE_DPI;
};

export const installApk = (serial: string, apk: string, programs: ProgramRunner): void => {
	adb(programs, serial, ["install", "-r", "-t", apk]);
};

export const stopApp = (serial: string, appId: string, programs: ProgramRunner): void => {
	adb(programs, serial, ["shell", "am", "force-stop", appId]);
};

const sdkRoot = (env: NodeJS.ProcessEnv): string =>
	env.ANDROID_HOME ?? env.ANDROID_SDK_ROOT ?? path.join(os.homedir(), "Library/Android/sdk");

/** The application ID inside an APK, read with the newest `aapt2` of the SDK. */
export const apkId = (apk: string, programs: ProgramRunner, env: NodeJS.ProcessEnv = process.env): string => {
	const tools = path.join(sdkRoot(env), "build-tools");
	const versions = fs.existsSync(tools) ? fs.readdirSync(tools).sort((a, b) => a.localeCompare(b, "en", { numeric: true })) : [];
	const newest = versions.at(-1);
	if (newest === undefined) {
		throw new Error(`No Android build tools in ${tools}. Install them in Android Studio, or set ANDROID_HOME.`);
	}
	const result = programs(path.join(tools, newest, "aapt2"), ["dump", "packagename", apk]);
	return result.status === 0 ? result.stdout.trim() : "";
};

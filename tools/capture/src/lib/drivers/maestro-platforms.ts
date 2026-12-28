import fs from "node:fs";
import type { Emulator } from "../devices/android.ts";
import {
	fixStatusBar,
	installApk,
	pixelsPerDp,
	readTheme,
	restoreStatusBar,
	screenshot,
	setTheme,
	stopApp,
} from "../devices/android.ts";
import type { ProgramRunner } from "../devices/program.ts";
import type { Simulator } from "../devices/simulator.ts";
import { createScrcpyRecorder } from "../video/scrcpy-recorder.ts";
import { createSimulatorRecorder } from "../video/simulator-recorder.ts";
import { failure } from "./plan-jobs.ts";

export type MaestroTarget = (Simulator & { kind: "ios-simulator" }) | (Emulator & { kind: "android-emulator" });

/** The screen in the units Maestro swipes in, and how many of them make one logical pixel. */
export type Screen = { height: number; unit: number; width: number };

/** What differs between an iOS simulator and an Android emulator around a Maestro flow. */
export type MaestroPlatform = {
	/** What `maestro --device` takes. */
	id: string;
	install: (appPath: string) => void;
	fixStatusBar: () => void;
	/** The system theme now, to put back with `restore`. */
	readTheme: () => string;
	setTheme: (theme: string) => void;
	screen: (file: string) => Screen;
	recorder: (leadMs: number) => ReturnType<typeof createSimulatorRecorder>;
	/** Stops the app and gives back the clock and theme. A step that fails is reported, and the rest still run. */
	restore: (appId: string, theme: string, onProblem: (message: string) => void) => void;
};

/** The size of a PNG, from its header. */
const pngSize = (file: string): { height: number; width: number } => {
	const header = fs.readFileSync(file);
	return { height: header.readUInt32BE(20), width: header.readUInt32BE(16) };
};

const simctl = (programs: ProgramRunner, args: readonly string[]): string => {
	const result = programs("xcrun", ["simctl", ...args]);
	if (result.status !== 0) {
		throw failure(`xcrun simctl ${args[0]} failed: ${result.stderr.trim()}`);
	}
	return result.stdout.trim();
};

const iosPlatform = (target: Simulator, programs: ProgramRunner): MaestroPlatform => ({
	// A fixed clock: two pictures of the same screen are then the same file.
	fixStatusBar: () => {
		const clock = ["--time", "9:41", "--batteryState", "charged", "--batteryLevel", "100"];
		simctl(programs, ["status_bar", target.udid, "override", ...clock]);
	},
	id: target.udid,
	install: (appPath) => {
		simctl(programs, ["install", target.udid, appPath]);
	},
	readTheme: () => simctl(programs, ["ui", target.udid, "appearance"]),
	recorder: (leadMs) => createSimulatorRecorder({ leadMs, udid: target.udid }),
	restore: (appId, theme, onProblem) => {
		// The app may not be running.
		programs("xcrun", ["simctl", "terminate", target.udid, appId]);
		for (const args of [
			["status_bar", target.udid, "clear"],
			["ui", target.udid, "appearance", theme],
		]) {
			if (programs("xcrun", ["simctl", ...args]).status !== 0) {
				onProblem(`Could not restore ${target.name}; run: xcrun simctl ${args.join(" ")}`);
			}
		}
	},
	/** Maestro swipes in points: a screenshot's pixels divided by the simulator's scale (2 for iPad, else 3). */
	screen: (file) => {
		const taken = programs("xcrun", ["simctl", "io", target.udid, "screenshot", "--type=png", file]);
		if (taken.status !== 0) {
			throw failure(`Could not read the screen of ${target.name}: ${taken.stderr.trim()}`);
		}
		const scale = target.family === "ipad" ? 2 : 3;
		const { height, width } = pngSize(file);
		return { height: height / scale, unit: 1, width: width / scale };
	},
	setTheme: (theme) => {
		simctl(programs, ["ui", target.udid, "appearance", theme]);
	},
});

const androidPlatform = (target: Emulator, programs: ProgramRunner): MaestroPlatform => {
	const { name, serial } = target;
	return {
		fixStatusBar: () => fixStatusBar(serial, programs),
		id: serial,
		install: (appPath) => installApk(serial, appPath, programs),
		readTheme: () => readTheme(serial, programs),
		recorder: (leadMs) => createScrcpyRecorder({ leadMs, programs, serial }),
		restore: (appId, theme, onProblem) => {
			const attempt = (what: string, restore: () => void): void => {
				try {
					restore();
				} catch (error) {
					onProblem(`Could not restore ${what} of ${name}: ${(error as Error).message}`);
				}
			};
			attempt("the app", () => stopApp(serial, appId, programs));
			attempt("the status bar", () => restoreStatusBar(serial, programs));
			attempt("the theme", () => setTheme(serial, theme, programs));
		},
		/** Maestro swipes in pixels on Android, and `scroll.by` is in dp. */
		screen: (file) => {
			screenshot(serial, file, programs);
			return { ...pngSize(file), unit: pixelsPerDp(serial, programs) };
		},
		setTheme: (theme) => setTheme(serial, theme === "dark" ? "yes" : "no", programs),
	};
};

export const maestroPlatform = (target: MaestroTarget, programs: ProgramRunner): MaestroPlatform =>
	target.kind === "android-emulator" ? androidPlatform(target, programs) : iosPlatform(target, programs);

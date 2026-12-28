import fs from "node:fs";
import path from "node:path";
import type { DeviceConfig } from "../config/index.ts";
import { findEmulator, screenshot } from "../devices/android.ts";
import { captureWindow, resizeWindow, windowId } from "../devices/mac-window.ts";
import type { ProgramRunner } from "../devices/program.ts";
import { runProgram } from "../devices/program.ts";
import type { SimulatorWanted } from "../devices/simulator.ts";
import { findBootedSimulator } from "../devices/simulator.ts";

/** Where a Flutter device runs: a booted simulator, a running emulator, or this Mac's window of the app. */
export type FlutterTarget =
	| { kind: "android-emulator"; name: string; serial: string }
	| { kind: "ios-simulator"; name: string; udid: string }
	| { kind: "mac-window"; processName: string };

export const HARNESS_TARGET = "integration_test/capture_harness_test.dart";
export const OLD_HARNESS_TARGET = "integration_test/capture_test.dart";

/** The `flutter drive` arguments: the host driver, the test, the device, then one `--dart-define` per entry. */
export const driveArgs = (options: { defines: Readonly<Record<string, string>>; deviceId: string; target: string }): string[] => [
	"drive",
	"--driver=test_driver/integration_test.dart",
	`--target=${options.target}`,
	"-d",
	options.deviceId,
	...Object.entries(options.defines).map(([key, value]) => `--dart-define=${key}=${value}`),
];

/** The -d value `flutter drive` takes for the target. */
export const flutterDeviceId = (target: FlutterTarget): string => {
	if (target.kind === "android-emulator") {
		return target.serial;
	}
	return target.kind === "ios-simulator" ? target.udid : "macos";
};

/** `simulator` in capture.yaml is a family, or one exact simulator name (SPEC 3.6). */
export const simulatorWanted = (simulator: string): SimulatorWanted =>
	simulator === "iphone" || simulator === "ipad" || simulator === "duo" ? { family: simulator } : { name: simulator };

const PRODUCT_NAME = /^PRODUCT_NAME\s*=\s*(?<name>.+)$/mu;

/** The Mac app's process name, which is the window owner the grab finds (SPEC 5.2: PRODUCT_NAME). */
export const macProcessName = (appRoot: string): string => {
	const file = path.join(appRoot, "macos/Runner/Configs/AppInfo.xcconfig");
	const name = fs.existsSync(file) ? PRODUCT_NAME.exec(fs.readFileSync(file, "utf8"))?.[1]?.trim() : undefined;
	if (!name) {
		throw new Error(`No PRODUCT_NAME in ${path.relative(process.cwd(), file)}: add the macOS target first.`);
	}
	return name;
};

/** Resolves one device to what `flutter drive` runs on. Other kinds are not Flutter targets in this version. */
export const resolveFlutterTarget = (
	device: string,
	deviceConfig: DeviceConfig,
	appRoot: string,
	programs: ProgramRunner = runProgram
): FlutterTarget => {
	if (deviceConfig.kind === "ios-simulator") {
		const simulator = findBootedSimulator(device, simulatorWanted(deviceConfig.simulator ?? "iphone"), programs);
		return { kind: "ios-simulator", name: simulator.name, udid: simulator.udid };
	}
	if (deviceConfig.kind === "android-emulator") {
		return { kind: "android-emulator", ...findEmulator(device, deviceConfig.emulator, programs) };
	}
	if (deviceConfig.kind === "mac-window") {
		return { kind: "mac-window", processName: macProcessName(appRoot) };
	}
	throw new Error(`${device}: Flutter cannot capture kind "${deviceConfig.kind}"`);
};

const FLUTTER_INSTALL = "flutter is not installed. Install Flutter: https://docs.flutter.dev/get-started/install";

/**
 * SPEC 5.3: every selected device is found before any service or build starts, and one missing device stops the run.
 * Two devices on one simulator (duo and duo-closed) are refused, because they would fight over its display.
 */
export const preflightFlutter = (
	devices: ReadonlyArray<{ device: string; deviceConfig: DeviceConfig }>,
	appRoot: string,
	programs: ProgramRunner = runProgram
): Map<string, FlutterTarget> => {
	if (programs("flutter", ["--version"]).error !== undefined) {
		throw new Error(FLUTTER_INSTALL);
	}
	const targets = new Map<string, FlutterTarget>();
	for (const { device, deviceConfig } of devices) {
		targets.set(device, resolveFlutterTarget(device, deviceConfig, appRoot, programs));
	}
	const simulators = [...targets.entries()].filter(([, target]) => target.kind === "ios-simulator");
	const udids = simulators.map(([, target]) => (target.kind === "ios-simulator" ? target.udid : ""));
	if (new Set(udids).size !== udids.length) {
		throw new Error("duo and duo-closed use the same simulator. Fold or unfold it, then run them one at a time with --device.");
	}
	return targets;
};

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The window's size is set once, then the first grab waits 1200 ms for the window to settle; later grabs wait 400 ms (SPEC 5.2). */
const FIRST_GRAB_WAIT_MS = 1200;
const NEXT_GRAB_WAIT_MS = 400;

export type WindowGrab = { file: string; label: string };

/** A window that has only just opened can refuse a resize, so it is tried again. */
const resizeSettled = async (
	processName: string,
	size: readonly [number, number],
	programs: ProgramRunner,
	triesLeft = 3
): Promise<string | undefined> => {
	const problem = resizeWindow(processName, size, programs);
	if (problem === undefined || triesLeft <= 1) {
		return problem;
	}
	await sleep(NEXT_GRAB_WAIT_MS);
	return await resizeSettled(processName, size, programs, triesLeft - 1);
};

/** A window that is still moving or changing Spaces cannot be read, so a refused grab is tried again. */
const captureSettled = async (processName: string, target: string, programs: ProgramRunner, label: string, triesLeft = 3) => {
	const id = windowId(processName, programs);
	if (id === undefined) {
		throw new Error(`${label}: no "${processName}" window to capture`);
	}
	const failure = captureWindow(id, target, programs);
	if (failure === undefined || triesLeft <= 1) {
		return failure;
	}
	await sleep(NEXT_GRAB_WAIT_MS);
	return await captureSettled(processName, target, programs, label, triesLeft - 1);
};

/**
 * Takes the picture of the Mac window for each `shot` (or old-harness `CAPTURE_SHOT`), one at a time, in the order they
 * arrive. A failed resize or grab fails the run with the message; the first grab resizes the window to `size`.
 */
export const createWindowGrabber = (options: {
	outDir: string;
	processName: string;
	programs?: ProgramRunner;
	size?: readonly [number, number];
	/** Longest a grab may take, in ms (the plan's holdMs); a slower grab stops the run. */
	holdMs?: number;
}): ((grab: WindowGrab) => Promise<void>) => {
	const programs = options.programs ?? runProgram;
	let resized = false;
	let queue: Promise<void> = Promise.resolve();

	const grabOne = async ({ file, label }: WindowGrab): Promise<void> => {
		const started = Date.now();
		if (windowId(options.processName, programs) === undefined) {
			throw new Error(`${label}: no "${options.processName}" window to capture`);
		}
		if (resized) {
			await sleep(NEXT_GRAB_WAIT_MS);
		} else {
			resized = true;
			if (options.size !== undefined) {
				const problem = await resizeSettled(options.processName, options.size, programs);
				if (problem !== undefined) {
					throw new Error(`${label}: ${problem}`);
				}
			}
			await sleep(FIRST_GRAB_WAIT_MS);
		}
		const target = path.join(options.outDir, file);
		fs.mkdirSync(path.dirname(target), { recursive: true });
		const failure = await captureSettled(options.processName, target, programs, label);
		if (failure !== undefined) {
			throw new Error(`${label}: ${failure}`);
		}
		if (options.holdMs !== undefined && Date.now() - started > options.holdMs) {
			throw new Error(`${label}: the window grab took longer than ${options.holdMs} ms`);
		}
	};

	return (grab) => {
		queue = queue.then(() => grabOne(grab));
		return queue;
	};
};

/** Takes the picture of the emulator's screen for each `shot`, in the order they arrive. */
export const createEmulatorGrabber = (options: {
	outDir: string;
	programs?: ProgramRunner;
	serial: string;
	/** Longest a grab may take, in ms (the plan's holdMs); a slower grab stops the run. */
	holdMs?: number;
}): ((grab: WindowGrab) => Promise<void>) => {
	const programs = options.programs ?? runProgram;
	const take = ({ file, label }: WindowGrab): void => {
		const started = Date.now();
		try {
			screenshot(options.serial, path.join(options.outDir, file), programs);
		} catch (error) {
			throw new Error(`${label}: ${(error as Error).message}`, { cause: error });
		}
		if (options.holdMs !== undefined && Date.now() - started > options.holdMs) {
			throw new Error(`${label}: the screenshot took longer than ${options.holdMs} ms`);
		}
	};
	// A failure arrives as a rejected promise, like the Mac window's.
	return (grab) =>
		new Promise((resolve) => {
			take(grab);
			resolve();
		});
};

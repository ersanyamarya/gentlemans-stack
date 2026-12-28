/**
 * The 1.3.0 capture, for an app that still has only the `capture` block in brand-assets.config.json (SPEC 7.4): one
 * `flutter drive` of integration_test/capture_test.dart per simulator and one for this Mac, with the screen list in
 * CAPTURE_PLAN. The first booted simulator of each kind is used, as before. An app with a capture.yaml does not come
 * here; capture.ts runs the capture tool for it.
 *
 * Simulators run one after another: they share one `build/` folder. Flutter takes the screenshot itself on a
 * simulator; on this Mac the test prints `CAPTURE_SHOT <name>` and the window is grabbed with `screencapture`.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { captureWindow, listSimulators, resizeWindow, windowId } from "@gentlemans-stack/capture";
import type { Device } from "./config.ts";
import type { Context } from "./context.ts";

const CAPTURE_SHOT = /CAPTURE_SHOT (?<name>\S+)/u;
const PRODUCT_NAME = /^PRODUCT_NAME\s*=\s*(?<name>.+)$/mu;
const DRIVE = ["drive", "--driver=test_driver/integration_test.dart", "--target=integration_test/capture_test.dart"];
const MAC_SIZE = [1440, 900] as const;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The Mac app's process name, which is the window owner `screencapture` finds. */
const macProcessName = (context: Context): string => {
	const file = context.appFile("macos/Runner/Configs/AppInfo.xcconfig");
	const name = fs.existsSync(file) ? PRODUCT_NAME.exec(fs.readFileSync(file, "utf8"))?.[1]?.trim() : undefined;
	if (!name) {
		throw new Error(`No PRODUCT_NAME in apps/${context.app}/macos/Runner/Configs/AppInfo.xcconfig: add the macOS target first.`);
	}
	return name;
};

/** `--dart-define` arguments: the capture plan, then the app's own flags (such as DEMO=true). */
const defines = (context: Context, extra: Readonly<Record<string, string>>): string[] => {
	const block = context.config.capture;
	if (block === undefined) {
		throw new Error("The legacy capture needs the capture block in brand-assets.config.json.");
	}
	return Object.entries({ ...block.dartDefines, CAPTURE_PLAN: JSON.stringify(block.screens), ...extra }).map(
		([key, value]) => `--dart-define=${key}=${value}`
	);
};

const driveSimulator = (context: Context, udid: string, outDir: string): boolean =>
	spawnSync("flutter", [...DRIVE, "-d", udid, ...defines(context, {})], {
		cwd: context.appRoot,
		env: { ...process.env, CAPTURE_DIR: outDir },
		stdio: "inherit",
	}).status === 0;

/** Runs the test on this Mac and grabs the window whenever the test prints `CAPTURE_SHOT <name>`. */
const driveMac = (context: Context, outDir: string): Promise<boolean> =>
	new Promise((resolve) => {
		const processName = macProcessName(context);
		const child = spawn("flutter", [...DRIVE, "-d", "macos", ...defines(context, { CAPTURE_DESKTOP: "true" })], {
			cwd: context.appRoot,
			env: { ...process.env, CAPTURE_DIR: outDir },
			stdio: ["ignore", "pipe", "inherit"],
		});
		let resized = false;
		// One grab at a time, in the order the test announced them.
		let queue: Promise<void> = Promise.resolve();

		const grab = async (name: string): Promise<void> => {
			const id = windowId(processName);
			if (id === undefined) {
				console.error(`  No "${processName}" window to capture for ${name}.`);
				return;
			}
			if (resized) {
				await sleep(400);
			} else {
				resized = true;
				const problem = resizeWindow(processName, MAC_SIZE);
				if (problem !== undefined) {
					// 1.3.0 behaviour: a failed resize is only a warning.
					console.warn(problem);
				}
				await sleep(1200);
			}
			// The harness names a dark shot `dark/<screen>`, so the folder may not exist yet.
			const target = path.join(outDir, `${name}.png`);
			fs.mkdirSync(path.dirname(target), { recursive: true });
			const failure = captureWindow(windowId(processName) ?? id, target);
			console.log(failure === undefined ? `  wrote ${path.relative(context.dist, target)}` : `  failed ${name}: ${failure}`);
		};

		readline.createInterface({ input: child.stdout }).on("line", (line) => {
			console.log(line);
			const name = CAPTURE_SHOT.exec(line)?.[1];
			if (name) {
				queue = queue.then(() => grab(name));
			}
		});
		child.on("close", (code) => {
			queue.then(
				() => resolve(code === 0),
				() => resolve(false)
			);
		});
	});

/** Each simulator device and the kind of simulator it runs on. `duo-closed` is the Duo folded: the same simulator, its outer display. */
const SIMULATOR_DEVICES = [
	{ device: "iphone", kind: "iphone" },
	{ device: "ipad", kind: "ipad" },
	{ device: "duo", kind: "duo" },
	{ device: "duo-closed", kind: "duo" },
] as const;

/** Runs the 1.3.0 capture for the named devices, or every device of the capture block. Returns the exit code. */
export const runLegacyCapture = async (context: Context, requested: readonly string[]): Promise<number> => {
	const block = context.config.capture;
	if (block === undefined) {
		throw new Error("The legacy capture needs the capture block in brand-assets.config.json.");
	}
	for (const device of requested) {
		if (!block.devices.includes(device as Device)) {
			throw new Error(`"${device}" is not in capture.devices of apps/${context.app}/brand-assets.config.json.`);
		}
	}
	const devices: readonly string[] = requested.length > 0 ? requested : block.devices;
	const failures: string[] = [];
	const booted = listSimulators("booted");
	for (const { device, kind } of SIMULATOR_DEVICES) {
		if (!devices.includes(device)) {
			continue;
		}
		const simulator = booted.find((candidate) => candidate.family === kind);
		if (!simulator) {
			failures.push(`${device} (no booted simulator)`);
			continue;
		}
		const outDir = path.join(context.captures, device);
		console.log(`\n== ${simulator.name} (${simulator.udid}) -> ${path.relative(context.dist, outDir)}/`);
		if (!driveSimulator(context, simulator.udid, outDir)) {
			failures.push(simulator.name);
		}
	}
	if (devices.includes("macos")) {
		const outDir = path.join(context.captures, "macos");
		console.log(`\n== This Mac -> ${path.relative(context.dist, outDir)}/`);
		if (!(await driveMac(context, outDir))) {
			failures.push("macOS");
		}
	}
	if (failures.length > 0) {
		console.error(`\nCapture failed on: ${failures.join(", ")}`);
		return 1;
	}
	return 0;
};

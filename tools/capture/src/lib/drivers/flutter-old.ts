import fs from "node:fs";
import path from "node:path";
import type { ShotJobPlan } from "../checks.ts";
import { mergeEnv } from "../demo-services.ts";
import { describeExit, startCommand } from "../run-command.ts";
import type { FlutterDeviceOptions, FlutterDeviceResult } from "./flutter.ts";
import { createWindowGrabber, driveArgs, flutterDeviceId, OLD_HARNESS_TARGET } from "./flutter-targets.ts";

/** Printed for an app that still has the 1.3.0 harness (SPEC 5.2). */
export const OLD_HARNESS_NOTE = 'This app has the old capture harness: screenshots only. See "Upgrade" in the README.';

const CANNOT_DO = "the old capture harness cannot do this; upgrade it";
const CAPTURE_SHOT = /CAPTURE_SHOT (?<name>\S+)/u;

/** One entry of the 1.3.0 plan: `{ action?, name, route, waitMs? }`. The old test walks both themes itself. */
type OldPlanScreen = { action?: string; name: string; route: string; waitMs: number };

/**
 * The 1.3.0 plan for one device. The old harness can do only what its plan could say: both themes, and screens with no
 * step or one `do`. Anything else stops the run with the upgrade message, before the app starts.
 */
export const oldPlanScreens = (device: string, jobs: readonly ShotJobPlan[], themes: readonly string[]): OldPlanScreen[] => {
	if (themes.length !== 2) {
		throw new Error(`${device}: ${CANNOT_DO}`);
	}
	const light = jobs.filter((job) => job.theme === "light");
	const names = new Set(light.map((job) => job.name));
	if (jobs.some((job) => !names.has(job.name))) {
		throw new Error(`${device}: ${CANNOT_DO}`);
	}
	return light.map((job) => {
		const [step, ...rest] = job.screen.steps;
		if (rest.length > 0 || (step !== undefined && Object.keys(step)[0] !== "do")) {
			throw new Error(`${device}: ${CANNOT_DO}`);
		}
		const action = step === undefined ? undefined : (step as { do: string }).do;
		return {
			...(action === undefined ? {} : { action }),
			name: job.name,
			route: job.screen.open,
			waitMs: job.screen.waitMs,
		};
	});
};

/**
 * The old harness, `integration_test/capture_test.dart`: screenshots only. It reads `CAPTURE_PLAN` as the screen list,
 * prints `CAPTURE_SHOT <name>` on the Mac (where the tool grabs the window), and is done when the process exits 0 with
 * every file written (the checks name any missing one).
 */
export const runOldFlutterDevice = async (options: FlutterDeviceOptions): Promise<FlutterDeviceResult> => {
	const { config, device, filtered, jobs, target } = options;
	if (filtered) {
		throw new Error(`${device}: ${CANNOT_DO}`);
	}
	const screens = oldPlanScreens(device, jobs, config.themes);
	options.log?.(OLD_HARNESS_NOTE, "stdout");

	const isMac = target.kind === "mac-window";
	const outDir = path.resolve(options.capturesDir, device);
	fs.mkdirSync(outDir, { recursive: true });
	const grab =
		target.kind === "mac-window"
			? createWindowGrabber({
					outDir,
					processName: target.processName,
					...(options.programs === undefined ? {} : { programs: options.programs }),
					...(options.deviceConfig.size === undefined ? {} : { size: options.deviceConfig.size }),
				})
			: undefined;
	const defines = {
		...config.demo.defines,
		CAPTURE_PLAN: JSON.stringify(screens),
		DEMO: "true",
		...(isMac ? { CAPTURE_DESKTOP: "true" } : {}),
	};
	const env = mergeEnv(process.env, config.demo.env, { CAPTURE_DIR: outDir });

	const grabs: Promise<void>[] = [];
	const running = startCommand({
		args: driveArgs({ defines, deviceId: flutterDeviceId(target), target: OLD_HARNESS_TARGET }),
		command: options.command ?? "flutter",
		cwd: options.appRoot,
		env,
		killGraceMs: 5000,
		onLine: (line, stream) => {
			options.log?.(line, stream);
			const name = CAPTURE_SHOT.exec(line)?.[1];
			if (name !== undefined && grab !== undefined) {
				grabs.push(grab({ file: `${name}.png`, label: `${device}: ${name}` }));
			}
		},
	});
	const onAbort = (): void => running.stop();
	options.signal?.addEventListener("abort", onAbort, { once: true });
	const exit = await running.done;
	options.signal?.removeEventListener("abort", onAbort);
	await Promise.all(grabs);
	if (exit.code !== 0) {
		throw new Error(`${device}: the old capture harness ended with ${describeExit(exit)}`);
	}

	return {
		protocol: 0,
		shots: jobs.map((job) => ({
			device,
			deviceConfig: options.deviceConfig,
			file: job.file,
			name: job.name,
			sameAs: job.screen.sameAs,
			sameInThemes: job.screen.sameInThemes,
			shotBy: isMac ? "host" : "harness",
			theme: job.theme,
		})),
	};
};

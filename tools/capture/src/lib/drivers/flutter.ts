import fs from "node:fs";
import path from "node:path";
import type { CheckShot, ShotJobPlan } from "../checks.ts";
import type { CaptureConfig, DeviceConfig } from "../config/index.ts";
import { mergeEnv } from "../demo-services.ts";
import { fixStatusBar, restoreStatusBar } from "../devices/android.ts";
import { keepInFront } from "../devices/mac-window.ts";
import type { ProgramRunner } from "../devices/program.ts";
import { runProgram } from "../devices/program.ts";
import type { CapturePlan } from "../protocol.ts";
import { PROTOCOL_VERSION } from "../protocol.ts";
import type { Stream } from "../run-command.ts";
import { startCommand } from "../run-command.ts";
import type { JourneyJobPlan, JourneyRecording } from "../video/journeys.ts";
import { createMacRecorder } from "../video/mac-recorder.ts";
import { createScrcpyRecorder } from "../video/scrcpy-recorder.ts";
import { createSimulatorRecorder } from "../video/simulator-recorder.ts";
import { runOldFlutterDevice } from "./flutter-old.ts";
import type { FlutterTarget } from "./flutter-targets.ts";
import {
	createEmulatorGrabber,
	createWindowGrabber,
	driveArgs,
	flutterDeviceId,
	HARNESS_TARGET,
	OLD_HARNESS_TARGET,
} from "./flutter-targets.ts";
import { buildJourneyJobs, buildPlanJobs, cleanPlanJobs } from "./plan-jobs.ts";
import { JOURNEY_FPS, runPlanProcess, STOP_GRACE_MS } from "./plan-process.ts";

/** SPEC 6.2: on the Mac the host grabs each shot, and the harness keeps still for this long after `shot`. */
export const HOST_HOLD_MS = 6000;
/** SPEC 6.2: how long the harness keeps still around a journey that the host films. */
export const FILM_LEAD_MS = 3000;
export const FILM_TAIL_MS = 1000;

export type FlutterDeviceOptions = {
	app: string;
	/** The app folder, where pubspec.yaml is and `flutter drive` runs. */
	appRoot: string;
	capturesDir: string;
	/** The program that runs `drive`. "flutter" in a real run; tests put a stand-in here. */
	command?: string;
	config: CaptureConfig;
	device: string;
	deviceConfig: DeviceConfig;
	/** A filtered run (`--device`, `--theme`, `--only`): the old harness cannot run one. */
	filtered: boolean;
	/** For tests, which cannot wait the real lead. */
	filmLeadMs?: number;
	jobs: readonly ShotJobPlan[];
	journeys?: readonly JourneyJobPlan[];
	log?: (line: string, stream: Stream) => void;
	onCleanupProblem?: (message: string) => void;
	/** Where the raw recordings go; needed with `journeys`. */
	rawDir?: string;
	/** The program that runs `simctl` to record. "xcrun" in a real run; tests put a stand-in here. */
	recorderCommand?: string;
	/** Runs osascript and screencapture for a Mac window, and adb for an emulator; the default runs them. */
	programs?: ProgramRunner;
	run: string;
	signal?: AbortSignal;
	target: FlutterTarget;
};

export type FlutterDeviceResult = {
	/** 0 when the app has the old harness (screenshots only), else the protocol version. */
	protocol: 0 | typeof PROTOCOL_VERSION;
	recordings?: JourneyRecording[];
	shots: CheckShot[];
};

/** The host recorder for the target: the simulator's own, `scrcpy`, or a rectangle of the screen for a Mac window. */
const createRecorder = (options: FlutterDeviceOptions) => {
	const { recorderCommand: command, target } = options;
	const shared = { ...(command === undefined ? {} : { command }), leadMs: options.filmLeadMs ?? FILM_LEAD_MS };
	if (target.kind === "android-emulator") {
		const { programs } = options;
		return createScrcpyRecorder({ ...shared, ...(programs === undefined ? {} : { programs }), serial: target.serial });
	}
	return target.kind === "mac-window"
		? createMacRecorder({
				...shared,
				processName: target.processName,
				...(options.programs === undefined ? {} : { programs: options.programs }),
				size: options.deviceConfig.size ?? [1440, 900],
			})
		: createSimulatorRecorder({ ...shared, udid: target.udid });
};

/** On the Mac and on Android the host takes the picture, when the harness says `shot` (SPEC 5.2). */
const hostGrabber = (options: FlutterDeviceOptions, outDir: string) => {
	const { deviceConfig, programs, target } = options;
	const shared = { holdMs: HOST_HOLD_MS, outDir, ...(programs === undefined ? {} : { programs }) };
	if (target.kind !== "mac-window") {
		// A simulator's harness takes its own pictures.
		return target.kind === "android-emulator" ? createEmulatorGrabber({ ...shared, serial: target.serial }) : undefined;
	}
	return createWindowGrabber({
		...shared,
		processName: target.processName,
		...(deviceConfig.size === undefined ? {} : { size: deviceConfig.size }),
	});
};

/** Holds what the host's pictures need while the app runs, and says how to let it go. */
const prepareHost = (options: FlutterDeviceOptions): (() => void) | undefined => {
	const { target } = options;
	const programs = options.programs ?? runProgram;
	if (target.kind === "mac-window") {
		return keepInFront(target.processName, options.programs);
	}
	if (target.kind === "android-emulator") {
		const restore = (): void => {
			try {
				restoreStatusBar(target.serial, programs);
			} catch (error) {
				options.onCleanupProblem?.(`Could not restore the status bar of ${target.name}: ${(error as Error).message}`);
			}
		};
		try {
			fixStatusBar(target.serial, programs);
		} catch (error) {
			// It may have failed half-way, with the bar already in demo mode.
			restore();
			throw error;
		}
		return restore;
	}
	return undefined;
};

/** The journeys of one simulator: their plan jobs, and the recorder that follows the harness's events. */
const createFilming = (options: FlutterDeviceOptions) => {
	const { config, device } = options;
	const jobs = buildJourneyJobs(options.journeys ?? [], config.timeouts.step);
	const recorder = jobs.length > 0 ? createRecorder(options) : undefined;
	const recordings: JourneyRecording[] = [];
	const rawDir = options.rawDir ?? "";
	return {
		film:
			recorder === undefined
				? undefined
				: {
						end: async (job: { id: string; name: string; theme: string }): Promise<void> => {
							const recorded = jobs.find((candidate) => candidate.id === job.id)?.recorded;
							const recording = await recorder.end(`${device}/${job.theme}/${job.name}`);
							if (recorded !== undefined) {
								recordings.push({ job: recorded, recording });
							}
						},
						start: (job: { id: string }): void => {
							fs.mkdirSync(rawDir, { recursive: true });
							recorder.start(path.join(rawDir, `${device}-${job.id}.mp4`));
						},
					},
		jobs,
		recordings,
		stop: async (): Promise<void> => {
			await recorder?.stop();
		},
	};
};

/** Runs the new harness for one device: one `flutter drive` process that answers with protocol events. */
const driveFlutterDevice = async (options: FlutterDeviceOptions): Promise<FlutterDeviceResult> => {
	const { config, device, deviceConfig, jobs, target } = options;
	const hasHarness = fs.existsSync(path.join(options.appRoot, HARNESS_TARGET));
	if (!hasHarness && fs.existsSync(path.join(options.appRoot, OLD_HARNESS_TARGET))) {
		return runOldFlutterDevice(options);
	}
	if (!hasHarness) {
		throw new Error(`${device}: no capture harness: add ${HARNESS_TARGET} (the mobile-app generator writes it)`);
	}

	const isHost = target.kind !== "ios-simulator";
	const shotBy = isHost ? "host" : "harness";
	const outDir = path.resolve(options.capturesDir, device);
	fs.mkdirSync(outDir, { recursive: true });
	const planJobs = buildPlanJobs(jobs, config.timeouts.step);
	const filming = createFilming(options);
	const plan: CapturePlan = {
		app: config.app,
		device: {
			kind: deviceConfig.kind,
			name: device,
			...(deviceConfig.scale === undefined ? {} : { scale: deviceConfig.scale }),
			...(deviceConfig.size === undefined ? {} : { size: deviceConfig.size }),
		},
		film: { by: "host", fps: JOURNEY_FPS, leadMs: FILM_LEAD_MS, tailMs: FILM_TAIL_MS },
		holdMs: isHost ? HOST_HOLD_MS : 0,
		jobs: cleanPlanJobs(planJobs, filming.jobs),
		outDir,
		protocol: PROTOCOL_VERSION,
		run: options.run,
		shotBy,
		stateDir: null,
		timeouts: config.timeouts,
	};
	const env = mergeEnv(process.env, config.demo.env, { CAPTURE_DIR: outDir });
	const args = driveArgs({
		defines: { ...config.demo.defines, CAPTURE_PLAN: JSON.stringify(plan), DEMO: "true" },
		deviceId: flutterDeviceId(target),
		target: HARNESS_TARGET,
	});
	const grab = hostGrabber(options, outDir);

	const release = prepareHost(options);
	const { takenAt } = await runPlanProcess({
		config,
		...(filming.film === undefined ? {} : { film: filming.film }),
		device,
		exceptionMarker: {
			message: `${device}: the Flutter test failed; see the output above`,
			text: "EXCEPTION CAUGHT BY FLUTTER TEST FRAMEWORK",
		},
		...(options.log === undefined ? {} : { log: options.log }),
		...(grab === undefined ? {} : { onShot: (job) => grab({ file: job.file, label: `${device}/${job.theme}/${job.name}` }) }),
		...(options.onCleanupProblem === undefined ? {} : { onCleanupProblem: options.onCleanupProblem }),
		plan,
		run: options.run,
		...(options.signal === undefined ? {} : { signal: options.signal }),
		start: (onLine) =>
			startCommand({
				args,
				command: options.command ?? "flutter",
				cwd: options.appRoot,
				env,
				killGraceMs: STOP_GRACE_MS,
				onLine,
			}),
	}).finally(async () => {
		release?.();
		await filming.stop();
	});

	return {
		protocol: PROTOCOL_VERSION,
		recordings: filming.recordings,
		shots: planJobs.map((job) => ({
			device,
			deviceConfig,
			file: job.shot.file,
			name: job.name,
			sameAs: job.shot.screen.sameAs,
			sameInThemes: job.shot.screen.sameInThemes,
			shotBy,
			takenAt: takenAt.get(job.id),
			theme: job.theme,
		})),
	};
};

/**
 * Flutter keeps a build's `--dart-define` values in the generated Xcode settings. Left there, the next run from Xcode would
 * start in demo mode on the app's real ID, so the settings are written again without them, after a failed run too.
 */
const resetBuildSettings = async (options: FlutterDeviceOptions): Promise<void> => {
	const platform = options.target.kind === "mac-window" ? ["macos"] : ["ios", "--simulator"];
	const exit = await startCommand({
		args: ["build", ...platform, "--config-only", "--debug"],
		command: options.command ?? "flutter",
		cwd: options.appRoot,
		env: process.env,
		killGraceMs: STOP_GRACE_MS,
		onLine: () => undefined,
	}).done;
	if (exit.code !== 0) {
		options.onCleanupProblem?.(
			`${options.device}: the demo settings are still in the Xcode build files. Run "flutter build ${platform[0]} --config-only" before you build from Xcode.`
		);
	}
};

export const runFlutterDevice = async (options: FlutterDeviceOptions): Promise<FlutterDeviceResult> => {
	try {
		return await driveFlutterDevice(options);
	} finally {
		// Gradle keeps no `--dart-define` in the project, so only Xcode's files need it.
		if (options.target.kind !== "android-emulator") {
			await resetBuildSettings(options);
		}
	}
};

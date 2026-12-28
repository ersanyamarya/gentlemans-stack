import fs from "node:fs";
import path from "node:path";
import type { CheckShot, ShotJobPlan } from "../checks.ts";
import type { CaptureConfig, DeviceConfig } from "../config/index.ts";
import { mergeEnv } from "../demo-services.ts";
import { keepInFront } from "../devices/mac-window.ts";
import type { ProgramRunner } from "../devices/program.ts";
import type { CapturePlan } from "../protocol.ts";
import { PROTOCOL_VERSION } from "../protocol.ts";
import type { Stream } from "../run-command.ts";
import { startCommand } from "../run-command.ts";
import { runOldFlutterDevice } from "./flutter-old.ts";
import type { FlutterTarget } from "./flutter-targets.ts";
import { createWindowGrabber, driveArgs, flutterDeviceId, HARNESS_TARGET, OLD_HARNESS_TARGET } from "./flutter-targets.ts";
import { buildPlanJobs, cleanPlanJobs } from "./plan-jobs.ts";
import { JOURNEY_FPS, runPlanProcess, STOP_GRACE_MS } from "./plan-process.ts";

/** SPEC 6.2: on the Mac the host grabs each shot, and the harness keeps still for this long after `shot`. */
export const HOST_HOLD_MS = 6000;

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
	jobs: readonly ShotJobPlan[];
	log?: (line: string, stream: Stream) => void;
	onCleanupProblem?: (message: string) => void;
	/** Runs osascript and screencapture for a Mac window; the default runs them. */
	programs?: ProgramRunner;
	run: string;
	signal?: AbortSignal;
	target: FlutterTarget;
};

export type FlutterDeviceResult = {
	/** 0 when the app has the old harness (screenshots only), else the protocol version. */
	protocol: 0 | typeof PROTOCOL_VERSION;
	shots: CheckShot[];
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

	const isHost = target.kind === "mac-window";
	const shotBy = isHost ? "host" : "harness";
	const outDir = path.resolve(options.capturesDir, device);
	fs.mkdirSync(outDir, { recursive: true });
	const planJobs = buildPlanJobs(jobs, config.timeouts.step);
	const plan: CapturePlan = {
		app: config.app,
		device: {
			kind: deviceConfig.kind,
			name: device,
			...(deviceConfig.scale === undefined ? {} : { scale: deviceConfig.scale }),
			...(deviceConfig.size === undefined ? {} : { size: deviceConfig.size }),
		},
		film: { by: "harness", fps: JOURNEY_FPS, leadMs: 0, tailMs: 0 },
		holdMs: isHost ? HOST_HOLD_MS : 0,
		jobs: cleanPlanJobs(planJobs),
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
	const grab =
		target.kind === "mac-window"
			? createWindowGrabber({
					holdMs: HOST_HOLD_MS,
					outDir,
					processName: target.processName,
					...(options.programs === undefined ? {} : { programs: options.programs }),
					...(deviceConfig.size === undefined ? {} : { size: deviceConfig.size }),
				})
			: undefined;

	const release = target.kind === "mac-window" ? keepInFront(target.processName, options.programs) : undefined;
	const { takenAt } = await runPlanProcess({
		config,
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
	}).finally(release);

	return {
		protocol: PROTOCOL_VERSION,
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
		await resetBuildSettings(options);
	}
};

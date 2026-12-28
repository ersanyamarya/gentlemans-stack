import fs from "node:fs";
import path from "node:path";
import type { CheckShot, ShotJobPlan } from "../checks.ts";
import type { CaptureConfig, DeviceConfig } from "../config/index.ts";
import { mergeEnv } from "../demo-services.ts";
import type { CapturePlan } from "../protocol.ts";
import { PROTOCOL_VERSION, writePlan } from "../protocol.ts";
import type { Stream } from "../run-command.ts";
import { startCommand } from "../run-command.ts";
import { buildPlanJobs, cleanPlanJobs } from "./plan-jobs.ts";
import { HOLD_AFTER_SHOT_MS, JOURNEY_FPS, runPlanProcess, STOP_GRACE_MS } from "./plan-process.ts";

export type HarnessRunOptions = {
	app: string;
	config: CaptureConfig;
	/** Folder where per-device output folders are written (the run's temporary captures folder). */
	capturesDir: string;
	device: string;
	deviceConfig: DeviceConfig;
	jobs: readonly ShotJobPlan[];
	log?: (line: string, stream: Stream) => void;
	onCleanupProblem?: (message: string) => void;
	root: string;
	run: string;
	signal?: AbortSignal;
	/** System temporary folder for this run's plan and state folders. */
	tempDir: string;
};

export type HarnessDeviceResult = {
	protocol: typeof PROTOCOL_VERSION;
	shots: CheckShot[];
};

/** Run one harness process for one device and check that its events arrive in plan order within the time limits. */
export const runHarnessDevice = async (options: HarnessRunOptions): Promise<HarnessDeviceResult> => {
	const { app, capturesDir, config, device, deviceConfig, jobs, root, run, tempDir } = options;
	const { harness } = config;
	if (harness === undefined) {
		throw new Error('driver "harness" needs a harness block');
	}

	const planJobsWithShots = buildPlanJobs(jobs, config.timeouts.step);
	const outDir = path.resolve(capturesDir, device);
	const stateDir = path.resolve(tempDir, "state", device);
	fs.mkdirSync(stateDir, { recursive: true });
	const planFile = path.resolve(tempDir, `plan-${device}.json`);
	const plan: CapturePlan = {
		app,
		device: {
			kind: deviceConfig.kind,
			name: device,
			...(deviceConfig.scale === undefined ? {} : { scale: deviceConfig.scale }),
			...(deviceConfig.size === undefined ? {} : { size: deviceConfig.size }),
		},
		film: { by: "harness", fps: JOURNEY_FPS, leadMs: 0, tailMs: 0 },
		holdMs: HOLD_AFTER_SHOT_MS,
		jobs: cleanPlanJobs(planJobsWithShots),
		outDir,
		protocol: PROTOCOL_VERSION,
		run,
		shotBy: "harness",
		stateDir,
		timeouts: config.timeouts,
	};
	writePlan(plan, planFile);

	const env = mergeEnv(process.env, config.demo.env, {
		CAPTURE_PLAN_FILE: planFile,
		CAPTURE_STATE_DIR: stateDir,
		DEMO: "true",
	});

	const { takenAt } = await runPlanProcess({
		config,
		device,
		...(options.log === undefined ? {} : { log: options.log }),
		...(options.onCleanupProblem === undefined ? {} : { onCleanupProblem: options.onCleanupProblem }),
		plan,
		run,
		...(options.signal === undefined ? {} : { signal: options.signal }),
		start: (onLine) =>
			startCommand({
				...(harness.args === undefined ? {} : { args: harness.args }),
				command: harness.command,
				cwd: path.resolve(root, harness.cwd),
				env,
				killGraceMs: STOP_GRACE_MS,
				onLine,
			}),
	});

	return {
		protocol: PROTOCOL_VERSION,
		shots: planJobsWithShots.map((job) => ({
			device,
			deviceConfig,
			file: job.shot.file,
			name: job.name,
			sameAs: job.shot.screen.sameAs,
			sameInThemes: job.shot.screen.sameInThemes,
			shotBy: "harness",
			takenAt: takenAt.get(job.id),
			theme: job.theme,
		})),
	};
};

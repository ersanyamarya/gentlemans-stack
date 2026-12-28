import fs from "node:fs";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import type { CheckShot, ShotJobPlan } from "../checks.ts";
import type { CaptureConfig, DeviceConfig } from "../config/index.ts";
import { abortError, mergeEnv } from "../demo-services.ts";
import type { ProgramRunner } from "../devices/program.ts";
import { runProgram } from "../devices/program.ts";
import type { JourneyJob, ShotJob } from "../protocol.ts";
import { PROTOCOL_VERSION } from "../protocol.ts";
import { startCommand } from "../run-command.ts";
import type { JourneyJobPlan, JourneyRecording } from "../video/journeys.ts";
import { buildJourneyJobs, buildPlanJobs, cleanPlanJobs, failure, jobFailure } from "./plan-jobs.ts";
import { buildTape, openScript, PICTURE_FILE, SCRIPT_FILE, VIDEO_FILE } from "./vhs-tape.ts";

const INSTALL = "VHS 2 or newer is needed. Run: brew install vhs";
const VERSION = /version v?(?<major>\d+)\./u;
const DEFAULT_FONT_SIZE = 16;
/** How much of VHS's output is kept to explain a failure. */
const KEPT_LINES = 40;
const SHOWN_LINES = 8;
/** 129 SIGHUP, 130 SIGINT, 143 SIGTERM: how a program ends when the terminal closes or the journey stops it. */
const STOPPED_STATUSES = new Set([129, 130, 143]);

/** Checked before anything starts. */
export const preflightVhs = (programs: ProgramRunner = runProgram): void => {
	const result = programs("vhs", ["--version"]);
	const major = Number(VERSION.exec(result.stdout)?.groups?.major ?? 0);
	if (result.error !== undefined || result.status !== 0 || major < 2) {
		throw failure(INSTALL);
	}
};

export type VhsRunOptions = {
	/** Folder where per-device output folders are written (the run's temporary captures folder). */
	capturesDir: string;
	config: CaptureConfig;
	device: string;
	deviceConfig: DeviceConfig;
	jobs: readonly ShotJobPlan[];
	journeys?: readonly JourneyJobPlan[];
	log?: (line: string) => void;
	programs?: ProgramRunner;
	/** Where the recordings go. */
	rawDir: string;
	root: string;
	signal?: AbortSignal;
	start?: typeof startCommand;
	/** System temporary folder for the jobs' folders and their `HOME`s. */
	tempDir: string;
};

export type VhsDeviceResult = {
	protocol: typeof PROTOCOL_VERSION;
	recordings: JourneyRecording[];
	shots: CheckShot[];
};

type JobRun = { folder: string; output: string };

/** The status `open` left, when it is a failure of its own. */
const failedStatus = (file: string): number | undefined => {
	if (!fs.existsSync(file)) {
		return undefined;
	}
	const status = Number(fs.readFileSync(file, "utf8").trim());
	return STOPPED_STATUSES.has(status) ? undefined : status;
};

/** Writes the job's script and tape into a folder of its own, and runs VHS there. */
const runTape = async (options: VhsRunOptions, job: JourneyJob | ShotJob, timeoutMs: number): Promise<JobRun> => {
	const { config, deviceConfig, root } = options;
	const folder = path.join(options.tempDir, "vhs", `${options.device}-${job.id}`);
	const home = path.join(folder, "home");
	fs.mkdirSync(home, { recursive: true });
	const statusFile = path.join(folder, "status");
	const tape = buildTape({
		fontSize: deviceConfig.fontSize ?? DEFAULT_FONT_SIZE,
		job,
		size: deviceConfig.size as [number, number],
	});
	fs.writeFileSync(path.join(folder, SCRIPT_FILE), openScript(root, job.open, statusFile));
	fs.writeFileSync(path.join(folder, "job.tape"), tape.text);

	const env = mergeEnv(
		process.env,
		// A terminal with all colours, whatever the one that runs the capture says.
		{ CI: null, COLORTERM: "truecolor", FORCE_COLOR: null, HOME: home, LANG: "en_US.UTF-8", NO_COLOR: null },
		config.demo.env,
		{ CAPTURE_STATE_DIR: config.demo.env.HOME ?? home, DEMO: "true" }
	);
	const lines: string[] = [];
	let waited = 0;
	const command = (options.start ?? startCommand)({
		args: ["job.tape"],
		command: "vhs",
		cwd: folder,
		env,
		onLine: (line) => {
			const clean = stripVTControlCharacters(line).trimEnd();
			if (clean.startsWith("Wait ")) {
				waited += 1;
			}
			if (clean !== "") {
				lines.push(clean);
				lines.splice(0, lines.length - KEPT_LINES);
			}
		},
		timeoutMs,
	});
	const stop = (): void => command.stop();
	options.signal?.addEventListener("abort", stop, { once: true });
	const exit = await command.done.finally(() => options.signal?.removeEventListener("abort", stop));

	const label = `${options.device}/${job.theme}/${job.name}`;
	if (options.signal?.aborted === true) {
		throw abortError();
	}
	if (exit.spawnError !== undefined) {
		throw failure(`${label}: ${exit.spawnError.message}`);
	}
	if (exit.timedOut) {
		throw failure(`${options.device}: not finished within ${config.timeouts.overall} ms (timeouts.overall)`);
	}
	const status = failedStatus(statusFile);
	if (status !== undefined) {
		throw jobFailure(options.device, job, -1, `the command exited with status ${status}`);
	}
	if (exit.code !== 0) {
		for (const line of lines.slice(-SHOWN_LINES)) {
			options.log?.(line);
		}
		const timedOut = lines.find((line) => line.includes("timeout waiting for"));
		const step = tape.waits[waited - 1];
		if (timedOut !== undefined && step !== undefined) {
			const waitFor = job.steps[step] as { waitFor: { text: string; timeoutMs: number } };
			const { text, timeoutMs: waitMs } = waitFor.waitFor;
			throw jobFailure(options.device, job, step, `"${text}" did not appear within ${waitMs} ms`);
		}
		throw failure(`${label}: vhs failed: ${lines.at(-1) ?? `status ${exit.code}`}`);
	}
	return { folder, output: path.join(folder, job.type === "shot" ? PICTURE_FILE : VIDEO_FILE) };
};

const secondsOf = (programs: ProgramRunner, file: string): number => {
	const result = programs("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
	const seconds = Number(result.stdout.trim());
	if (result.status !== 0 || !(seconds > 0)) {
		throw failure(`ffprobe cannot read ${file}: ${(result.error ?? result.stderr).slice(-400)}`);
	}
	return seconds;
};

/** Run every job of one terminal device, light first, each with a new terminal and an empty `HOME`. */
export const runVhsDevice = async (options: VhsRunOptions): Promise<VhsDeviceResult> => {
	const { capturesDir, config, device, deviceConfig, jobs } = options;
	if (deviceConfig.size === undefined) {
		throw new Error(`${device}: a terminal device needs a size`);
	}
	const shotJobs = buildPlanJobs(jobs, config.timeouts.step);
	const journeyJobs = buildJourneyJobs(options.journeys ?? [], config.timeouts.step);
	const outDir = path.resolve(capturesDir, device);
	const takenAt = new Map<string, string>();
	const recordings: JourneyRecording[] = [];
	const deadline = Date.now() + config.timeouts.overall;

	for (const job of cleanPlanJobs(shotJobs, journeyJobs)) {
		if (options.signal?.aborted === true) {
			throw abortError();
		}
		// biome-ignore lint/performance/noAwaitInLoops: one terminal at a time, so a recording is not starved
		const { output } = await runTape(options, job, Math.max(1, deadline - Date.now()));
		if (!fs.existsSync(output)) {
			throw failure(`${device}/${job.theme}/${job.name}: vhs made no ${job.type === "shot" ? "picture" : "video"}`);
		}
		if (job.type === "shot") {
			const target = path.join(outDir, job.file);
			fs.mkdirSync(path.dirname(target), { recursive: true });
			fs.copyFileSync(output, target);
			takenAt.set(job.id, new Date().toISOString());
			continue;
		}
		const recorded = journeyJobs.find((candidate) => candidate.id === job.id);
		if (recorded !== undefined) {
			fs.mkdirSync(options.rawDir, { recursive: true });
			const file = path.join(options.rawDir, `${device}-${job.id}.mp4`);
			fs.copyFileSync(output, file);
			const seconds = secondsOf(options.programs ?? runProgram, file);
			recordings.push({ job: recorded.recorded, recording: { file, seconds, startSeconds: 0 } });
		}
	}

	return {
		protocol: PROTOCOL_VERSION,
		recordings,
		shots: shotJobs.map((job) => ({
			device,
			deviceConfig,
			file: job.shot.file,
			name: job.name,
			sameAs: job.shot.screen.sameAs,
			sameInThemes: job.shot.screen.sameInThemes,
			takenAt: takenAt.get(job.id),
			theme: job.theme,
		})),
	};
};

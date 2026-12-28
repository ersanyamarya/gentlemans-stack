import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import type { CheckShot, ShotJobPlan } from "../checks.ts";
import type { CaptureConfig, DeviceConfig, Target } from "../config/index.ts";
import { abortError, mergeEnv } from "../demo-services.ts";
import { apkId, findEmulator } from "../devices/android.ts";
import type { ProgramRunner } from "../devices/program.ts";
import { runProgram } from "../devices/program.ts";
import { findBootedSimulator } from "../devices/simulator.ts";
import type { JourneyJob, ShotJob } from "../protocol.ts";
import { PROTOCOL_VERSION } from "../protocol.ts";
import { startCommand } from "../run-command.ts";
import type { JourneyJobPlan, JourneyRecording } from "../video/journeys.ts";
import { FILM_LEAD_MS, FILM_TAIL_MS } from "./flutter.ts";
import { simulatorWanted } from "./flutter-targets.ts";
import { buildFlow, CALL_SCRIPT, canOpen, FLOW_NAME, SHOT_NAME, targetKind } from "./maestro-flow.ts";
import type { MaestroPlatform, MaestroTarget, Screen } from "./maestro-platforms.ts";
import { maestroPlatform } from "./maestro-platforms.ts";
import { buildJourneyJobs, buildPlanJobs, cleanPlanJobs, failure, jobFailure } from "./plan-jobs.ts";

const INSTALL = "maestro is not installed. Run: brew tap mobile-dev-inc/tap && brew install mobile-dev-inc/tap/maestro";
/** No usage reporting and no AI advice in the output. */
const MAESTRO_ENV = { MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: "true", MAESTRO_CLI_NO_ANALYTICS: "1" };
const KEPT_LINES = 40;
const SHOWN_LINES = 8;

export type { MaestroTarget } from "./maestro-platforms.ts";

/** An `.apk` goes on an emulator, anything else (a `.app`) on a simulator. */
const isApk = (appFile: string): boolean => appFile.endsWith(".apk");

/** SPEC 5.3: `maestro` is installed, every device is running and can take the app, and every `open` can be opened. */
export const preflightMaestro = (
	config: CaptureConfig,
	devices: ReadonlyArray<{ device: string; deviceConfig: DeviceConfig }>,
	programs: ProgramRunner = runProgram
): Map<string, MaestroTarget> => {
	const opens = [
		...config.screens.flatMap((screen) => [screen.open, ...screen.steps.flatMap((step) => ("open" in step ? [step.open] : []))]),
		...config.journeys.flatMap((journey) => journey.steps.flatMap((step) => ("open" in step ? [step.open] : []))),
	];
	const wrong = opens.find((open) => !canOpen(open));
	if (wrong !== undefined) {
		throw failure(`cannot open "${wrong}": use "/" or a link with a scheme`);
	}
	const appFile = (config.maestro as { appFile: string } | undefined)?.appFile ?? "";
	for (const { device, deviceConfig } of devices) {
		if (isApk(appFile) !== (deviceConfig.kind === "android-emulator")) {
			throw failure(`${device}: maestro.appFile "${appFile}" cannot be installed on an ${deviceConfig.kind}`);
		}
	}
	const version = programs("maestro", ["--version"]);
	if (version.error !== undefined) {
		throw failure(INSTALL);
	}
	return new Map(
		devices.map(({ device, deviceConfig }): [string, MaestroTarget] => [
			device,
			deviceConfig.kind === "android-emulator"
				? { kind: "android-emulator", ...findEmulator(device, deviceConfig.emulator, programs) }
				: {
						kind: "ios-simulator",
						...findBootedSimulator(device, simulatorWanted(deviceConfig.simulator ?? "iphone"), programs),
					},
		])
	);
};

/** The app ID inside a built `.app` or `.apk`; empty when it cannot be read. */
const appIdOf = (file: string, programs: ProgramRunner): string => {
	if (isApk(file)) {
		return apkId(file, programs);
	}
	const read = programs("plutil", ["-extract", "CFBundleIdentifier", "raw", path.join(file, "Info.plist")]);
	return read.status === 0 ? read.stdout.trim() : "";
};

/**
 * Builds the app once (`maestro.build`), then makes sure `maestro.appFile` is there and is the app `demo.appId` names:
 * flows clear and drive that ID, so a wrong file would leave them on whatever app has it.
 */
export const buildMaestroApp = async (options: {
	config: CaptureConfig;
	log?: (line: string) => void;
	programs?: ProgramRunner;
	root: string;
	signal?: AbortSignal;
}): Promise<string> => {
	const { config, root, signal } = options;
	const { appFile, build } = config.maestro as { appFile: string; build?: string };
	if (build !== undefined) {
		const lines: string[] = [];
		const command = startCommand({
			args: ["-c", build],
			command: "/bin/sh",
			cwd: root,
			env: mergeEnv(process.env, config.demo.env),
			onLine: (line) => {
				lines.push(line);
				lines.splice(0, lines.length - KEPT_LINES);
			},
			timeoutMs: config.timeouts.startup,
		});
		const stop = (): void => command.stop();
		signal?.addEventListener("abort", stop, { once: true });
		const exit = await command.done.finally(() => signal?.removeEventListener("abort", stop));
		if (signal?.aborted === true) {
			throw abortError();
		}
		if (exit.code !== 0) {
			for (const line of lines.slice(-SHOWN_LINES)) {
				options.log?.(line);
			}
			const why = exit.timedOut ? `did not finish within ${config.timeouts.startup} ms` : `exited with status ${exit.code}`;
			throw failure(`maestro.build ${why}`);
		}
	}
	const file = path.resolve(root, appFile);
	if (!fs.existsSync(file)) {
		throw failure(`maestro.appFile not found: ${appFile}`);
	}
	const id = appIdOf(file, options.programs ?? runProgram);
	if (id !== config.demo.appId) {
		throw failure(`maestro.appFile has the app ID "${id}", not demo.appId "${config.demo.appId}"`);
	}
	return file;
};

type Node = { attributes?: Record<string, string>; children?: Node[] };

/**
 * How many elements in Maestro's screen dump match the target. One element often appears as a few nested nodes, so only
 * the innermost ones count, and nodes on the same spot count once.
 */
export const countMatches = (tree: Node, target: Target): number => {
	const { kind, value } = targetKind(target);
	const keys = kind === "id" ? ["resource-id"] : ["accessibilityText", "text", "hintText", "title", "value"];
	// Android writes a view's ID with its package: "com.example:id/save".
	const same = (found: string | undefined): boolean =>
		found !== undefined && (found === value.trim() || (kind === "id" && found.endsWith(`:id/${value.trim()}`)));
	const spots = new Set<string>();
	const walk = (node: Node): boolean => {
		const inside = (node.children ?? []).map(walk).includes(true);
		const own = keys.some((key) => same(node.attributes?.[key]?.trim()));
		if (own && !inside) {
			spots.add(node.attributes?.bounds ?? String(spots.size));
		}
		return own || inside;
	};
	walk(tree);
	return spots.size;
};

type ReportEntry = {
	command: Record<string, { label?: string }>;
	metadata: { error?: { message?: string }; status: string };
};

const screenDump = (folder: string): Node => {
	const dumps = path.join(folder, "screen-hierarchy");
	const last = fs.existsSync(dumps) ? fs.readdirSync(dumps).sort().at(-1) : undefined;
	return last === undefined ? {} : (JSON.parse(fs.readFileSync(path.join(dumps, last), "utf8")) as Node);
};

/** The target a step looks for. */
const targetOf = (step: JourneyJob["steps"][number]): Target | undefined => {
	if ("tap" in step) {
		return step.tap;
	}
	if ("waitFor" in step) {
		return step.waitFor;
	}
	if ("type" in step) {
		return step.type.into;
	}
	if ("scroll" in step && "to" in step.scroll) {
		return step.scroll.to;
	}
	return undefined;
};

/** The first failed command of Maestro's report, in the words of SPEC 4. */
export const flowFailure = (
	device: string,
	job: JourneyJob | ShotJob,
	folder: string,
	stepTimeoutMs: number
): Error | undefined => {
	const report = path.join(folder, "commands.json");
	if (!fs.existsSync(report)) {
		return undefined;
	}
	const failed = (JSON.parse(fs.readFileSync(report, "utf8")) as ReportEntry[]).find((entry) => entry.metadata.status === "FAILED");
	if (failed === undefined) {
		return undefined;
	}
	const label = Object.values(failed.command)[0]?.label ?? "";
	const [at, phase] = label.split(":");
	const index = Number(at);
	const said = failed.metadata.error?.message ?? "Maestro could not run a command";
	if (phase === "open") {
		const open = index === -1 ? job.open : (job.steps[index] as { open: string }).open;
		return jobFailure(device, job, index, `cannot open "${open}"`);
	}
	const step = job.steps[index];
	if (step === undefined) {
		return jobFailure(device, job, undefined, said);
	}
	if (phase === "typed") {
		return jobFailure(device, job, index, "nothing is focused to type into");
	}
	const target = targetOf(step);
	if (target === undefined || (phase !== "find" && phase !== "unique")) {
		return jobFailure(device, job, index, said);
	}
	const { kind, value } = targetKind(target);
	const count = countMatches(screenDump(folder), target);
	if (phase === "unique") {
		return jobFailure(device, job, index, `${Math.max(count, 2)} elements have ${kind} "${value}"; add nth`);
	}
	if (target.nth !== undefined && count > 0 && count <= target.nth) {
		const many = `only ${count} elements have ${kind} "${value}", so nth ${target.nth} does not exist`;
		return jobFailure(device, job, index, many);
	}
	const waited = "waitFor" in step ? step.waitFor.timeoutMs : stepTimeoutMs;
	return jobFailure(device, job, index, `no element with ${kind} "${value}" within ${waited} ms`);
};

export type MaestroRunOptions = {
	/** The built `.app` or `.apk`. */
	appPath: string;
	capturesDir: string;
	config: CaptureConfig;
	device: string;
	deviceConfig: DeviceConfig;
	jobs: readonly ShotJobPlan[];
	journeys?: readonly JourneyJobPlan[];
	log?: (line: string) => void;
	onCleanupProblem: (message: string) => void;
	programs?: ProgramRunner;
	rawDir: string;
	signal?: AbortSignal;
	start?: typeof startCommand;
	target: MaestroTarget;
	tempDir: string;
};

export type MaestroDeviceResult = {
	protocol: typeof PROTOCOL_VERSION;
	recordings: JourneyRecording[];
	shots: CheckShot[];
};

type Film = { end: () => Promise<void>; start: () => void };

/** The server a flow calls to wait, and to start and end filming. */
const startServer = async (film: () => Film | undefined): Promise<{ close: () => void; origin: string }> => {
	const server = http.createServer((request, response) => {
		const url = new URL(request.url ?? "/", "http://127.0.0.1");
		if (url.pathname === "/wait") {
			setTimeout(() => response.end("ok"), Number(url.searchParams.get("ms")));
			return;
		}
		if (url.pathname === "/film/start") {
			film()?.start();
		} else if (url.pathname === "/film/end") {
			// The answer does not wait for the recorder to finish its file; the run does.
			film()?.end();
		}
		response.end("ok");
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const { port } = server.address() as { port: number };
	return {
		close: () => {
			server.closeAllConnections();
			server.close();
		},
		origin: `http://127.0.0.1:${port}`,
	};
};

/** Run one flow in a folder of its own and give back where Maestro put its report. */
const runFlow = async (
	options: MaestroRunOptions,
	job: JourneyJob | ShotJob,
	flow: string,
	extra: { first: boolean; id: string; timeoutMs: number }
): Promise<{ exitCode: number | null; lines: string[]; report: string }> => {
	const folder = path.join(options.tempDir, "maestro", `${options.device}-${job.id}`);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(path.join(folder, "call.js"), CALL_SCRIPT);
	fs.writeFileSync(path.join(folder, `${FLOW_NAME}.yaml`), flow);
	const lines: string[] = [];
	const command = (options.start ?? startCommand)({
		args: [
			"--device",
			extra.id,
			"test",
			"--no-ansi",
			// The first flow installs Maestro's driver on the simulator; the rest use it.
			...(extra.first ? [] : ["--no-reinstall-driver"]),
			"--debug-output",
			path.join(folder, "out"),
			"--flatten-debug-output",
			`${FLOW_NAME}.yaml`,
		],
		command: "maestro",
		cwd: folder,
		env: mergeEnv(process.env, options.config.demo.env, MAESTRO_ENV),
		onLine: (line) => {
			const clean = stripVTControlCharacters(line).trimEnd();
			if (clean !== "") {
				lines.push(clean);
				lines.splice(0, lines.length - KEPT_LINES);
			}
		},
		timeoutMs: extra.timeoutMs,
	});
	const stop = (): void => command.stop();
	options.signal?.addEventListener("abort", stop, { once: true });
	const exit = await command.done.finally(() => options.signal?.removeEventListener("abort", stop));
	if (options.signal?.aborted === true) {
		throw abortError();
	}
	if (exit.spawnError !== undefined) {
		throw failure(`${options.device}: ${exit.spawnError.message}`);
	}
	if (exit.timedOut) {
		throw failure(`${options.device}: not finished within ${options.config.timeouts.overall} ms (timeouts.overall)`);
	}
	return { exitCode: exit.code, lines, report: path.join(folder, "out", FLOW_NAME) };
};

type Device = {
	first: boolean;
	options: MaestroRunOptions;
	platform: MaestroPlatform;
	recorder: ReturnType<MaestroPlatform["recorder"]>;
	/** What the running flow's film calls go to. */
	film?: Film;
	origin: string;
	screen: Screen;
};

type Filming = { done: () => Promise<JourneyRecording | undefined>; film: Film };

/** Records one journey; `done` waits for the recorder and fails when the recording did. */
const filmJourney = (device: Device, job: JourneyJobPlan, id: string, label: string): Filming => {
	const { options, recorder } = device;
	fs.mkdirSync(options.rawDir, { recursive: true });
	const file = path.join(options.rawDir, `${options.device}-${id}.mp4`);
	let ended: Promise<JourneyRecording | Error> | undefined;
	return {
		done: async () => {
			const result = await ended;
			if (result instanceof Error) {
				throw failure(result.message);
			}
			return result;
		},
		film: {
			end: async () => {
				ended = recorder.end(label).then(
					(recording) => ({ job, recording }),
					(error: Error) => error
				);
				await ended;
			},
			start: () => recorder.start(file),
		},
	};
};

type JobResult = { picture?: string; recording?: JourneyRecording };

const runJob = async (
	device: Device,
	job: JourneyJob | ShotJob,
	journey: JourneyJobPlan | undefined,
	timeoutMs: number
): Promise<JobResult> => {
	const { options } = device;
	const { config } = options;
	const label = `${options.device}/${job.theme}/${job.name}`;
	const filming = journey === undefined ? undefined : filmJourney(device, journey, job.id, label);
	device.film = filming?.film;
	const flow = buildFlow({
		appId: config.demo.appId as string,
		...(filming === undefined ? {} : { film: { leadMs: FILM_LEAD_MS, tailMs: FILM_TAIL_MS } }),
		job,
		origin: device.origin,
		screen: device.screen,
		stepTimeoutMs: config.timeouts.step,
		wipe: config.demo.wipesAppData,
	});
	const { exitCode, lines, report } = await runFlow(options, job, flow, { first: device.first, id: device.platform.id, timeoutMs });
	device.first = false;
	device.film = undefined;
	if (exitCode !== 0) {
		const problem = flowFailure(options.device, job, report, config.timeouts.step);
		if (problem !== undefined) {
			throw problem;
		}
		for (const line of lines.slice(-SHOWN_LINES)) {
			options.log?.(line);
		}
		throw failure(`${label}: maestro failed: ${lines.at(-1) ?? `status ${exitCode}`}`);
	}
	if (filming !== undefined) {
		const recording = await filming.done();
		if (recording === undefined) {
			throw failure(`${label}: maestro made no video`);
		}
		return { recording };
	}
	const picture = path.join(report, "takeScreenshot", `${SHOT_NAME}.png`);
	if (!fs.existsSync(picture)) {
		throw failure(`${label}: maestro made no picture`);
	}
	return { picture };
};

/** Run every job of one device, light first, each as a flow of its own. The system theme is put back afterwards. */
export const runMaestroDevice = async (options: MaestroRunOptions): Promise<MaestroDeviceResult> => {
	const { capturesDir, config, deviceConfig, jobs, target } = options;
	const programs = options.programs ?? runProgram;
	const shotJobs = buildPlanJobs(jobs, config.timeouts.step);
	const journeyJobs = buildJourneyJobs(options.journeys ?? [], config.timeouts.step);
	const outDir = path.resolve(capturesDir, options.device);
	const takenAt = new Map<string, string>();
	const recordings: JourneyRecording[] = [];
	const deadline = Date.now() + config.timeouts.overall;

	const platform = maestroPlatform(target, programs);
	const device: Device = {
		first: true,
		options,
		origin: "",
		platform,
		recorder: platform.recorder(FILM_LEAD_MS),
		screen: { height: 0, unit: 1, width: 0 },
	};
	// Read before the server starts: a failure here then leaves nothing to close.
	const theme = platform.readTheme();
	const server = await startServer(() => device.film);
	device.origin = server.origin;
	try {
		platform.install(options.appPath);
		platform.fixStatusBar();
		fs.mkdirSync(options.tempDir, { recursive: true });
		device.screen = platform.screen(path.join(options.tempDir, `${options.device}-screen.png`));

		for (const job of cleanPlanJobs(shotJobs, journeyJobs)) {
			if (options.signal?.aborted === true) {
				throw abortError();
			}
			platform.setTheme(job.theme);
			const journey = journeyJobs.find((candidate) => candidate.id === job.id)?.recorded;
			// biome-ignore lint/performance/noAwaitInLoops: one simulator runs one flow at a time
			const made = await runJob(device, job, journey, Math.max(1, deadline - Date.now()));
			if (made.recording !== undefined) {
				recordings.push(made.recording);
			}
			if (made.picture !== undefined && job.type === "shot") {
				const file = path.join(outDir, job.file);
				fs.mkdirSync(path.dirname(file), { recursive: true });
				fs.copyFileSync(made.picture, file);
				takenAt.set(job.id, new Date().toISOString());
			}
		}
	} finally {
		server.close();
		await device.recorder.stop();
		platform.restore(config.demo.appId as string, theme, options.onCleanupProblem);
	}

	return {
		protocol: PROTOCOL_VERSION,
		recordings,
		shots: shotJobs.map((job) => ({
			device: options.device,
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

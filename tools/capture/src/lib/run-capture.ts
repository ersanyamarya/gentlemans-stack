import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkAvailable } from "./availability.ts";
import type { CaptureIndex, CheckShot, ScreenRule, ShotJobPlan } from "./checks.ts";
import { checkCaptures, planShotJobs, readIndex } from "./checks.ts";
import type { CaptureConfig, Theme } from "./config/index.ts";
import { formatProblems, loadConfig } from "./config/index.ts";
import type { RunningServices } from "./demo-services.ts";
import { abortError, mergeEnv, startDemoServices } from "./demo-services.ts";
import { guardMacData } from "./devices/mac-app-data.ts";
import { runProgram } from "./devices/program.ts";
import { runFlutterDevice } from "./drivers/flutter.ts";
import type { FlutterTarget } from "./drivers/flutter-targets.ts";
import { preflightFlutter } from "./drivers/flutter-targets.ts";
import { runHarnessDevice } from "./drivers/harness.ts";
import type { MaestroTarget } from "./drivers/maestro.ts";
import { buildMaestroApp, preflightMaestro, runMaestroDevice } from "./drivers/maestro.ts";
import { preflightPlaywright, runPlaywrightDevice } from "./drivers/playwright.ts";
import { preflightVhs, runVhsDevice } from "./drivers/vhs.ts";
import { preflightVscode, runVscodeDevice } from "./drivers/vscode.ts";
import { findProjectRoot, resolveCaptureFile } from "./project.ts";
import { PROTOCOL_VERSION } from "./protocol.ts";
import { TOOL_VERSION } from "./version.ts";
import type { JourneyJobPlan, JourneyRecording } from "./video/journeys.ts";
import { makeVideos, planJourneyJobs } from "./video/journeys.ts";

export type RunCaptureOptions = {
	app?: string;
	cwd?: string;
	/** Capture only these device names (repeatable on the command line). */
	devices?: readonly string[];
	log?: (line: string) => void;
	/** Capture only these screen or journey names. */
	only?: readonly string[];
	root?: string;
	signal?: AbortSignal;
	/** Capture only these themes. */
	themes?: readonly string[];
};

export type CaptureResult = {
	app?: string;
	appFile?: string;
	config?: CaptureConfig;
	/** One message per run error, cleanup problems last; empty when exitCode is 0. */
	errors: string[];
	exitCode: number;
	finishedAt?: string;
	index?: CaptureIndex;
	root: string;
	startedAt?: string;
};

/** What a run knows once the yaml and the filters are valid. Nothing has been started yet. */
type PreparedRun = {
	appFile: string;
	base: { app: string; appFile: string; config: CaptureConfig; root: string };
	config: CaptureConfig;
	devicesFilter?: string[];
	filtered: boolean;
	options: RunCaptureOptions;
	outputDir: string;
	plannedJourneys: JourneyJobPlan[];
	plannedShots: ShotJobPlan[];
	root: string;
	startedAt: string;
	themesFilter?: Theme[];
	onlyFilter?: string[];
};

/** The temporary and held resources of one run, so the cleanup in `finally` knows what to remove. */
type RunResources = {
	lockFile?: string;
	services?: RunningServices;
	systemTemp?: string;
	tempRoot?: string;
};

const RUN_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const PID_PATTERN = /^\d+$/u;
const RUN_ID_ATTEMPTS = 20;

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const exitCodeOf = (error: unknown, fallback: number): number => {
	if (typeof error === "object" && error !== null && "exitCode" in error) {
		const code = (error as { exitCode?: unknown }).exitCode;
		if (typeof code === "number") {
			return code;
		}
	}
	return fallback;
};

const isAbortError = (error: unknown): boolean =>
	typeof error === "object" && error !== null && "name" in error && (error as { name?: unknown }).name === "AbortError";

const isAborted = (signal: AbortSignal | undefined): boolean => signal?.aborted === true;

const throwIfAborted = (signal: AbortSignal | undefined): void => {
	if (isAborted(signal)) {
		throw abortError();
	}
};

/** SPEC 2 and 6.6: a stop by Ctrl-C is 130, by SIGTERM is 143. */
const abortExitCode = (signal: AbortSignal | undefined): number => {
	const reason = signal?.reason;
	const name = typeof reason === "object" && reason !== null && "name" in reason ? (reason as { name?: unknown }).name : reason;
	return name === "SIGTERM" ? 143 : 130;
};

const isProcessAlive = (pid: number): boolean => {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === "EPERM";
	}
};

/** SPEC 7.1: one capture per app output folder, recorded as the owning process ID in `.capture.lock`. */
const acquireLock = (outputDir: string, app: string): string => {
	fs.mkdirSync(outputDir, { recursive: true });
	const file = path.join(outputDir, ".capture.lock");
	if (fs.existsSync(file)) {
		const raw = fs.readFileSync(file, "utf8").trim();
		const pid = PID_PATTERN.test(raw) ? Number(raw) : 0;
		if (pid > 0 && isProcessAlive(pid)) {
			throw Object.assign(new Error(`Another capture is running for ${app} (process ${pid}).`), { exitCode: 1 });
		}
	}
	fs.writeFileSync(file, `${process.pid}\n`, { encoding: "utf8" });
	return file;
};

const randomRunId = (): string => {
	let id = "";
	for (const byte of crypto.randomBytes(8)) {
		id += RUN_ALPHABET[byte % RUN_ALPHABET.length];
	}
	return id;
};

/** The run's temporary folders: one in the output folder for the files, one in the system temp for the states. */
const createRun = (outputDir: string): { run: string; systemTemp: string; tempRoot: string } => {
	for (let attempt = 0; attempt < RUN_ID_ATTEMPTS; attempt += 1) {
		const run = randomRunId();
		const tempRoot = path.join(outputDir, `.capture-tmp-${run}`);
		const systemTemp = path.join(os.tmpdir(), `stack-capture-${run}`);
		if (!(fs.existsSync(tempRoot) || fs.existsSync(systemTemp))) {
			fs.mkdirSync(tempRoot, { recursive: true });
			fs.mkdirSync(systemTemp, { recursive: true });
			return { run, systemTemp, tempRoot };
		}
	}
	throw Object.assign(new Error("Could not make a new temporary folder for this capture."), { exitCode: 1 });
};

/** SPEC 2: unknown device, theme or screen or journey names, each with the names that exist. */
const validateFilters = (config: CaptureConfig, options: RunCaptureOptions): string[] => {
	const errors: string[] = [];
	const deviceNames = Object.keys(config.devices);
	for (const device of options.devices ?? []) {
		if (!Object.hasOwn(config.devices, device)) {
			errors.push(`Unknown device "${device}". Use ${deviceNames.join(", ")}.`);
		}
	}
	for (const theme of options.themes ?? []) {
		if (!config.themes.includes(theme as Theme)) {
			errors.push(`Unknown theme "${theme}". Use ${config.themes.join(", ")}.`);
		}
	}
	const names = [...new Set([...config.screens.map((screen) => screen.name), ...config.journeys.map((journey) => journey.name)])];
	for (const name of options.only ?? []) {
		if (!names.includes(name)) {
			errors.push(`Unknown screen or journey "${name}". Use ${names.join(", ")}.`);
		}
	}
	return errors;
};

const groupByDevice = (shots: readonly ShotJobPlan[]): Array<{ device: string; jobs: ShotJobPlan[] }> => {
	const order: string[] = [];
	const map = new Map<string, ShotJobPlan[]>();
	for (const shot of shots) {
		const list = map.get(shot.device);
		if (list === undefined) {
			order.push(shot.device);
			map.set(shot.device, [shot]);
		} else {
			list.push(shot);
		}
	}
	return order.map((device) => ({ device, jobs: map.get(device) ?? [] }));
};

const walkRelativeFiles = (rootDir: string, prefix = ""): string[] => {
	if (!fs.existsSync(rootDir)) {
		return [];
	}
	const files: string[] = [];
	for (const entry of fs.readdirSync(rootDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
		const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
		if (entry.isDirectory()) {
			files.push(...walkRelativeFiles(path.join(rootDir, entry.name), relative));
		} else if (entry.isFile()) {
			files.push(relative);
		}
	}
	return files;
};

const copyRelativeFile = (sourceRoot: string, targetRoot: string, relative: string): void => {
	const target = path.join(targetRoot, relative);
	fs.mkdirSync(path.dirname(target), { recursive: true });
	fs.cpSync(path.join(sourceRoot, relative), target, { force: true });
};

/**
 * SPEC 7.1: a full run removes files the old index listed (a failed check keeps the old output, and files the tool
 * never listed are kept); a filtered run keeps every old file whose job was not part of this run.
 */
const preserveCaptures = (
	oldDir: string,
	tempDir: string,
	filtered: boolean,
	oldIndex: CaptureIndex | null,
	newFiles: ReadonlySet<string>
): string[] => {
	const listed = new Set((oldIndex?.screenshots ?? []).map((record) => record.file));
	const preserved: string[] = [];
	for (const relative of walkRelativeFiles(oldDir)) {
		if (relative === "index.json" || newFiles.has(relative) || (!filtered && listed.has(relative))) {
			continue;
		}
		copyRelativeFile(oldDir, tempDir, relative);
		preserved.push(relative);
	}
	return preserved;
};

const videoRelative = (file: string): string | null => {
	const normalized = path.posix.normalize(file);
	const prefix = "../videos/";
	return normalized.startsWith(prefix) ? normalized.slice(prefix.length) : null;
};

/**
 * Keeps the old videos that this run does not replace. A video the run wrote is never overwritten by an old one.
 */
const preserveVideos = (oldDir: string, tempDir: string, filtered: boolean, oldIndex: CaptureIndex | null): void => {
	const listed = new Set<string>();
	for (const video of oldIndex?.videos ?? []) {
		for (const file of [video.file, video.poster]) {
			const relative = file === null ? null : videoRelative(file);
			if (relative !== null) {
				listed.add(relative);
			}
		}
	}
	for (const relative of walkRelativeFiles(oldDir)) {
		const written = fs.existsSync(path.join(tempDir, relative));
		if (written || (!filtered && listed.has(relative))) {
			continue;
		}
		copyRelativeFile(oldDir, tempDir, relative);
	}
};

/** Rename `from` into `to`, keeping what was in `to` in `backup` so it can be restored. Returns whether `to` existed. */
const swapFolder = (from: string, to: string, backup: string): boolean => {
	const existed = fs.existsSync(to);
	if (existed) {
		fs.renameSync(to, backup);
	}
	try {
		fs.renameSync(from, to);
	} catch (error) {
		if (existed) {
			try {
				fs.renameSync(backup, to);
			} catch {
				// Keep the original rename failure.
			}
		}
		throw error;
	}
	return existed;
};

const unswapFolder = (from: string, to: string, backup: string, existed: boolean): void => {
	if (fs.existsSync(to)) {
		fs.renameSync(to, from);
	}
	if (existed) {
		fs.renameSync(backup, to);
	}
};

/** The yaml, the filters and the job plan. Nothing is started; a problem comes back as the result to report. */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: the run is validated step by step (yaml, availability, filters, plan); each step returns its own failure
const prepareRun = (options: RunCaptureOptions): { failure: CaptureResult } | { run: PreparedRun } => {
	const cwd = path.resolve(options.cwd ?? process.cwd());
	const root = findProjectRoot(cwd, options.root);
	let resolved: ReturnType<typeof resolveCaptureFile>;
	try {
		if (!(fs.existsSync(root) && fs.statSync(root).isDirectory())) {
			throw Object.assign(new Error(`Project root ${root} is not a folder.`), { exitCode: 2 });
		}
		resolved = resolveCaptureFile({ app: options.app, cwd, root });
	} catch (error) {
		return { failure: { errors: [messageOf(error)], exitCode: exitCodeOf(error, 2), root } };
	}
	const { appFile } = resolved;
	let config: CaptureConfig;
	try {
		config = loadConfig(appFile, root, resolved.displayFile);
	} catch (error) {
		return { failure: { appFile, errors: [messageOf(error)], exitCode: exitCodeOf(error, 2), root } };
	}
	const base = { app: config.app, appFile, config, root };
	const unavailable = checkAvailable(config);
	if (unavailable.length > 0) {
		return { failure: { ...base, errors: [formatProblems(resolved.displayFile, unavailable)], exitCode: 2 } };
	}
	const filterErrors = validateFilters(config, options);
	if (filterErrors.length > 0) {
		return { failure: { ...base, errors: filterErrors, exitCode: 2 } };
	}
	const devicesFilter = options.devices !== undefined && options.devices.length > 0 ? [...options.devices] : undefined;
	const themesFilter = options.themes !== undefined && options.themes.length > 0 ? (options.themes as Theme[]) : undefined;
	const onlyFilter = options.only !== undefined && options.only.length > 0 ? [...options.only] : undefined;
	const plannedShots = planShotJobs(config.screens, config.devices, config.themes, {
		...(devicesFilter === undefined ? {} : { devices: devicesFilter }),
		...(onlyFilter === undefined ? {} : { only: onlyFilter }),
		...(themesFilter === undefined ? {} : { themes: themesFilter }),
	});
	const plannedJourneys = planJourneyJobs(config.journeys, config.devices, {
		...(devicesFilter === undefined ? {} : { devices: devicesFilter }),
		...(onlyFilter === undefined ? {} : { only: onlyFilter }),
		...(themesFilter === undefined ? {} : { themes: themesFilter }),
	});
	if (plannedShots.length === 0 && plannedJourneys.length === 0) {
		return { failure: { ...base, errors: ["Nothing to capture: no screen or journey matches these filters."], exitCode: 2 } };
	}
	return {
		run: {
			appFile,
			base,
			config,
			...(devicesFilter === undefined ? {} : { devicesFilter }),
			filtered: devicesFilter !== undefined || themesFilter !== undefined || onlyFilter !== undefined,
			...(onlyFilter === undefined ? {} : { onlyFilter }),
			options,
			outputDir: path.resolve(root, config.output),
			plannedJourneys,
			plannedShots,
			root,
			startedAt: new Date().toISOString(),
			...(themesFilter === undefined ? {} : { themesFilter }),
		},
	};
};

/** What the devices produced: the pictures to check, and the protocol the drivers spoke (0 for the old Flutter harness). */
type DevicesOutcome = { protocol: 0 | typeof PROTOCOL_VERSION; recordings: JourneyRecording[]; shots: CheckShot[] };

/** The devices with a screenshot or a recording to make, with their screenshot jobs. */
const deviceGroups = (run: PreparedRun): Array<{ device: string; jobs: ShotJobPlan[] }> => {
	const groups = groupByDevice(run.plannedShots);
	for (const { device } of run.plannedJourneys) {
		if (!groups.some((group) => group.device === device)) {
			groups.push({ device, jobs: [] });
		}
	}
	return groups;
};

/** The devices run one after another on purpose: they share the build folder. */
const captureDevices = async (
	run: PreparedRun,
	cleanupProblems: string[],
	tempRoot: string,
	systemTemp: string,
	runId: string,
	targets: ReadonlyMap<string, FlutterTarget>,
	maestro: { appPath: string; targets: ReadonlyMap<string, MaestroTarget> }
	// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one loop over the devices, with the driver choice and the outcome per device in order
): Promise<DevicesOutcome> => {
	const recordings: JourneyRecording[] = [];
	const shots: CheckShot[] = [];
	let protocol: 0 | typeof PROTOCOL_VERSION = PROTOCOL_VERSION;
	for (const group of deviceGroups(run)) {
		throwIfAborted(run.options.signal);
		const deviceConfig = run.config.devices[group.device];
		if (deviceConfig === undefined) {
			continue;
		}
		const { log, signal } = run.options;
		const onLine = log === undefined ? undefined : (line: string) => log(line);
		const onCleanupProblem = (message: string): number => cleanupProblems.push(message);
		// biome-ignore lint/performance/noAwaitInLoops: devices share the build folder, so each one must finish before the next starts
		const shared = {
			capturesDir: path.join(tempRoot, "captures"),
			config: run.config,
			device: group.device,
			deviceConfig,
			jobs: group.jobs,
			journeys: run.plannedJourneys.filter((job) => job.device === group.device),
			...(onLine === undefined ? {} : { log: onLine }),
			rawDir: path.join(tempRoot, "raw"),
			...(signal === undefined ? {} : { signal }),
		};
		const hosted = { app: run.config.app, onCleanupProblem, run: runId };
		const runners = {
			flutter: () =>
				runFlutterDevice({
					...shared,
					...hosted,
					appRoot: path.dirname(run.appFile),
					filtered: run.filtered,
					target: targets.get(group.device) as FlutterTarget,
				}),
			harness: () => runHarnessDevice({ ...shared, ...hosted, root: run.root, tempDir: systemTemp }),
			maestro: () =>
				runMaestroDevice({
					...shared,
					appPath: maestro.appPath,
					onCleanupProblem,
					target: maestro.targets.get(group.device) as MaestroTarget,
					tempDir: systemTemp,
				}),
			playwright: () => runPlaywrightDevice({ ...shared, root: run.root, tempDir: systemTemp }),
			vhs: () => runVhsDevice({ ...shared, root: run.root, tempDir: systemTemp }),
			vscode: () => runVscodeDevice({ ...shared, root: run.root, tempDir: systemTemp }),
		};
		// Availability is checked before anything starts, so the driver is one of these.
		// biome-ignore lint/performance/noAwaitInLoops: devices share the build folder, so each one must finish before the next starts
		const result = await runners[run.config.driver as keyof typeof runners]();
		shots.push(...result.shots);
		if ("recordings" in result) {
			recordings.push(...(result.recordings ?? []));
		}
		if (result.protocol === 0) {
			protocol = 0;
		}
	}
	return { protocol, recordings, shots };
};

/** Refuses, before anything starts, a Mac demo build that would clear data a capture did not create (SPEC 6). */
const guardAppData = (run: PreparedRun, targets: ReadonlyMap<string, FlutterTarget>): void => {
	const { demo } = run.config;
	if (!demo.wipesAppData) {
		return;
	}
	for (const [device, target] of targets) {
		if (target.kind === "mac-window") {
			guardMacData({
				appRoot: path.dirname(run.appFile),
				device,
				env: mergeEnv(process.env, demo.env),
				...(demo.appId === undefined ? {} : { appId: demo.appId }),
				...(run.options.log === undefined ? {} : { log: (line: string) => run.options.log?.(line) }),
			});
		}
	}
};

/**
 * Checks every selected device, then starts the services and runs every device. A device that is missing stops the run
 * before a service or a build starts (SPEC 5.3). A service that stopped during the capture fails the run.
 */
const runDemo = async (
	run: PreparedRun,
	resources: RunResources,
	cleanupProblems: string[],
	tempRoot: string,
	systemTemp: string,
	runId: string
): Promise<DevicesOutcome> => {
	const groups = deviceGroups(run).flatMap((group) => {
		const deviceConfig = run.config.devices[group.device];
		return deviceConfig === undefined ? [] : [{ device: group.device, deviceConfig }];
	});
	const targets =
		run.config.driver === "flutter" ? preflightFlutter(groups, path.dirname(run.appFile)) : new Map<string, FlutterTarget>();
	guardAppData(run, targets);
	const maestro = { appPath: "", targets: new Map<string, MaestroTarget>() };
	if (run.config.driver === "maestro") {
		maestro.targets = preflightMaestro(run.config, groups);
	}
	if (run.config.driver === "vhs") {
		preflightVhs();
	}
	if (run.config.driver === "playwright") {
		await preflightPlaywright(run.config, run.root);
	}
	if (run.config.driver === "vscode") {
		preflightVscode(run.config, run.root);
	}
	throwIfAborted(run.options.signal);
	if (run.config.demo.services.length > 0) {
		resources.services = await startDemoServices({
			demoEnv: run.config.demo.env,
			...(run.options.log === undefined ? {} : { log: (line: string) => run.options.log?.(line) }),
			root: run.root,
			services: run.config.demo.services,
			...(run.options.signal === undefined ? {} : { signal: run.options.signal }),
		});
	}
	throwIfAborted(run.options.signal);
	if (run.config.driver === "maestro") {
		maestro.appPath = await buildMaestroApp({
			config: run.config,
			...(run.options.log === undefined ? {} : { log: (line: string) => run.options.log?.(line) }),
			root: run.root,
			...(run.options.signal === undefined ? {} : { signal: run.options.signal }),
		});
	}
	const outcome = await captureDevices(run, cleanupProblems, tempRoot, systemTemp, runId, targets, maestro);
	const serviceProblem = resources.services?.problem();
	if (serviceProblem !== null && serviceProblem !== undefined) {
		throw Object.assign(new Error(serviceProblem), { exitCode: 1 });
	}
	throwIfAborted(run.options.signal);
	return outcome;
};

const screenRulesOf = (config: CaptureConfig): Map<string, ScreenRule> => {
	const rules = new Map<string, ScreenRule>();
	for (const screen of config.screens) {
		rules.set(screen.name.toLowerCase(), { sameAs: screen.sameAs, sameInThemes: screen.sameInThemes });
	}
	return rules;
};

/** Writes the new output into the temporary folders, checks it, and replaces the old output only when all checks pass. */
const finishRun = async (
	run: PreparedRun,
	outcome: DevicesOutcome,
	tempRoot: string
): Promise<Omit<CaptureResult, "errors"> & { errors: string[] }> => {
	const capturesTemp = path.join(tempRoot, "captures");
	const videosTemp = path.join(tempRoot, "videos");
	const oldCapturesDir = path.join(run.outputDir, "captures");
	const oldVideosDir = path.join(run.outputDir, "videos");
	const oldIndex = fs.existsSync(path.join(oldCapturesDir, "index.json")) ? readIndex(oldCapturesDir) : null;
	const newShotFiles = new Set(run.plannedShots.map((shot) => shot.file));
	const preservedCaptures = preserveCaptures(oldCapturesDir, capturesTemp, run.filtered, oldIndex, newShotFiles);
	preserveVideos(oldVideosDir, videosTemp, run.filtered, oldIndex);
	const videos = await makeVideos({
		config: run.config,
		...(run.options.log === undefined ? {} : { log: (line: string) => run.options.log?.(line) }),
		programs: runProgram,
		recordings: outcome.recordings,
		sampleDir: path.join(tempRoot, "samples"),
		videosDir: videosTemp,
	});
	// A filtered run keeps the entries of the videos it did not make again.
	const keptVideos = run.filtered
		? (oldIndex?.videos ?? []).filter((old) => !videos.records.some((made) => made.file === old.file))
		: [];
	const checked = await checkCaptures({
		app: run.config.app,
		capturesDir: capturesTemp,
		driver: run.config.driver,
		existingFiles: preservedCaptures,
		filtered: run.filtered,
		finishedAt: new Date().toISOString(),
		...(oldIndex === null ? {} : { previous: { capturesDir: oldCapturesDir, index: oldIndex } }),
		protocol: outcome.protocol,
		screenRules: screenRulesOf(run.config),
		shots: outcome.shots,
		startedAt: run.startedAt,
		tool: TOOL_VERSION,
		videos: [...keptVideos, ...videos.records],
	});
	throwIfAborted(run.options.signal);
	// The rejected pictures are the only evidence of what went wrong, and the temporary folder is removed after the run.
	const rejectedDir = path.join(run.outputDir, "rejected");
	fs.rmSync(rejectedDir, { force: true, recursive: true });
	const failures = [...videos.failures, ...checked.failures];
	if (failures.length > 0) {
		fs.renameSync(capturesTemp, rejectedDir);
		// With the recordings, so that a video that failed can be looked at.
		for (const [folder, name] of [
			[videosTemp, "videos"],
			[path.join(tempRoot, "raw"), "raw"],
		] as const) {
			if (fs.existsSync(folder)) {
				fs.renameSync(folder, path.join(rejectedDir, name));
			}
		}
		const errors = [...failures, `The rejected pictures are in ${rejectedDir}`];
		return { ...run.base, errors, exitCode: 1, index: checked.index, root: run.root, startedAt: run.startedAt };
	}
	const capturesBackup = path.join(tempRoot, "old-captures");
	const capturesExisted = swapFolder(capturesTemp, oldCapturesDir, capturesBackup);
	try {
		if (fs.existsSync(oldVideosDir) || walkRelativeFiles(videosTemp).length > 0) {
			// A run without journeys made no folder, and the old videos still have to go.
			fs.mkdirSync(videosTemp, { recursive: true });
			swapFolder(videosTemp, oldVideosDir, path.join(tempRoot, "old-videos"));
		}
	} catch (error) {
		unswapFolder(capturesTemp, oldCapturesDir, capturesBackup, capturesExisted);
		throw error;
	}
	return {
		...run.base,
		errors: [],
		exitCode: 0,
		finishedAt: checked.index.finishedAt,
		index: checked.index,
		root: run.root,
		startedAt: run.startedAt,
	};
};

/** Stops what the run started, in reverse order, and removes its folders and lock. Problems are returned, not thrown. */
const cleanUp = async (resources: RunResources): Promise<string[]> => {
	const problems: string[] = [];
	try {
		await resources.services?.stop();
	} catch (error) {
		problems.push(`Could not stop the demo services: ${messageOf(error)}`);
	}
	for (const folder of [resources.tempRoot, resources.systemTemp]) {
		if (folder !== undefined) {
			fs.rmSync(folder, { force: true, recursive: true });
		}
	}
	if (resources.lockFile !== undefined) {
		fs.rmSync(resources.lockFile, { force: true });
	}
	return problems;
};

/** The result of a run that ended early: a stop, or an error. */
const failedResult = (error: unknown, run: PreparedRun, signal: AbortSignal | undefined): CaptureResult => {
	if (isAbortError(error) || isAborted(signal)) {
		return { ...run.base, errors: [], exitCode: abortExitCode(signal), root: run.root, startedAt: run.startedAt };
	}
	return { ...run.base, errors: [messageOf(error)], exitCode: exitCodeOf(error, 1), root: run.root, startedAt: run.startedAt };
};

/** Runs the whole capture for a prepared run. Throws on the first problem; the caller turns it into a result. */
const execute = async (
	run: PreparedRun,
	resources: RunResources,
	cleanupProblems: string[]
): Promise<Omit<CaptureResult, "errors"> & { errors: string[] }> => {
	resources.lockFile = acquireLock(run.outputDir, run.config.app);
	const { run: runId, systemTemp, tempRoot } = createRun(run.outputDir);
	resources.systemTemp = systemTemp;
	resources.tempRoot = tempRoot;
	fs.mkdirSync(path.join(tempRoot, "captures"), { recursive: true });
	const outcome = await runDemo(run, resources, cleanupProblems, tempRoot, systemTemp, runId);
	return finishRun(run, outcome, tempRoot);
};

/**
 * Validate, capture and check a project. Never starts a device, service or build before the yaml and the filters
 * are valid, and never replaces the previous output unless every check passed. Cleanup problems are added to the
 * errors and never hide the first error.
 */
export const runCapture = async (options: RunCaptureOptions = {}): Promise<CaptureResult> => {
	const prepared = prepareRun(options);
	if ("failure" in prepared) {
		return prepared.failure;
	}
	const { run } = prepared;
	const resources: RunResources = {};
	const cleanupProblems: string[] = [];
	let result: CaptureResult;
	try {
		result = await execute(run, resources, cleanupProblems);
	} catch (error) {
		result = failedResult(error, run, run.options.signal);
	} finally {
		cleanupProblems.push(...(await cleanUp(resources)));
	}
	const errors = [...result.errors, ...cleanupProblems];
	return { ...result, errors, exitCode: result.exitCode === 0 && cleanupProblems.length > 0 ? 1 : result.exitCode };
};

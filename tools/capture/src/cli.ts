#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkAvailable } from "./lib/availability.ts";
import type { CaptureConfig, ProfileConfig } from "./lib/config/index.ts";
import { BUILT_IN_PROFILES, formatProblems, loadConfig } from "./lib/config/index.ts";
import { findProjectRoot, resolveCaptureFile } from "./lib/project.ts";
import type { CaptureResult } from "./lib/run-capture.ts";
import { runCapture } from "./lib/run-capture.ts";
import { killAll } from "./lib/run-command.ts";

export type CliCommand = "check" | "list" | "run";

export type CliOptions = {
	allowPhysical: boolean;
	app?: string;
	command: CliCommand;
	devices: string[];
	help: boolean;
	only: string[];
	root?: string;
	themes: string[];
};

export type CliParseResult = { command?: CliCommand; kind: "error"; message: string } | { kind: "ok"; options: CliOptions };

export type CliIo = {
	stderr: (text: string) => void;
	stdout: (text: string) => void;
};

type ValueFlag = "app" | "device" | "only" | "root" | "theme";

type Loaded = {
	config: CaptureConfig;
	displayFile: string;
	root: string;
};

const USAGE = `Usage: stack-capture [run|check|list] [options]

Commands:
  run (default)   Validate, capture, check the result and replace the old output
  check           Validate capture.yaml and report features this version does not have yet; starts nothing
  list            Print the app, devices, themes, screens, journeys and outputs; starts nothing

Options:
  --app=<name>            Pick the capture.yaml whose app is <name>
  --root=<path>           Project root (default: CAPTURE_ROOT or the nearest folder with .git)
  --device=<name>         Capture only this device (repeatable)
  --theme=<light|dark>    Capture only this theme (repeatable)
  --only=<name>           Capture only this screen or journey (repeatable)
  --allow-physical        Reserved; version 1 supports simulators, emulators and this Mac only
  --help, -h              Print this help
`;

const VALUE_FLAGS = new Map<string, ValueFlag>([
	["--app", "app"],
	["--root", "root"],
	["--device", "device"],
	["--theme", "theme"],
	["--only", "only"],
]);

const COMMANDS: readonly CliCommand[] = ["run", "check", "list"];

const applyValue = (options: CliOptions, flag: ValueFlag, value: string): void => {
	if (flag === "app") {
		options.app = value;
	} else if (flag === "root") {
		options.root = value;
	} else if (flag === "device") {
		options.devices.push(value);
	} else if (flag === "theme") {
		options.themes.push(value);
	} else {
		options.only.push(value);
	}
};

type ParseStep = { done?: boolean; error?: Extract<CliParseResult, { kind: "error" }>; used: number };

const ok = (used = 0): ParseStep => ({ used });

const failStep = (command: CliCommand | undefined, message: string): ParseStep => ({
	error: { command, kind: "error", message },
	used: 0,
});

/** `--flag=value` or `--flag value` for one of the value flags. */
const parseValueFlag = (token: string, next: string | undefined, options: CliOptions): ParseStep => {
	const equals = token.indexOf("=");
	const flag = equals >= 0 ? token.slice(0, equals) : token;
	const valueFlag = VALUE_FLAGS.get(flag);
	if (valueFlag === undefined) {
		return failStep(options.command, `Unknown option "${token}".`);
	}
	const value = equals >= 0 ? token.slice(equals + 1) : next;
	if (value === undefined || value === "") {
		return failStep(options.command, `${flag} needs a value.`);
	}
	applyValue(options, valueFlag, value);
	return ok(equals >= 0 ? 0 : 1);
};

/** The command word, which may come once and before any other word. */
const parseWord = (token: string, options: CliOptions, state: { commandSeen: boolean }): ParseStep => {
	if (!state.commandSeen && (COMMANDS as readonly string[]).includes(token)) {
		options.command = token as CliCommand;
		state.commandSeen = true;
		return ok();
	}
	if (state.commandSeen) {
		return failStep(options.command, `Unexpected argument "${token}".`);
	}
	return failStep(undefined, `Unknown command "${token}". Use run, check or list.`);
};

const parseToken = (argv: readonly string[], index: number, options: CliOptions, state: { commandSeen: boolean }): ParseStep => {
	const token = argv[index] ?? "";
	if (token === "--help" || token === "-h") {
		options.help = true;
		return ok();
	}
	if (token === "--allow-physical") {
		options.allowPhysical = true;
		return ok();
	}
	if (token === "--") {
		const rest = argv.slice(index + 1);
		return rest.length > 0 ? failStep(options.command, `Unexpected argument "${rest[0] ?? ""}".`) : { done: true, used: 0 };
	}
	if (token.startsWith("-")) {
		return parseValueFlag(token, argv[index + 1], options);
	}
	return parseWord(token, options, state);
};

/** Parses the arguments after `stack-capture`. A usage error is reported as `kind: "error"`, with the command if one was read. */
export const parseCli = (argv: readonly string[]): CliParseResult => {
	const options: CliOptions = { allowPhysical: false, command: "run", devices: [], help: false, only: [], themes: [] };
	const state = { commandSeen: false };
	for (let index = 0; index < argv.length; index += 1) {
		const step = parseToken(argv, index, options, state);
		if (step.error !== undefined) {
			return step.error;
		}
		if (step.done) {
			break;
		}
		index += step.used;
	}
	if (options.allowPhysical && !options.help) {
		return {
			command: options.command,
			kind: "error",
			message: "--allow-physical is not supported: capture runs on simulators, emulators and this Mac only.",
		};
	}
	return { kind: "ok", options };
};

const isFolder = (target: string): boolean => {
	try {
		return fs.statSync(target).isDirectory();
	} catch {
		return false;
	}
};

/** Finds the project root and the capture.yaml, and validates it. The error is the message to print. */
const loadProject = (options: CliOptions, cwd: string): { error?: string; loaded?: Loaded } => {
	const root = findProjectRoot(cwd, options.root);
	try {
		if (!isFolder(root)) {
			throw Object.assign(new Error(`Project root ${root} is not a folder.`), { exitCode: 2 });
		}
		const resolved = resolveCaptureFile({ app: options.app, cwd, root });
		const config = loadConfig(resolved.appFile, root, resolved.displayFile);
		return { loaded: { config, displayFile: resolved.displayFile, root } };
	} catch (error) {
		return { error: error instanceof Error ? error.message : String(error) };
	}
};

/** The output format of a profile: the nearest `format` in its chain, mp4 by default. */
const profileFormat = (config: CaptureConfig, name: string): string => {
	let current: string | undefined = name;
	const seen = new Set<string>();
	while (current !== undefined && !seen.has(current)) {
		seen.add(current);
		const preset = BUILT_IN_PROFILES[current];
		if (preset !== undefined) {
			return preset.format ?? "mp4";
		}
		const profile: ProfileConfig | undefined = config.profiles[current];
		if (profile?.format !== undefined) {
			return profile.format;
		}
		current = profile?.extends;
	}
	return "mp4";
};

/** The file names `run` would write, for `list`. Journey videos use their profile's format. */
const plannedOutputs = (config: CaptureConfig): string[] => {
	const outputs: string[] = [];
	for (const screen of config.screens) {
		for (const device of screen.devices) {
			for (const theme of screen.themes) {
				const dark = theme === "dark" ? "dark/" : "";
				outputs.push(path.join(config.output, "captures", device, `${dark}${screen.name}.png`));
			}
		}
	}
	outputs.push(path.join(config.output, "captures", "index.json"));
	for (const journey of config.journeys) {
		for (const output of journey.outputs) {
			const extension = profileFormat(config, output.profile);
			outputs.push(path.join(config.output, "videos", journey.name, `${output.profile}.${extension}`));
		}
	}
	return outputs;
};

const listText = (loaded: Loaded): string => {
	const { config } = loaded;
	const deviceList = Object.entries(config.devices)
		.map(([name, device]) => `${name} (${device.kind})`)
		.join(", ");
	const screenList = config.screens
		.map((screen) => `${screen.name} (${screen.devices.join(", ")}, ${screen.themes.join(", ")})`)
		.join(", ");
	const journeyList = config.journeys.map((journey) => journey.name).join(", ");
	return [
		`app: ${config.app} (${loaded.displayFile})`,
		`driver: ${config.driver}`,
		`output: ${config.output}`,
		`devices: ${deviceList}`,
		`themes: ${config.themes.join(", ")}`,
		`screens: ${screenList.length > 0 ? screenList : "none"}`,
		`journeys: ${journeyList.length > 0 ? journeyList : "none"}`,
		"outputs:",
		...plannedOutputs(config).map((line) => `  ${line}`),
		"",
	].join("\n");
};

const failLine = (command: CliCommand | undefined, error: string): string =>
	command === undefined ? `stack-capture: ${error}\n` : `stack-capture ${command}: ${error}\n`;

/** `check` validates and reports the features this version lacks; it starts nothing. */
const runCheck = (options: CliOptions, cwd: string, io: CliIo): number => {
	const { error, loaded } = loadProject(options, cwd);
	if (error !== undefined || loaded === undefined) {
		io.stderr(failLine("check", error ?? "Could not load capture.yaml."));
		return 2;
	}
	const unavailable = checkAvailable(loaded.config);
	if (unavailable.length > 0) {
		io.stderr(failLine("check", formatProblems(loaded.displayFile, unavailable)));
		return 2;
	}
	io.stdout(`${loaded.displayFile}: valid.\n`);
	return 0;
};

/** `list` prints what `run` would capture and write; it starts nothing. */
const runList = (options: CliOptions, cwd: string, io: CliIo): number => {
	const { error, loaded } = loadProject(options, cwd);
	if (error !== undefined || loaded === undefined) {
		io.stderr(failLine("list", error ?? "Could not load capture.yaml."));
		return 2;
	}
	io.stdout(listText(loaded));
	return 0;
};

/**
 * Runs a capture. The first Ctrl-C or SIGTERM asks the run to stop and clean up (section 6.6); a second one kills
 * every process group at once.
 */
const runWithSignals = async (options: CliOptions, cwd: string): Promise<CaptureResult> => {
	const controller = new AbortController();
	let signals = 0;
	const onSignal = (name: "SIGINT" | "SIGTERM"): void => {
		signals += 1;
		if (signals > 1) {
			killAll("SIGKILL");
			process.exit(name === "SIGINT" ? 130 : 143);
		}
		controller.abort(name);
	};
	const onInt = (): void => onSignal("SIGINT");
	const onTerm = (): void => onSignal("SIGTERM");
	process.on("SIGINT", onInt);
	process.on("SIGTERM", onTerm);
	try {
		return await runCapture({
			cwd,
			signal: controller.signal,
			...(options.app === undefined ? {} : { app: options.app }),
			...(options.devices.length > 0 ? { devices: options.devices } : {}),
			...(options.only.length > 0 ? { only: options.only } : {}),
			...(options.root === undefined ? {} : { root: options.root }),
			...(options.themes.length > 0 ? { themes: options.themes } : {}),
		});
	} finally {
		process.off("SIGINT", onInt);
		process.off("SIGTERM", onTerm);
	}
};

const defaultIo: CliIo = {
	stderr: (text) => process.stderr.write(text),
	stdout: (text) => process.stdout.write(text),
};

/** Runs the command line and returns the exit code (SPEC 2). */
export const runCli = async (argv: readonly string[], io: CliIo = defaultIo, cwd = process.cwd()): Promise<number> => {
	const parsed = parseCli(argv);
	if (parsed.kind === "error") {
		io.stderr(failLine(parsed.command, parsed.message));
		return 2;
	}
	const { options } = parsed;
	if (options.help) {
		io.stdout(USAGE);
		return 0;
	}
	if (options.command === "check") {
		return runCheck(options, cwd, io);
	}
	if (options.command === "list") {
		return runList(options, cwd, io);
	}
	const result = await runWithSignals(options, cwd);
	for (const error of result.errors) {
		io.stderr(failLine("run", error));
	}
	return result.exitCode;
};

// npm runs a `bin` through a symlink, and `import.meta.url` is the real file.
const isMain = process.argv[1] !== undefined && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
	void runCli(process.argv.slice(2)).then((code) => {
		process.exitCode = code;
	});
}

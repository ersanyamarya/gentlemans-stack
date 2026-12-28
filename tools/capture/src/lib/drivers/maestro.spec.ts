import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ShotJobPlan } from "../checks.ts";
import type { CaptureConfig, DeviceConfig } from "../config/index.ts";
import type { ProgramResult, ProgramRunner } from "../devices/program.ts";
import type { JourneyJob, ShotJob } from "../protocol.ts";
import type { CommandExit, RunCommandOptions, startCommand } from "../run-command.ts";
import type { JourneyJobPlan } from "../video/journeys.ts";
import type { MaestroRunOptions, MaestroTarget } from "./maestro.ts";
import { buildMaestroApp, countMatches, flowFailure, preflightMaestro, runMaestroDevice } from "./maestro.ts";

/** The recorder has no injection point, and a real one would run `simctl recordVideo`. Its calls stay in these tests. */
const recorder = vi.hoisted(() => ({ end: vi.fn(), start: vi.fn(), stop: vi.fn() }));
vi.mock("../video/simulator-recorder.ts", () => ({ createSimulatorRecorder: () => recorder }));

const APP_ID = "com.sanyamarya.demo";
const UDID = "UDID-1";
const INSTALL = "maestro is not installed. Run: brew tap mobile-dev-inc/tap && brew install mobile-dev-inc/tap/maestro";
const IPHONE: MaestroTarget = { family: "iphone", kind: "ios-simulator", name: "iPhone 17", udid: UDID };

type Command = Record<string, Record<string, unknown>>;
type Entry = { command: Command; metadata: { error?: { message: string }; status: string } };

let dir = "";

beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "capture-maestro-"));
	recorder.start.mockReset();
	recorder.stop.mockReset();
	recorder.end.mockReset();
	recorder.end.mockImplementation((label: string) => Promise.resolve({ file: `${label}.mp4`, seconds: 2, startSeconds: 0 }));
});

afterEach(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

const ok = (stdout = ""): ProgramResult => ({ status: 0, stderr: "", stdout });

const config = (): CaptureConfig =>
	({
		demo: { appId: APP_ID, env: {}, wipesAppData: false },
		timeouts: { overall: 60_000, startup: 5000, step: 10_000 },
	}) as unknown as CaptureConfig;

const deviceConfig = (simulator = "iphone"): DeviceConfig => ({ kind: "ios-simulator", simulator }) as unknown as DeviceConfig;

const pngHeader = (file: string, width: number, height: number): void => {
	const header = Buffer.alloc(24);
	header.writeUInt32BE(width, 16);
	header.writeUInt32BE(height, 20);
	fs.writeFileSync(file, header);
};

/** `xcrun simctl` as a simulator answers it: the appearance, a screen of a given size, and failures on request. */
const simctl = (
	options: { cleanupFails?: boolean; failInstall?: boolean; failScreen?: boolean; picture?: [number, number]; theme?: string } = {}
) => {
	const calls: string[][] = [];
	let theme = options.theme ?? "light";
	const programs: ProgramRunner = (command, args) => {
		calls.push([command, ...args]);
		if (args[1] === "ui") {
			if (args.length === 4) {
				return ok(`${theme}\n`);
			}
			theme = args[4] ?? theme;
			return ok();
		}
		if (args[1] === "io") {
			if (options.failScreen === true) {
				return { status: 1, stderr: "no screen", stdout: "" };
			}
			const [width, height] = options.picture ?? [1179, 2556];
			pngHeader(args.at(-1) ?? "", width, height);
			return ok();
		}
		if (args[1] === "install" && options.failInstall === true) {
			return { status: 1, stderr: "boom", stdout: "" };
		}
		if (args[1] === "status_bar" && args[3] === "clear" && options.cleanupFails === true) {
			return { status: 1, stderr: "", stdout: "" };
		}
		return ok();
	};
	return { calls, programs };
};

type MaestroOptions = {
	/** Stops the run while this flow is going, as Ctrl-C would. */
	abort?: AbortController;
	code?: number | null;
	failLabel?: string;
	failMessage?: string;
	hierarchy?: unknown;
	lines?: string[];
	noPicture?: boolean;
	noReport?: boolean;
	skipUrl?: string;
	spawnError?: Error;
	timedOut?: boolean;
	/** Answers the flow's wait calls with the server, not at once. Slow, so only one test asks for it. */
	waits?: boolean;
};

/**
 * A Maestro that runs each flow's commands in order: its `runScript` calls really reach the tool's server, and it writes
 * the report, picture and screen dump that the driver reads back.
 */
const maestro = (options: MaestroOptions = {}) => {
	const calls: RunCommandOptions[] = [];
	const flows: { commands: Command[]; text: string }[] = [];
	const start = ((options_: RunCommandOptions) => {
		calls.push(options_);
		const folder = options_.cwd ?? "";
		const text = fs.readFileSync(path.join(folder, "flow.yaml"), "utf8");
		const commands = JSON.parse(text.split("\n---\n")[1] ?? "[]") as Command[];
		flows.push({ commands, text });
		const report = path.join(folder, "out", "flow");
		const done = (async (): Promise<CommandExit> => {
			const entries: Entry[] = [];
			let failed = false;
			for (const command of commands) {
				const [kind = ""] = Object.keys(command);
				const detail = command[kind] as { env?: { URL: string }; label?: string; path?: string };
				if (detail.label === options.failLabel) {
					entries.push({
						command,
						metadata: { error: { message: options.failMessage ?? "Maestro could not run" }, status: "FAILED" },
					});
					failed = true;
					break;
				}
				entries.push({ command, metadata: { status: "COMPLETED" } });
				const url = detail.env?.URL;
				// Waits are answered at once unless a test asks for them: the server's wait route is a plain timer, and real delays would slow the suite.
				const wanted = options.waits === true || !url?.includes("/wait");
				if (url !== undefined && wanted && !(options.skipUrl !== undefined && url.endsWith(options.skipUrl))) {
					// biome-ignore lint/performance/noAwaitInLoops: the commands of a flow run one after another
					await fetch(url).then((response) => response.text());
				}
				if (kind === "takeScreenshot" && options.noPicture !== true) {
					const file = path.join(report, "takeScreenshot", `${detail.path}.png`);
					fs.mkdirSync(path.dirname(file), { recursive: true });
					fs.writeFileSync(file, `PICTURE ${detail.path}`);
				}
			}
			fs.mkdirSync(report, { recursive: true });
			if (options.noReport !== true) {
				fs.writeFileSync(path.join(report, "commands.json"), JSON.stringify(entries));
			}
			if (options.hierarchy !== undefined) {
				fs.mkdirSync(path.join(report, "screen-hierarchy"), { recursive: true });
				fs.writeFileSync(path.join(report, "screen-hierarchy", "1.json"), JSON.stringify(options.hierarchy));
			}
			for (const line of options.lines ?? []) {
				options_.onLine?.(line, "stdout");
			}
			options.abort?.abort();
			return {
				code: options.code ?? (failed ? 1 : 0),
				signal: null,
				timedOut: options.timedOut === true,
				...(options.spawnError === undefined ? {} : { spawnError: options.spawnError }),
			};
		})();
		return { done, stop: () => undefined };
	}) as unknown as typeof startCommand;
	return { calls, flows, start };
};

const shot = (name: string, theme: "dark" | "light" = "light", steps: unknown[] = []): ShotJobPlan =>
	({
		device: "iphone",
		deviceConfig: deviceConfig(),
		file: `${name}.png`,
		name,
		screen: { devices: ["iphone"], name, open: "/", sameAs: [], sameInThemes: false, steps, themes: [theme], waitMs: 0 },
		theme,
	}) as unknown as ShotJobPlan;

const tour = (theme: "dark" | "light" = "light"): JourneyJobPlan =>
	({
		device: "iphone",
		deviceConfig: deviceConfig(),
		journey: { name: "tour", outputs: [], steps: [{ open: "/" }, { tap: { text: "Go" } }] },
		name: "tour",
		outputs: [],
		theme,
	}) as unknown as JourneyJobPlan;

type RunOverrides = Partial<Omit<MaestroRunOptions, "programs" | "start">> & {
	fake?: ReturnType<typeof maestro>;
	sim?: ReturnType<typeof simctl>;
};

const run = ({ fake = maestro(), sim = simctl(), ...overrides }: RunOverrides = {}) =>
	runMaestroDevice({
		appPath: "/apps/Demo.app",
		capturesDir: path.join(dir, "captures"),
		config: config(),
		device: "iphone",
		deviceConfig: deviceConfig(),
		jobs: [shot("home")],
		onCleanupProblem: () => undefined,
		programs: sim.programs,
		rawDir: path.join(dir, "raw"),
		start: fake.start,
		target: IPHONE,
		tempDir: path.join(dir, "temp"),
		...overrides,
	} as MaestroRunOptions);

describe("preflightMaestro", () => {
	const list =
		(booted: { name: string; udid: string }[], available: { name: string; udid: string }[] = []): ProgramRunner =>
		(command, args) => {
			if (command === "maestro") {
				return ok("1.40.0\n");
			}
			const devices = args[3] === "booted" ? booted : available;
			return ok(JSON.stringify({ devices: { "iOS 26.0": devices } }));
		};
	const devices = [{ device: "phone", deviceConfig: deviceConfig() }];
	const screens = (open: string) => ({ journeys: [], screens: [{ name: "home", open, steps: [] }] }) as unknown as CaptureConfig;

	it("refuses an open that is neither `/` nor a link", () => {
		expect(() => preflightMaestro(screens("/settings"), devices, list([]))).toThrow(
			'cannot open "/settings": use "/" or a link with a scheme'
		);
	});

	it("refuses an open in a journey the same way", () => {
		const journeyOpen = {
			journeys: [{ name: "tour", outputs: [], steps: [{ open: "top" }] }],
			screens: [],
		} as unknown as CaptureConfig;
		expect(() => preflightMaestro(journeyOpen, devices, list([]))).toThrow('cannot open "top"');
	});

	it("says how to install maestro when it cannot be started", () => {
		const missing: ProgramRunner = () => ({ error: "spawn maestro ENOENT", status: null, stderr: "", stdout: "" });
		expect(() => preflightMaestro(screens("/"), devices, missing)).toThrow(INSTALL);
	});

	it("finds the booted simulator each device means", () => {
		const found = preflightMaestro(screens("/"), devices, list([{ name: "iPhone 17", udid: UDID }]));
		expect(found.get("phone")).toEqual(IPHONE);
	});

	it("names the command that boots a simulator when none is booted", () => {
		expect(() => preflightMaestro(screens("/"), devices, list([], [{ name: "iPhone 17", udid: UDID }]))).toThrow(
			'phone: no booted iPhone simulator. Boot one: xcrun simctl boot "iPhone 17"'
		);
	});

	it("stops when more than one booted simulator matches", () => {
		const two = [
			{ name: "iPhone 17", udid: UDID },
			{ name: "iPhone 16", udid: "UDID-2" },
		];
		expect(() => preflightMaestro(screens("/"), devices, list(two))).toThrow(
			"phone: 2 booted simulators match (iPhone 17, iPhone 16). Set simulator to one of these names."
		);
	});
});

describe("buildMaestroApp", () => {
	const appConfig = (maestroBlock: { appFile: string; build?: string }, startup = 5000): CaptureConfig =>
		({
			demo: { appId: APP_ID, env: {} },
			maestro: maestroBlock,
			timeouts: { overall: 60_000, startup, step: 10_000 },
		}) as unknown as CaptureConfig;

	const plutil =
		(id: string, status = 0): ProgramRunner =>
		() => ({ status, stderr: "", stdout: `${id}\n` });

	it("returns the app folder when its ID is the demo's", async () => {
		fs.mkdirSync(path.join(dir, "Demo.app"));
		const file = await buildMaestroApp({
			config: appConfig({ appFile: "Demo.app" }),
			programs: plutil(APP_ID),
			root: dir,
		});
		expect(file).toBe(path.join(dir, "Demo.app"));
	});

	it("refuses an app file that does not exist", async () => {
		await expect(
			buildMaestroApp({ config: appConfig({ appFile: "Missing.app" }), programs: plutil(APP_ID), root: dir })
		).rejects.toThrow("maestro.appFile not found: Missing.app");
	});

	it("refuses an app with another ID", async () => {
		fs.mkdirSync(path.join(dir, "Demo.app"));
		await expect(
			buildMaestroApp({ config: appConfig({ appFile: "Demo.app" }), programs: plutil("com.other.app"), root: dir })
		).rejects.toThrow(`maestro.appFile has the app ID "com.other.app", not demo.appId "${APP_ID}"`);
	});

	it("refuses an app whose ID plutil cannot read", async () => {
		fs.mkdirSync(path.join(dir, "Demo.app"));
		await expect(
			buildMaestroApp({ config: appConfig({ appFile: "Demo.app" }), programs: plutil("", 1), root: dir })
		).rejects.toThrow(`maestro.appFile has the app ID "", not demo.appId "${APP_ID}"`);
	});

	it("runs the build in the project folder, then checks the app it made", async () => {
		const file = await buildMaestroApp({
			config: appConfig({ appFile: "Built.app", build: "mkdir -p Built.app" }),
			programs: plutil(APP_ID),
			root: dir,
		});
		expect(file).toBe(path.join(dir, "Built.app"));
		expect(fs.existsSync(path.join(dir, "Built.app"))).toBe(true);
	});

	it("shows the last lines of a failed build and its exit status", async () => {
		const logs: string[] = [];
		await expect(
			buildMaestroApp({
				config: appConfig({ appFile: "Demo.app", build: "echo first; echo second; exit 3" }),
				log: (line) => logs.push(line),
				programs: plutil(APP_ID),
				root: dir,
			})
		).rejects.toThrow("maestro.build exited with status 3");
		expect(logs).toEqual(["first", "second"]);
	});

	it("stops a build that runs past timeouts.startup", async () => {
		await expect(
			buildMaestroApp({
				config: appConfig({ appFile: "Demo.app", build: "sleep 5" }, 200),
				programs: plutil(APP_ID),
				root: dir,
			})
		).rejects.toThrow("maestro.build did not finish within 200 ms");
	}, 10_000);

	it("stops a build when the run is aborted", async () => {
		const controller = new AbortController();
		setTimeout(() => controller.abort(), 100);
		await expect(
			buildMaestroApp({
				config: appConfig({ appFile: "Demo.app", build: "sleep 5" }),
				programs: plutil(APP_ID),
				root: dir,
				signal: controller.signal,
			})
		).rejects.toThrow("capture stopped");
	}, 10_000);
});

describe("countMatches", () => {
	type Node = { attributes?: Record<string, string>; children?: Node[] };
	const leaf = (attributes: Record<string, string>): Node => ({ attributes });

	it("matches an id against resource-id, and never against text", () => {
		const tree = leaf({ "resource-id": "save", bounds: "[0,0][1,1]" });
		expect(countMatches(tree, { id: "save" })).toBe(1);
		expect(countMatches(tree, { text: "save" })).toBe(0);
	});

	it.each(["text", "accessibilityText", "hintText", "title", "value"])(
		"matches a text or label through the %s attribute",
		(key) => {
			expect(countMatches(leaf({ bounds: "[0,0][1,1]", [key]: "Search" }), { label: "Search" })).toBe(1);
		}
	);

	it("ignores surrounding spaces and letter case", () => {
		expect(countMatches(leaf({ bounds: "[0,0][1,1]", text: " Go " }), { text: "Go" })).toBe(1);
		expect(countMatches(leaf({ bounds: "[0,0][1,1]", text: "go" }), { text: "Go" })).toBe(0);
	});

	it("counts the innermost node of one element once", () => {
		const tree: Node = {
			attributes: { bounds: "[0,0][10,10]", text: "Save" },
			children: [{ attributes: { bounds: "[0,0][10,10]", text: "Save" } }],
		};
		expect(countMatches(tree, { text: "Save" })).toBe(1);
	});

	it("counts two elements at different spots as two, and two at one spot as one", () => {
		const apart: Node = { children: [leaf({ bounds: "[0,0][1,1]", text: "Go" }), leaf({ bounds: "[2,2][3,3]", text: "Go" })] };
		const same: Node = { children: [leaf({ bounds: "[0,0][1,1]", text: "Go" }), leaf({ bounds: "[0,0][1,1]", text: "Go" })] };
		expect(countMatches(apart, { text: "Go" })).toBe(2);
		expect(countMatches(same, { text: "Go" })).toBe(1);
	});

	it("counts nodes without bounds one each", () => {
		const tree: Node = { children: [leaf({ text: "Go" }), leaf({ text: "Go" })] };
		expect(countMatches(tree, { text: "Go" })).toBe(2);
	});

	it("counts nothing when no node matches", () => {
		expect(countMatches({ children: [leaf({ bounds: "[0,0][1,1]", text: "Other" })] }, { text: "Go" })).toBe(0);
	});
});

describe("flowFailure", () => {
	const shotJob = (steps: unknown[] = [], open = "/"): ShotJob =>
		({ file: "home.png", id: "s1", name: "home", open, settleMs: 0, steps, theme: "light", type: "shot", waitMs: 0 }) as ShotJob;
	const journeyJob = (steps: unknown[] = [], open = "/"): JourneyJob =>
		({ id: "j1", name: "tour", open, settleMs: 0, steps, theme: "light", type: "journey" }) as JourneyJob;

	/** Writes the report of one failed flow: the commands in order, the failed one last, and a screen dump when given. */
	const report = (failed: { command: Command; label: string; message?: string }, hierarchy?: unknown): string => {
		const folder = fs.mkdtempSync(path.join(dir, "report-"));
		const entry: Entry = {
			command: failed.command,
			metadata: { ...(failed.message === undefined ? {} : { error: { message: failed.message } }), status: "FAILED" },
		};
		fs.writeFileSync(
			path.join(folder, "commands.json"),
			JSON.stringify([{ command: { launchApp: { label: "-1:open" } }, metadata: { status: "COMPLETED" } }, entry])
		);
		if (hierarchy !== undefined) {
			fs.mkdirSync(path.join(folder, "screen-hierarchy"));
			fs.writeFileSync(path.join(folder, "screen-hierarchy", "1.json"), JSON.stringify(hierarchy));
		}
		return folder;
	};
	const tapGo = (label: string, message?: string, hierarchy?: unknown) =>
		report(
			{ command: { tapOn: { label, text: "(?-i)\\s*Go\\s*" } }, label, ...(message === undefined ? {} : { message }) },
			hierarchy
		);

	it("says nothing when there is no report, or no command failed", () => {
		expect(flowFailure("iphone", shotJob(), path.join(dir, "missing"), 10_000)).toBeUndefined();
		const folder = fs.mkdtempSync(path.join(dir, "ok-"));
		fs.writeFileSync(
			path.join(folder, "commands.json"),
			JSON.stringify([{ command: { launchApp: { label: "-1:open" } }, metadata: { status: "COMPLETED" } }])
		);
		expect(flowFailure("iphone", shotJob(), folder, 10_000)).toBeUndefined();
	});

	it("names the address that failed to open, for a shot", () => {
		const folder = report({ command: { launchApp: { label: "-1:open" } }, label: "-1:open", message: "no such app" });
		const problem = flowFailure("iphone", shotJob([], "top"), folder, 10_000);
		expect(problem?.message).toBe('iphone/light/home, open: cannot open "top"');
		expect(problem).toMatchObject({ exitCode: 1 });
	});

	it("names the step that failed to open, for a journey", () => {
		const folder = report({ command: { openLink: { label: "-1:open" } }, label: "-1:open" });
		expect(flowFailure("iphone", journeyJob([], "top"), folder, 10_000)?.message).toBe(
			'iphone/light/tour, step 1 (open): cannot open "top"'
		);
	});

	it("names a later open step by its own address", () => {
		const folder = report({ command: { openLink: { label: "0:open" } }, label: "0:open" });
		expect(flowFailure("iphone", shotJob([{ open: "myapp://x" }]), folder, 10_000)?.message).toBe(
			'iphone/light/home, step 1 (open): cannot open "myapp://x"'
		);
	});

	it("says a scroll to a target found nothing, with the scroll's own step number", () => {
		const folder = tapGo("0:find");
		expect(flowFailure("iphone", shotJob([{ scroll: { to: { text: "Footer" } } }]), folder, 10_000)?.message).toBe(
			'iphone/light/home, step 1 (scroll): no element with text "Footer" within 10000 ms'
		);
	});

	it("says nothing was focused when typing has no field to go to", () => {
		const folder = report({ command: { inputText: { label: "0:typed" } }, label: "0:typed" });
		expect(flowFailure("iphone", shotJob([{ type: { text: "Ada" } }]), folder, 10_000)?.message).toBe(
			"iphone/light/home, step 1 (type): nothing is focused to type into"
		);
	});

	it("asks for nth when a target matches more than one element, and says at least two", () => {
		const two = {
			children: [{ attributes: { bounds: "[0,0][1,1]", text: "Go" } }, { attributes: { bounds: "[2,2][3,3]", text: "Go" } }],
		};
		expect(flowFailure("iphone", shotJob([{ tap: { text: "Go" } }]), tapGo("0:unique", undefined, two), 10_000)?.message).toBe(
			'iphone/light/home, step 1 (tap): 2 elements have text "Go"; add nth'
		);
		expect(flowFailure("iphone", shotJob([{ tap: { text: "Go" } }]), tapGo("0:unique"), 10_000)?.message).toBe(
			'iphone/light/home, step 1 (tap): 2 elements have text "Go"; add nth'
		);
	});

	it("says how many elements there are when nth is past them", () => {
		const one = { children: [{ attributes: { bounds: "[0,0][1,1]", text: "Go" } }] };
		expect(flowFailure("iphone", shotJob([{ tap: { text: "Go", nth: 2 } }]), tapGo("0:find", "nope", one), 10_000)?.message).toBe(
			'iphone/light/home, step 1 (tap): only 1 elements have text "Go", so nth 2 does not exist'
		);
	});

	it("says no element was found within the step's time, or the wait's own time", () => {
		expect(flowFailure("iphone", shotJob([{ tap: { text: "Go" } }]), tapGo("0:find"), 10_000)?.message).toBe(
			'iphone/light/home, step 1 (tap): no element with text "Go" within 10000 ms'
		);
		const waiting = report({ command: { extendedWaitUntil: { label: "0:find" } }, label: "0:find" });
		expect(flowFailure("iphone", shotJob([{ waitFor: { id: "ready", timeoutMs: 2500 } }]), waiting, 10_000)?.message).toBe(
			'iphone/light/home, step 1 (waitFor): no element with id "ready" within 2500 ms'
		);
	});

	it("gives Maestro's own message when the command is not a find, a type or an open", () => {
		const folder = report({ command: { tapOn: { label: "0:act" } }, label: "0:act", message: "Tap failed" });
		expect(flowFailure("iphone", shotJob([{ tap: { text: "Go" } }]), folder, 10_000)?.message).toBe(
			"iphone/light/home, step 1 (tap): Tap failed"
		);
	});

	it("gives a default message when Maestro gives none", () => {
		const folder = report({ command: { pressKey: { label: "0:act" } }, label: "0:act" });
		expect(flowFailure("iphone", shotJob([{ press: "enter" }]), folder, 10_000)?.message).toBe(
			"iphone/light/home, step 1 (press): Maestro could not run a command"
		);
	});

	it("gives the job's own message when the failed command is past its steps", () => {
		const folder = report({ command: { takeScreenshot: { label: "9:act" } }, label: "9:act", message: "no picture" });
		expect(flowFailure("iphone", shotJob([{ press: "enter" }]), folder, 10_000)?.message).toBe("iphone/light/home: no picture");
	});
});

describe("runMaestroDevice", () => {
	it("runs each shot as a flow and copies its picture into the captures folder", async () => {
		const fake = maestro();
		const result = await run({ fake, jobs: [shot("home", "light"), shot("home", "dark")] });
		expect(fake.flows).toHaveLength(2);
		expect(fs.readFileSync(path.join(dir, "captures", "iphone", "home.png"), "utf8")).toBe("PICTURE shot");
		expect(fs.readFileSync(path.join(dir, "captures", "iphone", "dark", "home.png"), "utf8")).toBe("PICTURE shot");
		expect(result.shots).toEqual([
			expect.objectContaining({ device: "iphone", name: "home", takenAt: expect.any(String), theme: "light" }),
			expect.objectContaining({ device: "iphone", name: "home", takenAt: expect.any(String), theme: "dark" }),
		]);
		expect(result.recordings).toEqual([]);
	});

	it("gives each flow the app ID, and only the first flow installs Maestro's driver", async () => {
		const fake = maestro();
		await run({ fake, jobs: [shot("home"), shot("about")] });
		expect(fake.flows[0]?.text.startsWith(`appId: "${APP_ID}"`)).toBe(true);
		expect(fake.calls[0]?.args).not.toContain("--no-reinstall-driver");
		expect(fake.calls[1]?.args).toContain("--no-reinstall-driver");
		expect(fake.calls[0]?.args).toEqual(expect.arrayContaining(["--device", UDID, "test"]));
	});

	it("sets each job's theme, puts the simulator's own theme back, and sets the status bar for the run", async () => {
		const sim = simctl({ theme: "dark" });
		await run({ jobs: [shot("home", "light"), shot("home", "dark")], sim });
		const themes = sim.calls.filter((args) => args[2] === "ui" && args.length === 6).map((args) => args[5]);
		expect(themes).toEqual(["light", "dark", "dark"]);
		expect(sim.calls).toContainEqual([
			"xcrun",
			"simctl",
			"status_bar",
			UDID,
			"override",
			"--time",
			"9:41",
			"--batteryState",
			"charged",
			"--batteryLevel",
			"100",
		]);
		expect(sim.calls).toContainEqual(["xcrun", "simctl", "install", UDID, "/apps/Demo.app"]);
		const last = sim.calls.filter((args) => args[2] === "status_bar" || args[2] === "terminate");
		expect(last.slice(-2)).toEqual([
			["xcrun", "simctl", "terminate", UDID, APP_ID],
			["xcrun", "simctl", "status_bar", UDID, "clear"],
		]);
	});

	it("takes the screen size in points from the picture, dividing by the simulator's scale", async () => {
		const phone = maestro();
		await run({ fake: phone, jobs: [shot("home", "light", [{ scroll: { by: 400 } }])] });
		expect(phone.flows[0]?.commands).toContainEqual({ swipe: { duration: 500, end: "197,226", label: "0:act", start: "197,626" } });

		const tablet = maestro();
		await run({
			deviceConfig: deviceConfig("ipad"),
			fake: tablet,
			jobs: [shot("home", "light", [{ scroll: { by: 400 } }])],
			sim: simctl({ picture: [2048, 2732] }),
			target: { family: "ipad", kind: "ios-simulator", name: "iPad", udid: UDID },
		});
		expect(tablet.flows[0]?.commands).toContainEqual({
			swipe: { duration: 500, end: "512,483", label: "0:act", start: "512,883" },
		});
	});

	it("films only a journey: the recorder starts and ends around its steps, and its recording is kept", async () => {
		const fake = maestro();
		const result = await run({ fake, jobs: [shot("home")], journeys: [tour()] });
		expect(recorder.start).toHaveBeenCalledTimes(1);
		expect(recorder.start).toHaveBeenCalledWith(path.join(dir, "raw", "iphone-j1.mp4"));
		expect(recorder.end).toHaveBeenCalledWith("iphone/light/tour");
		expect(result.recordings).toEqual([
			{ job: expect.objectContaining({ name: "tour" }), recording: { file: "iphone/light/tour.mp4", seconds: 2, startSeconds: 0 } },
		]);
		expect(fake.flows[0]?.text).not.toContain("/film/");
		expect(fake.flows[1]?.text).toContain("/film/start");
		expect(fake.flows[1]?.text).toContain("/film/end");
		expect(result.shots).toHaveLength(1);
	});

	it("says why a journey's video is missing when filming never ends", async () => {
		const fake = maestro({ skipUrl: "/film/end" });
		await expect(run({ fake, jobs: [], journeys: [tour()] })).rejects.toThrow("iphone/light/tour: maestro made no video");
		expect(recorder.stop).toHaveBeenCalled();
	});

	it("reports a recording that could not be made, with the recorder's words", async () => {
		recorder.end.mockRejectedValue(new Error("iphone/light/tour: the recorder started too late; run it again"));
		await expect(run({ jobs: [], journeys: [tour()] })).rejects.toThrow("the recorder started too late; run it again");
	});

	it("names the step that failed, from Maestro's report", async () => {
		const fake = maestro({ code: 1, failLabel: "0:find", failMessage: "Element not found" });
		await expect(run({ fake, jobs: [shot("home", "light", [{ tap: { text: "Go" } }])] })).rejects.toThrow(
			'iphone/light/home, step 1 (tap): no element with text "Go" within 10000 ms'
		);
	});

	it("gives Maestro's last line when a failed flow has no report", async () => {
		const logs: string[] = [];
		const fake = maestro({ code: 1, lines: ["Something went wrong", "Final line"], noReport: true });
		await expect(run({ fake, jobs: [shot("home")], log: (line: string) => logs.push(line) })).rejects.toThrow(
			"iphone/light/home: maestro failed: Final line"
		);
		expect(logs).toEqual(["Something went wrong", "Final line"]);
	});

	it("says when a shot has no picture", async () => {
		await expect(run({ fake: maestro({ noPicture: true }), jobs: [shot("home")] })).rejects.toThrow(
			"iphone/light/home: maestro made no picture"
		);
	});

	it("says when a flow runs past timeouts.overall", async () => {
		await expect(run({ fake: maestro({ timedOut: true }), jobs: [shot("home")] })).rejects.toThrow(
			"iphone: not finished within 60000 ms (timeouts.overall)"
		);
	});

	it("says why Maestro could not start", async () => {
		await expect(run({ fake: maestro({ spawnError: new Error("spawn maestro ENOENT") }), jobs: [shot("home")] })).rejects.toThrow(
			"iphone: spawn maestro ENOENT"
		);
	});

	it("answers a flow's wait calls from the server, so the wait really happens", async () => {
		const fake = maestro({ waits: true });
		const started = Date.now();
		await run({ fake, jobs: [shot("home")] });
		// The settle time before the first step is 1000 ms (SETTLE_MS).
		expect(Date.now() - started).toBeGreaterThanOrEqual(900);
	});

	it("stops the run when it is aborted while a flow is going", async () => {
		const controller = new AbortController();
		const fake = maestro({ abort: controller });
		await expect(run({ fake, jobs: [shot("home")], signal: controller.signal })).rejects.toThrow("capture stopped");
		expect(fake.calls).toHaveLength(1);
	});

	it("starts nothing when the run is already aborted", async () => {
		const controller = new AbortController();
		controller.abort();
		const fake = maestro();
		await expect(run({ fake, jobs: [shot("home")], signal: controller.signal })).rejects.toThrow("capture stopped");
		expect(fake.calls).toEqual([]);
	});

	it("stops at a failed simctl command, and still puts the simulator back", async () => {
		const sim = simctl({ failInstall: true, theme: "dark" });
		await expect(run({ jobs: [shot("home")], sim })).rejects.toThrow("xcrun simctl install failed: boom");
		expect(sim.calls).toContainEqual(["xcrun", "simctl", "terminate", UDID, APP_ID]);
		expect(sim.calls).toContainEqual(["xcrun", "simctl", "status_bar", UDID, "clear"]);
		expect(sim.calls.at(-1)).toEqual(["xcrun", "simctl", "ui", UDID, "appearance", "dark"]);
	});

	it("reports a setting that could not be put back, with the command to run by hand", async () => {
		const problems: string[] = [];
		await run({
			jobs: [shot("home")],
			onCleanupProblem: (message: string) => problems.push(message),
			sim: simctl({ cleanupFails: true }),
		});
		expect(problems).toEqual([`Could not restore iPhone 17; run: xcrun simctl status_bar ${UDID} clear`]);
	});

	it("stops when the screen cannot be read", async () => {
		await expect(run({ jobs: [shot("home")], sim: simctl({ failScreen: true }) })).rejects.toThrow(
			"Could not read the screen of iPhone 17: no screen"
		);
	});
});

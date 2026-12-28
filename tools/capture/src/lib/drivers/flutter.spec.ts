import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ShotJobPlan } from "../checks.ts";
import { planShotJobs } from "../checks.ts";
import type { CaptureConfig, DeviceConfig } from "../config/index.ts";
import { loadConfig } from "../config/index.ts";
import type { ProgramResult, ProgramRunner } from "../devices/program.ts";
import { planJourneyJobs } from "../video/journeys.ts";
import type { FlutterDeviceOptions } from "./flutter.ts";
import { runFlutterDevice } from "./flutter.ts";
import { oldPlanScreens } from "./flutter-old.ts";
import type { FlutterTarget } from "./flutter-targets.ts";
import { preflightFlutter, resolveFlutterTarget } from "./flutter-targets.ts";

/**
 * A stand-in for `flutter`: a shell wrapper around a Node script. It records its arguments in the app folder, then
 * behaves as the harness would. STUB_MODE selects `ok`, `error` (a protocol error), or `banner` (Flutter's exception
 * banner, then silence). It writes the pictures only when the plan says the harness takes them (`shotBy: harness`).
 */
const STUB = `
import fs from "node:fs";
import path from "node:path";
const args = process.argv.slice(2);
if (args.includes("--config-only")) {
  fs.appendFileSync(path.join(process.cwd(), "resets.log"), args.join(" ") + "\\n");
  process.exit(0);
}
const define = (name) => args.find((arg) => arg.startsWith(\`--dart-define=\${name}=\`))?.slice(\`--dart-define=\${name}=\`.length);
const target = args.find((arg) => arg.startsWith("--target="))?.slice("--target=".length) ?? "";
fs.writeFileSync(path.join(process.cwd(), "drive-record.json"), JSON.stringify({ args, captureDir: process.env.CAPTURE_DIR, device: args[args.indexOf("-d") + 1], target }));
const emit = (run, event) => process.stdout.write("flutter: CAPTURE " + JSON.stringify({ run, ...event }) + "\\n");
const write = (file) => { fs.mkdirSync(path.dirname(path.join(process.env.CAPTURE_DIR, file)), { recursive: true }); fs.writeFileSync(path.join(process.env.CAPTURE_DIR, file), "png"); };
const mode = process.env.STUB_MODE ?? "ok";
if (mode === "banner") {
  process.stdout.write("EXCEPTION CAUGHT BY FLUTTER TEST FRAMEWORK\\n");
  setInterval(() => {}, 1000);
} else if (target.endsWith("capture_harness_test.dart")) {
  const plan = JSON.parse(define("CAPTURE_PLAN"));
  if (mode === "error") {
    emit(plan.run, { code: "target-not-found", job: plan.jobs[0].id, message: 'no element with id "nav" within 10000 ms', step: 0, type: "error" });
    process.exit(1);
  }
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  for (const job of plan.jobs) {
    if (job.type === "journey") {
      emit(plan.run, { job: job.id, type: "journey-start" });
      await pause(1500);
      emit(plan.run, { job: job.id, type: "journey-end" });
      await pause(200);
      continue;
    }
    if (plan.shotBy === "harness") write(job.file);
    emit(plan.run, { job: job.id, type: "shot" });
  }
  emit(plan.run, { jobs: plan.jobs.length, type: "done" });
} else {
  for (const screen of JSON.parse(define("CAPTURE_PLAN"))) {
    write(screen.name + ".png");
    write("dark/" + screen.name + ".png");
  }
}
`;

let tempRoot = "";
let stubCommand = "";

beforeAll(() => {
	tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "capture-flutter-"));
	const stubDir = path.join(tempRoot, "stub");
	fs.mkdirSync(stubDir);
	fs.writeFileSync(path.join(stubDir, "stub.mjs"), STUB);
	stubCommand = path.join(stubDir, "flutter");
	fs.writeFileSync(stubCommand, `#!/bin/sh\nexec "${process.execPath}" "${path.join(stubDir, "stub.mjs")}" "$@"\n`, {
		mode: 0o755,
	});
});

afterEach(() => {
	delete process.env.STUB_MODE;
});

afterAll(() => {
	fs.rmSync(tempRoot, { force: true, recursive: true });
});

const yamlFor = (device: string, kind: string, steps = "[]"): string => `version: 1
app: demo
driver: flutter
demo:
  method: fakes
  wipesAppData: false
devices:
  ${device}:
    kind: ${kind}
screens:
  - name: home
    open: /
    steps: ${steps}
`;

const IPHONE_YAML = yamlFor("iphone", "ios-simulator");

/** A fresh app folder with a capture.yaml and the given harness files. */
const appWith = (files: readonly string[], yaml = IPHONE_YAML): string => {
	const dir = fs.mkdtempSync(path.join(tempRoot, "app-"));
	fs.writeFileSync(path.join(dir, "capture.yaml"), yaml);
	for (const file of files) {
		fs.mkdirSync(path.join(dir, path.dirname(file)), { recursive: true });
		fs.writeFileSync(path.join(dir, file), "// test");
	}
	return dir;
};

const HARNESS = "integration_test/capture_harness_test.dart";
const OLD = "integration_test/capture_test.dart";
const SIMULATOR: FlutterTarget = { kind: "ios-simulator", name: "iPhone 16 Plus", udid: "UDID-16" };

const load = (dir: string): CaptureConfig => loadConfig(path.join(dir, "capture.yaml"), dir, "capture.yaml");

const jobsFor = (config: CaptureConfig, device: string): ShotJobPlan[] =>
	planShotJobs(config.screens, config.devices, config.themes, { devices: [device] });

const recordOf = (dir: string): { args: string[]; captureDir: string; device: string; target: string } =>
	JSON.parse(fs.readFileSync(path.join(dir, "drive-record.json"), "utf8"));

type PlanArg = { holdMs: number; jobs: Array<{ file: string; id: string }>; outDir: string; shotBy: string };

const planOf = (args: readonly string[]): PlanArg => {
	const define = args.find((arg) => arg.startsWith("--dart-define=CAPTURE_PLAN="));
	return JSON.parse(define?.slice("--dart-define=CAPTURE_PLAN=".length) ?? "{}") as PlanArg;
};

/** Runs one device of the app in `dir`, with the stand-in flutter and the iPhone target unless told otherwise. */
const runDevice = (dir: string, overrides: Partial<FlutterDeviceOptions> = {}) => {
	const config = load(dir);
	const device = Object.keys(config.devices)[0] ?? "iphone";
	return runFlutterDevice({
		app: "demo",
		appRoot: dir,
		capturesDir: path.join(dir, "captures"),
		command: stubCommand,
		config,
		device,
		deviceConfig: config.devices[device] as DeviceConfig,
		filtered: false,
		jobs: jobsFor(config, device),
		run: "abcd1234",
		target: SIMULATOR,
		...overrides,
	});
};

describe("runFlutterDevice with a journey", () => {
	it("records the simulator between journey-start and journey-end", async () => {
		const journey = `journeys:
  - name: tour
    steps: [ { open: / }, { wait: 1000 } ]
    outputs: [ { device: iphone, profile: web-clip, theme: light } ]
`;
		const dir = appWith([HARNESS], `${IPHONE_YAML}${journey}`);
		const simctl = path.join(dir, "simctl");
		fs.writeFileSync(
			simctl,
			`#!${process.execPath}\nprocess.stderr.write("Recording started\\n");process.on("SIGINT",()=>process.exit(0));setInterval(()=>{},1000);\n`,
			{ mode: 0o755 }
		);
		const config = load(dir);

		const result = await runDevice(dir, {
			filmLeadMs: 1000,
			journeys: planJourneyJobs(config.journeys, config.devices, {}),
			rawDir: path.join(dir, "raw"),
			recorderCommand: simctl,
		});

		expect(result.recordings?.map(({ job, recording }) => [job.name, path.basename(recording.file)])).toEqual([
			["tour", "iphone-j1.mp4"],
		]);
		expect(result.recordings?.[0]?.recording.seconds).toBeGreaterThan(0);
	});
});

describe("runFlutterDevice with the new harness", () => {
	it("drives the device with the plan, the app's defines and CAPTURE_DIR, and writes both themes", async () => {
		const dir = appWith([HARNESS]);
		const result = await runDevice(dir);

		const record = recordOf(dir);
		expect(record.device).toBe("UDID-16");
		expect(record.target).toBe("integration_test/capture_harness_test.dart");
		expect(record.args).toContain("--driver=test_driver/integration_test.dart");
		expect(record.args).toContain("--dart-define=DEMO=true");
		expect(record.captureDir).toBe(path.join(dir, "captures", "iphone"));
		const plan = planOf(record.args);
		expect(plan.shotBy).toBe("harness");
		expect(plan.holdMs).toBe(0);
		expect(plan.jobs.map((job) => job.file)).toEqual(["home.png", "dark/home.png"]);

		expect(result.protocol).toBe(1);
		expect(result.shots.map((shot) => [shot.theme, shot.file, shot.shotBy])).toEqual([
			["light", "iphone/home.png", "harness"],
			["dark", "iphone/dark/home.png", "harness"],
		]);
		expect(result.shots.every((shot) => shot.takenAt !== undefined)).toBe(true);
		expect(fs.existsSync(path.join(dir, "captures", "iphone", "dark", "home.png"))).toBe(true);
	});

	it("names the protocol error with the device, theme, screen and the failing step", async () => {
		const dir = appWith([HARNESS], yamlFor("iphone", "ios-simulator", "[{ tap: { id: nav } }]"));
		process.env.STUB_MODE = "error";
		await expect(runDevice(dir)).rejects.toThrow('iphone/light/home, step 1 (tap): no element with id "nav" within 10000 ms');
	});

	it("fails with the Flutter banner message when the test throws and never reports", async () => {
		const dir = appWith([HARNESS]);
		process.env.STUB_MODE = "banner";
		await expect(runDevice(dir)).rejects.toThrow("iphone: the Flutter test failed; see the output above");
	}, 20_000);

	it("names the missing harness when the app has neither harness", async () => {
		const dir = appWith([]);
		await expect(runDevice(dir)).rejects.toThrow(
			"iphone: no capture harness: add integration_test/capture_harness_test.dart (the mobile-app generator writes it)"
		);
	});
});

describe("runFlutterDevice with the old harness", () => {
	it("sends the 1.3.0 plan, reports protocol 0 and screenshots only", async () => {
		const dir = appWith([OLD]);
		const logged: string[] = [];
		const result = await runDevice(dir, { log: (line) => logged.push(line) });

		const record = recordOf(dir);
		expect(record.target).toBe("integration_test/capture_test.dart");
		const define = record.args.find((arg) => arg.startsWith("--dart-define=CAPTURE_PLAN="));
		expect(JSON.parse(define?.slice("--dart-define=CAPTURE_PLAN=".length) ?? "null")).toEqual([
			{ name: "home", route: "/", waitMs: 2000 },
		]);
		expect(logged).toContain('This app has the old capture harness: screenshots only. See "Upgrade" in the README.');
		expect(result.protocol).toBe(0);
		expect(result.shots.map((shot) => shot.file)).toEqual(["iphone/home.png", "iphone/dark/home.png"]);
		expect(fs.existsSync(path.join(dir, "captures", "iphone", "dark", "home.png"))).toBe(true);
	});

	it("refuses a filtered run before the app starts", async () => {
		const dir = appWith([OLD]);
		await expect(runDevice(dir, { filtered: true })).rejects.toThrow("iphone: the old capture harness cannot do this; upgrade it");
		expect(fs.existsSync(path.join(dir, "drive-record.json"))).toBe(false);
	});

	it("refuses a screen with a step that is not a do", () => {
		const config = load(appWith([OLD], yamlFor("iphone", "ios-simulator", "[{ wait: 100 }]")));
		expect(() => oldPlanScreens("iphone", jobsFor(config, "iphone"), config.themes)).toThrow(
			"iphone: the old capture harness cannot do this; upgrade it"
		);
	});

	it("keeps one do as the action of its screen", () => {
		const config = load(appWith([OLD], yamlFor("iphone", "ios-simulator", "[{ do: openSheet }]")));
		expect(oldPlanScreens("iphone", jobsFor(config, "iphone"), config.themes)).toEqual([
			{ action: "openSheet", name: "home", route: "/", waitMs: 2000 },
		]);
	});

	it("refuses a run with only one theme", () => {
		const config = load(appWith([OLD]));
		expect(() => oldPlanScreens("iphone", jobsFor(config, "iphone"), ["light"])).toThrow(
			"iphone: the old capture harness cannot do this; upgrade it"
		);
	});
});

describe("the Mac window", () => {
	const MAC_YAML = yamlFor("macos", "mac-window");

	it("resizes the window once, grabs each shot into its file, and sends the host plan", async () => {
		const dir = appWith([HARNESS], MAC_YAML);
		const calls: string[] = [];
		const sizes: string[] = [];
		const programs: ProgramRunner = (command, args) => {
			calls.push(command);
			if (command === "osascript" && args[1] === "AppleScript" && args[3]?.includes("set size")) {
				sizes.push(args[3] ?? "");
			}
			if (command === "screencapture") {
				fs.writeFileSync(args.at(-1) ?? "", "png");
			}
			const stdout = command === "osascript" && args[1] === "JavaScript" ? "77\n" : "";
			const result: ProgramResult = { status: 0, stderr: "", stdout };
			return result;
		};
		const result = await runDevice(dir, {
			device: "macos",
			deviceConfig: { kind: "mac-window", size: [1440, 900], scale: 2 },
			programs,
			target: { kind: "mac-window", processName: "Demo" },
		});

		expect(calls.filter((command) => command === "screencapture")).toHaveLength(2);
		expect(sizes).toHaveLength(1);
		expect(sizes[0]).toContain("set size of window 1 to {1440, 900}");
		expect(recordOf(dir).device).toBe("macos");
		expect(planOf(recordOf(dir).args)).toMatchObject({ holdMs: 6000, shotBy: "host" });
		expect(result.shots.map((shot) => shot.shotBy)).toEqual(["host", "host"]);
		expect(fs.existsSync(path.join(dir, "captures", "macos", "home.png"))).toBe(true);
		expect(fs.existsSync(path.join(dir, "captures", "macos", "dark", "home.png"))).toBe(true);
	}, 20_000);

	it("fails the run when the window is missing", async () => {
		const dir = appWith([HARNESS], MAC_YAML);
		const programs: ProgramRunner = () => ({ status: 0, stderr: "", stdout: "" });
		await expect(
			runDevice(dir, {
				device: "macos",
				deviceConfig: { kind: "mac-window", size: [1440, 900] },
				programs,
				target: { kind: "mac-window", processName: "Demo" },
			})
		).rejects.toThrow('macos/light/home: no "Demo" window to capture');
	}, 20_000);
});

describe("resolveFlutterTarget and preflightFlutter", () => {
	const simctl =
		(booted: Record<string, { name: string; udid: string }[]>): ProgramRunner =>
		(command, args) => {
			if (command === "flutter") {
				return { status: 0, stderr: "", stdout: "Flutter 3.47.7" };
			}
			return { status: 0, stderr: "", stdout: JSON.stringify({ devices: args[3] === "booted" ? booted : {} }) };
		};

	it("resolves an iPhone simulator by its family", () => {
		const run = simctl({ runtime: [{ name: "iPhone 16 Plus", udid: "UDID-16" }] });
		expect(resolveFlutterTarget("iphone", { kind: "ios-simulator", simulator: "iphone" }, "/app", run)).toEqual({
			kind: "ios-simulator",
			name: "iPhone 16 Plus",
			udid: "UDID-16",
		});
	});

	it("resolves the Mac window through the app's PRODUCT_NAME", () => {
		const dir = appWith([]);
		fs.mkdirSync(path.join(dir, "macos/Runner/Configs"), { recursive: true });
		fs.writeFileSync(path.join(dir, "macos/Runner/Configs/AppInfo.xcconfig"), "PRODUCT_NAME = Todo Mobile\n");
		expect(resolveFlutterTarget("macos", { kind: "mac-window" }, dir)).toEqual({ kind: "mac-window", processName: "Todo Mobile" });
	});

	it("names the missing PRODUCT_NAME, and a kind Flutter cannot capture", () => {
		const dir = appWith([]);
		expect(() => resolveFlutterTarget("macos", { kind: "mac-window" }, dir)).toThrow("No PRODUCT_NAME in");
		expect(() => resolveFlutterTarget("web", { kind: "offscreen", size: [1, 1] }, dir)).toThrow(
			'web: Flutter cannot capture kind "offscreen"'
		);
	});

	it("stops before any build when Flutter is not installed", () => {
		const run: ProgramRunner = () => ({ error: "spawn flutter ENOENT", status: null, stderr: "", stdout: "" });
		expect(() => preflightFlutter([], "/app", run)).toThrow("flutter is not installed. Install Flutter:");
	});

	it("refuses duo and duo-closed on one simulator", () => {
		const run = simctl({ runtime: [{ name: "iPhone Duo", udid: "DUO" }] });
		const devices = [
			{ device: "duo", deviceConfig: { kind: "ios-simulator", posture: "open", simulator: "duo" } as DeviceConfig },
			{ device: "duo-closed", deviceConfig: { kind: "ios-simulator", posture: "closed", simulator: "duo" } as DeviceConfig },
		];
		expect(() => preflightFlutter(devices, "/app", run)).toThrow(
			"duo and duo-closed use the same simulator. Fold or unfold it, then run them one at a time with --device."
		);
	});
});

describe("the Xcode settings after a run", () => {
	const resets = (dir: string): string => fs.readFileSync(path.join(dir, "resets.log"), "utf-8").trim();

	it("are written again without the demo defines", async () => {
		const dir = appWith(["integration_test/capture_harness_test.dart"]);
		await runDevice(dir);
		expect(resets(dir)).toBe("build ios --simulator --config-only --debug");
	});

	it("are written again when the run fails", async () => {
		process.env.STUB_MODE = "error";
		const dir = appWith(["integration_test/capture_harness_test.dart"]);
		await expect(runDevice(dir)).rejects.toThrow("no element with id");
		expect(resets(dir)).toBe("build ios --simulator --config-only --debug");
	});
});

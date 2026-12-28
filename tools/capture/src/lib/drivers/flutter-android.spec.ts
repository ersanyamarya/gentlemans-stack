import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ShotJobPlan } from "../checks.ts";
import { planShotJobs } from "../checks.ts";
import type { CaptureConfig, DeviceConfig } from "../config/index.ts";
import { loadConfig } from "../config/index.ts";
import type { ProgramResult, ProgramRunner } from "../devices/program.ts";
import type { FlutterDeviceOptions } from "./flutter.ts";
import { runFlutterDevice } from "./flutter.ts";
import type { FlutterTarget } from "./flutter-targets.ts";
import { flutterDeviceId, preflightFlutter, resolveFlutterTarget } from "./flutter-targets.ts";

/**
 * A stand-in for `flutter`: a shell wrapper around a Node script. It records its arguments and the device it was given,
 * then reports one shot per job. STUB_MODE `error` makes it report a protocol error and exit. A Xcode reset (`--config-only`)
 * is logged to resets.log, so a test can see that none ran.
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
fs.writeFileSync(path.join(process.cwd(), "drive-record.json"), JSON.stringify({ args, device: args[args.indexOf("-d") + 1] }));
const emit = (run, event) => process.stdout.write("flutter: CAPTURE " + JSON.stringify({ run, ...event }) + "\\n");
const plan = JSON.parse(define("CAPTURE_PLAN"));
if (process.env.STUB_MODE === "error") {
  emit(plan.run, { code: "target-not-found", job: plan.jobs[0].id, message: "no element", step: 0, type: "error" });
  process.exit(1);
}
for (const job of plan.jobs) {
  emit(plan.run, { job: job.id, type: "shot" });
}
emit(plan.run, { jobs: plan.jobs.length, type: "done" });
`;

const SERIAL = "emulator-5554";
const EMULATOR: FlutterTarget = { kind: "android-emulator", name: "Pixel_7", serial: SERIAL };
const HARNESS = "integration_test/capture_harness_test.dart";
const ok = (stdout = ""): ProgramResult => ({ status: 0, stderr: "", stdout });

let tempRoot = "";
let stubCommand = "";

beforeAll(() => {
	tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "capture-flutter-android-"));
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

const YAML = `version: 1
app: demo
driver: flutter
demo:
  method: fakes
  wipesAppData: false
devices:
  phone:
    kind: android-emulator
    emulator: Pixel_7
screens:
  - name: home
    open: /
    steps: []
`;

/** A fresh app folder with a capture.yaml and the harness file. */
const appWithHarness = (): string => {
	const dir = fs.mkdtempSync(path.join(tempRoot, "app-"));
	fs.writeFileSync(path.join(dir, "capture.yaml"), YAML);
	fs.mkdirSync(path.join(dir, path.dirname(HARNESS)), { recursive: true });
	fs.writeFileSync(path.join(dir, HARNESS), "// test");
	return dir;
};

/**
 * `adb` for one running emulator, which records every call. A screenshot pull writes a small PNG-like file, so the
 * host's picture can be checked. `phones` adds connected phone serials that must never be picked.
 */
const adb = (phones: string[] = []) => {
	const calls: string[][] = [];
	const programs: ProgramRunner = (command, args) => {
		calls.push([command, ...args]);
		if (command !== "adb") {
			throw new Error(`expected adb, got ${command}`);
		}
		if (args[0] === "devices") {
			return ok(["List of devices attached", `${SERIAL}\tdevice`, ...phones.map((serial) => `${serial}\tdevice`), ""].join("\n"));
		}
		if (args.join(" ").endsWith("emu avd name")) {
			return ok("Pixel_7\nOK\n");
		}
		if (args.includes("pull")) {
			fs.writeFileSync(args.at(-1) ?? "", "png");
		}
		return ok("Physical density: 420\n");
	};
	return { calls, programs };
};

const load = (dir: string): CaptureConfig => loadConfig(path.join(dir, "capture.yaml"), dir, "capture.yaml");

const recordOf = (dir: string): { args: string[]; device: string } =>
	JSON.parse(fs.readFileSync(path.join(dir, "drive-record.json"), "utf8"));

type PlanArg = { shotBy: string };
const planOf = (args: readonly string[]): PlanArg => {
	const define = args.find((arg) => arg.startsWith("--dart-define=CAPTURE_PLAN="));
	return JSON.parse(define?.slice("--dart-define=CAPTURE_PLAN=".length) ?? "{}") as PlanArg;
};

/** Runs the one Android device of the app in `dir`, with the stand-in flutter and the fake adb. */
const runDevice = (dir: string, programs: ProgramRunner, overrides: Partial<FlutterDeviceOptions> = {}) => {
	const config = load(dir);
	const deviceConfig = config.devices.phone as DeviceConfig;
	const jobs: ShotJobPlan[] = planShotJobs(config.screens, config.devices, config.themes, { devices: ["phone"] });
	return runFlutterDevice({
		app: "demo",
		appRoot: dir,
		capturesDir: path.join(dir, "captures"),
		command: stubCommand,
		config,
		device: "phone",
		deviceConfig,
		filtered: false,
		jobs,
		programs,
		run: "abcd1234",
		target: EMULATOR,
		...overrides,
	});
};

describe("the Android emulator as a Flutter target", () => {
	it("resolves the emulator the device means, and drives it by its serial", () => {
		const target = resolveFlutterTarget(
			"phone",
			{ emulator: "Pixel_7", kind: "android-emulator" } as DeviceConfig,
			"/app",
			adb().programs
		);
		expect(target).toEqual(EMULATOR);
		expect(flutterDeviceId(target)).toBe(SERIAL);
	});

	it("preflights every device before a build: the emulator is found, and a phone's serial is refused", () => {
		const devices = [{ device: "phone", deviceConfig: { emulator: "Pixel_7", kind: "android-emulator" } as DeviceConfig }];
		const withFlutter =
			(programs: ProgramRunner): ProgramRunner =>
			(command, args) =>
				command === "flutter" ? ok("Flutter 3.47.7") : programs(command, args);
		expect(preflightFlutter(devices, "/app", withFlutter(adb().programs)).get("phone")).toEqual(EMULATOR);

		const phoneSerial = [{ device: "phone", deviceConfig: { emulator: "R58M123", kind: "android-emulator" } as DeviceConfig }];
		expect(() => preflightFlutter(phoneSerial, "/app", withFlutter(adb(["R58M123"]).programs))).toThrow(
			'phone: "R58M123" is a physical device; capture supports emulators only'
		);
	});

	it("says no emulator runs, and how to start the named one, before any build", () => {
		const none: ProgramRunner = (command, args) => {
			if (command === "flutter") {
				return ok("Flutter 3.47.7");
			}
			return args[0] === "devices" ? ok("List of devices attached\n") : ok();
		};
		const devices = [{ device: "phone", deviceConfig: { emulator: "Pixel_7", kind: "android-emulator" } as DeviceConfig }];
		expect(() => preflightFlutter(devices, "/app", none)).toThrow(
			"phone: no Android emulator is running. Start one: emulator -avd Pixel_7"
		);
	});
});

describe("runFlutterDevice on Android", () => {
	const TIMEOUT = 20_000;

	it(
		"drives the emulator by its serial, takes each shot on the host, and never resets the Xcode files",
		async () => {
			const dir = appWithHarness();
			const fake = adb();
			const result = await runDevice(dir, fake.programs);
			expect(recordOf(dir).args).toEqual(expect.arrayContaining(["-d", SERIAL]));
			expect(recordOf(dir).device).toBe(SERIAL);
			expect(planOf(recordOf(dir).args).shotBy).toBe("host");
			expect(result.shots.map((shot) => shot.shotBy)).toEqual(["host", "host"]);
			expect(fake.calls.filter((call) => call.includes("screencap"))).toHaveLength(2);
			expect(fs.existsSync(path.join(dir, "captures", "phone", "home.png"))).toBe(true);
			expect(fs.existsSync(path.join(dir, "captures", "phone", "dark", "home.png"))).toBe(true);
			expect(fs.existsSync(path.join(dir, "resets.log"))).toBe(false);
		},
		TIMEOUT
	);

	it(
		"sets the demo status bar before the run and puts it back after it",
		async () => {
			const dir = appWithHarness();
			const fake = adb();
			await runDevice(dir, fake.programs);
			const set = fake.calls.findIndex((call) => call.includes("sysui_demo_allowed"));
			const back = fake.calls.findIndex((call) => call.includes("exit"));
			expect(set).toBeGreaterThanOrEqual(0);
			expect(back).toBeGreaterThan(set);
			expect(fake.calls[back]).toEqual([
				"adb",
				"-s",
				SERIAL,
				"shell",
				"am",
				"broadcast",
				"-a",
				"com.android.systemui.demo",
				"-e",
				"command",
				"exit",
			]);
		},
		TIMEOUT
	);

	it(
		"puts the status bar back when setting it up fails part way",
		async () => {
			const dir = appWithHarness();
			const fake = adb();
			const programs: ProgramRunner = (command, args) =>
				args.includes("clock") ? { status: 1, stderr: "no", stdout: "" } : fake.programs(command, args);
			await expect(runDevice(dir, programs)).rejects.toThrow("adb shell am failed: no");
			expect(fake.calls.some((call) => call.includes("exit"))).toBe(true);
		},
		TIMEOUT
	);

	it(
		"puts the status bar back and skips the Xcode reset when the run fails",
		async () => {
			process.env.STUB_MODE = "error";
			const dir = appWithHarness();
			const fake = adb();
			await expect(runDevice(dir, fake.programs)).rejects.toThrow();
			expect(fake.calls.some((call) => call.includes("exit"))).toBe(true);
			expect(fs.existsSync(path.join(dir, "resets.log"))).toBe(false);
		},
		TIMEOUT
	);
});

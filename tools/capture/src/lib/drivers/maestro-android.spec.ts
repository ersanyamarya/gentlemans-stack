import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ShotJobPlan } from "../checks.ts";
import type { CaptureConfig, DeviceConfig } from "../config/index.ts";
import type { ProgramResult, ProgramRunner } from "../devices/program.ts";
import type { JourneyJob, PlanStep, ShotJob } from "../protocol.ts";
import type { CommandExit, RunCommandOptions, startCommand } from "../run-command.ts";
import type { MaestroRunOptions, MaestroTarget } from "./maestro.ts";
import { countMatches, preflightMaestro, runMaestroDevice } from "./maestro.ts";
import { buildFlow } from "./maestro-flow.ts";
import { maestroPlatform } from "./maestro-platforms.ts";

const APP_ID = "com.sanyamarya.demo";
const SERIAL = "emulator-5554";
const EMULATOR: MaestroTarget = { kind: "android-emulator", name: "Pixel_7", serial: SERIAL };
const ok = (stdout = ""): ProgramResult => ({ status: 0, stderr: "", stdout });
const failed = (stderr: string): ProgramResult => ({ status: 1, stderr, stdout: "" });

let dir = "";

beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "maestro-android-"));
});

afterEach(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

const pngHeader = (file: string, width: number, height: number): void => {
	const header = Buffer.alloc(24);
	header.writeUInt32BE(width, 16);
	header.writeUInt32BE(height, 20);
	fs.writeFileSync(file, header);
};

/**
 * `adb` for one running emulator. `fail` lists words; any adb call with one of them fails with "boom". `theme` is the
 * night mode the device reports, `density` the physical density, and `phones` extra connected phone serials. A pull
 * writes a 1080 x 2400 picture.
 */
const emulator = (options: { density?: string; fail?: string[]; phones?: string[]; theme?: string } = {}) => {
	const calls: string[][] = [];
	const programs: ProgramRunner = (command, args) => {
		calls.push([command, ...args]);
		if (command !== "adb") {
			throw new Error(`expected adb, got ${command}`);
		}
		const text = args.join(" ");
		if (options.fail?.some((word) => text.includes(word)) === true) {
			return failed("boom");
		}
		if (args[0] === "devices") {
			const phones = (options.phones ?? []).map((serial) => `${serial}\tdevice\n`).join("");
			return ok(`List of devices attached\n${SERIAL}\tdevice\n${phones}`);
		}
		if (text.endsWith("emu avd name")) {
			return ok("Pixel_7\nOK\n");
		}
		if (text.endsWith("uimode night")) {
			return ok(`Night mode: ${options.theme ?? "no"}\n`);
		}
		if (text.includes("wm density")) {
			return ok(`Physical density: ${options.density ?? "420"}\n`);
		}
		if (args.includes("pull")) {
			pngHeader(args.at(-1) ?? "", 1080, 2400);
		}
		return ok();
	};
	return { calls, programs };
};

const adbCalls = (calls: string[][]): string[] => calls.map((call) => call.slice(3).join(" "));

/** A Maestro that finishes every flow at once: it writes the picture unless `code` is not 0. */
const maestro = (code = 0) => {
	const start = ((options: RunCommandOptions) => {
		const folder = options.cwd ?? "";
		if (code === 0) {
			const file = path.join(folder, "out", "flow", "takeScreenshot", "shot.png");
			fs.mkdirSync(path.dirname(file), { recursive: true });
			fs.writeFileSync(file, "PICTURE");
		}
		const done: Promise<CommandExit> = Promise.resolve({ code, signal: null, timedOut: false });
		return { done, stop: () => undefined };
	}) as unknown as typeof startCommand;
	return { start };
};

const config = (): CaptureConfig =>
	({
		demo: { appId: APP_ID, env: {}, wipesAppData: false },
		timeouts: { overall: 60_000, startup: 5000, step: 10_000 },
	}) as unknown as CaptureConfig;

const shot = (name: string, theme: "dark" | "light"): ShotJobPlan =>
	({
		device: "phone",
		deviceConfig: { kind: "android-emulator", emulator: "Pixel_7" },
		file: `${name}.png`,
		name,
		screen: { devices: ["phone"], name, open: "/", sameAs: [], sameInThemes: false, steps: [], themes: [theme], waitMs: 0 },
		theme,
	}) as unknown as ShotJobPlan;

describe("the Android platform", () => {
	it("stops the app, leaves the demo status bar and puts the theme back, in that order", () => {
		const { calls, programs } = emulator();
		maestroPlatform(EMULATOR, programs).restore(APP_ID, "yes", () => undefined);
		expect(adbCalls(calls)).toEqual([
			`shell am force-stop ${APP_ID}`,
			"shell am broadcast -a com.android.systemui.demo -e command exit",
			"shell cmd uimode night yes",
		]);
	});

	it("reports each part that fails, names the emulator, and still tries the rest", () => {
		const problems: string[] = [];
		const { programs } = emulator({ fail: ["force-stop", "broadcast", "uimode night yes"] });
		maestroPlatform(EMULATOR, programs).restore(APP_ID, "yes", (message) => problems.push(message));
		expect(problems).toEqual([
			"Could not restore the app of Pixel_7: adb shell am failed: boom",
			"Could not restore the status bar of Pixel_7: adb shell am failed: boom",
			"Could not restore the theme of Pixel_7: adb shell cmd failed: boom",
		]);
	});

	it("says adb's own error when adb cannot run at all", () => {
		const problems: string[] = [];
		const run: ProgramRunner = () => ({ error: "spawn adb ENOENT", status: null, stderr: "", stdout: "" });
		maestroPlatform(EMULATOR, run).restore(APP_ID, "no", (message) => problems.push(message));
		expect(problems).toHaveLength(3);
		expect(problems[0]).toBe("Could not restore the app of Pixel_7: adb shell am failed: spawn adb ENOENT");
	});

	it("reads the screen in pixels, with the pixels per dp that the override density gives", () => {
		const { programs } = emulator({ density: "420" });
		const screen = maestroPlatform(EMULATOR, programs).screen(path.join(dir, "temp", "screen.png"));
		expect(screen).toEqual({ height: 2400, unit: 2.625, width: 1080 });
	});

	it("reads night mode as the platform's theme, and sets dark as yes and light as no", () => {
		const { calls, programs } = emulator({ theme: "yes" });
		const platform = maestroPlatform(EMULATOR, programs);
		expect(platform.readTheme()).toBe("yes");
		platform.setTheme("dark");
		platform.setTheme("light");
		expect(adbCalls(calls)).toEqual(["shell cmd uimode night", "shell cmd uimode night yes", "shell cmd uimode night no"]);
	});
});

describe("preflightMaestro on Android", () => {
	const app = (appFile: string): CaptureConfig =>
		({
			journeys: [],
			maestro: { appFile },
			screens: [{ name: "home", open: "/", steps: [] }],
		}) as unknown as CaptureConfig;
	const withMaestro =
		(programs: ProgramRunner): ProgramRunner =>
		(command, args) =>
			command === "maestro" ? ok("1.40.0\n") : programs(command, args);
	const phone = (emulatorName: string) => ({
		device: "phone",
		deviceConfig: { kind: "android-emulator", emulator: emulatorName } as unknown as DeviceConfig,
	});

	it("finds the emulator each device means, when the app is an APK", () => {
		const { programs } = emulator();
		const targets = preflightMaestro(app("build/app.apk"), [phone("Pixel_7")], withMaestro(programs));
		expect(targets.get("phone")).toEqual(EMULATOR);
	});

	it("refuses an APK for an iOS simulator, and says what the file can be installed on", () => {
		const ios = { device: "phone", deviceConfig: { kind: "ios-simulator", simulator: "iphone" } as unknown as DeviceConfig };
		expect(() => preflightMaestro(app("build/app.apk"), [ios], withMaestro(emulator().programs))).toThrow(
			'phone: maestro.appFile "build/app.apk" cannot be installed on an ios-simulator'
		);
	});

	it("refuses an app bundle for an Android emulator", () => {
		expect(() => preflightMaestro(app("build/Demo.app"), [phone("Pixel_7")], withMaestro(emulator().programs))).toThrow(
			'phone: maestro.appFile "build/Demo.app" cannot be installed on an android-emulator'
		);
	});

	it("refuses a phone's serial as the emulator, and never picks it", () => {
		const connected = emulator({ phones: ["R58M123"] });
		expect(() => preflightMaestro(app("build/app.apk"), [phone("R58M123")], withMaestro(connected.programs))).toThrow(
			'phone: "R58M123" is a physical device; capture supports emulators only'
		);
	});
});

describe("runMaestroDevice on Android", () => {
	const run = (options: { emu: ReturnType<typeof emulator>; fake?: ReturnType<typeof maestro>; jobs?: ShotJobPlan[] }) =>
		runMaestroDevice({
			appPath: "/apps/demo.apk",
			capturesDir: path.join(dir, "captures"),
			config: config(),
			device: "phone",
			deviceConfig: { kind: "android-emulator", emulator: "Pixel_7" } as unknown as DeviceConfig,
			jobs: options.jobs ?? [shot("home", "light"), shot("home", "dark")],
			onCleanupProblem: () => undefined,
			programs: options.emu.programs,
			rawDir: path.join(dir, "raw"),
			start: (options.fake ?? maestro()).start,
			target: EMULATOR,
			tempDir: path.join(dir, "temp"),
		} as MaestroRunOptions);

	it("does everything through adb on the serial, and copies each picture into captures/phone", async () => {
		const emu = emulator({ theme: "yes" });
		await run({ emu });
		expect(emu.calls.every((call) => call[0] === "adb")).toBe(true);
		expect(emu.calls).toContainEqual(["adb", "-s", SERIAL, "install", "-r", "-t", "/apps/demo.apk"]);
		expect(emu.calls).toContainEqual(["adb", "-s", SERIAL, "shell", "settings", "put", "global", "sysui_demo_allowed", "1"]);
		expect(fs.readFileSync(path.join(dir, "captures", "phone", "home.png"), "utf8")).toBe("PICTURE");
		expect(fs.readFileSync(path.join(dir, "captures", "phone", "dark", "home.png"), "utf8")).toBe("PICTURE");
	});

	it("sets each job's theme, then puts the emulator's own theme back", async () => {
		const emu = emulator({ theme: "yes" });
		await run({ emu });
		// Night mode is set by a call with the mode last; the read has no mode.
		const modes = emu.calls.filter((call) => call.length === 8 && call.includes("uimode")).map((call) => call.at(-1));
		expect(modes).toEqual(["no", "yes", "yes"]);
	});

	it("stops the app and puts the status bar back when a flow fails", async () => {
		const emu = emulator();
		await expect(run({ emu, fake: maestro(1), jobs: [shot("home", "light")] })).rejects.toThrow(
			"phone/light/home: maestro failed: status 1"
		);
		expect(adbCalls(emu.calls)).toContain(`shell am force-stop ${APP_ID}`);
		expect(adbCalls(emu.calls)).toContain("shell am broadcast -a com.android.systemui.demo -e command exit");
	});

	it("puts the status bar back when setting it up fails part way", async () => {
		const emu = emulator({ fail: ["sysui_demo_allowed"] });
		await expect(run({ emu, jobs: [shot("home", "light")] })).rejects.toThrow("adb shell settings failed: boom");
		expect(adbCalls(emu.calls)).toContain("shell am broadcast -a com.android.systemui.demo -e command exit");
	});

	it("reports a restore that fails through onCleanupProblem, and still returns the shots", async () => {
		const problems: string[] = [];
		const emu = emulator({ fail: ["force-stop"] });
		const result = await runMaestroDevice({
			appPath: "/apps/demo.apk",
			capturesDir: path.join(dir, "captures"),
			config: config(),
			device: "phone",
			deviceConfig: { kind: "android-emulator", emulator: "Pixel_7" } as unknown as DeviceConfig,
			jobs: [shot("home", "light")],
			onCleanupProblem: (message) => problems.push(message),
			programs: emu.programs,
			rawDir: path.join(dir, "raw"),
			start: maestro().start,
			target: EMULATOR,
			tempDir: path.join(dir, "temp"),
		} as MaestroRunOptions);
		expect(result.shots).toEqual([expect.objectContaining({ name: "home", takenAt: expect.any(String) })]);
		expect(problems).toEqual(["Could not restore the app of Pixel_7: adb shell am failed: boom"]);
	});
});

describe("countMatches with Android resource IDs", () => {
	const node = (resourceId: string) => ({ attributes: { bounds: "[0,0][10,10]", "resource-id": resourceId } });

	it("matches an id with its package in front of it, and an id written plainly", () => {
		expect(countMatches(node("com.sanyamarya.demo:id/save"), { id: "save" })).toBe(1);
		expect(countMatches(node("save"), { id: "save" })).toBe(1);
	});

	it("does not match an id that only ends with the same letters", () => {
		expect(countMatches(node("com.sanyamarya.demo:id/unsave"), { id: "save" })).toBe(0);
		expect(countMatches(node("com.sanyamarya.demo:id/save2"), { id: "save" })).toBe(0);
		expect(countMatches(node("com.sanyamarya.demo:id/save"), { id: "ave" })).toBe(0);
	});

	it("never matches a resource ID against a text", () => {
		expect(countMatches(node("com.sanyamarya.demo:id/save"), { text: "save" })).toBe(0);
	});
});

describe("the Maestro flow on Android", () => {
	const job = (steps: PlanStep[]): ShotJob => ({
		file: "home.png",
		id: "s1",
		name: "home",
		open: "/",
		settleMs: 0,
		steps,
		theme: "light",
		type: "shot",
		waitMs: 0,
	});
	const journey = (steps: PlanStep[]): JourneyJob => ({
		id: "j1",
		name: "tour",
		open: "/",
		settleMs: 0,
		steps,
		theme: "light",
		type: "journey",
	});
	/** The commands of a flow, without the YAML header. */
	const commands = (steps: PlanStep[], screen = { height: 800, unit: 1, width: 400 }): Record<string, unknown>[] => {
		const text = buildFlow({
			appId: APP_ID,
			job: job(steps),
			origin: "http://127.0.0.1:4000",
			screen,
			stepTimeoutMs: 10_000,
			wipe: false,
		});
		return JSON.parse(text.split("\n---\n")[1] ?? "[]") as Record<string, unknown>[];
	};

	it.each([
		["back", "back"],
		["backspace", "Backspace"],
		["center", "Remote Dpad Center"],
		["down", "Remote Dpad Down"],
		["enter", "Enter"],
		["left", "Remote Dpad Left"],
		["menu", "Remote Menu"],
		["play-pause", "Remote Media Play Pause"],
		["right", "Remote Dpad Right"],
		["tab", "tab"],
		["up", "Remote Dpad Up"],
	])("presses %s as Maestro's %s key", (press, key) => {
		const presses = commands([{ press: press as "enter" }]).filter((command) => "pressKey" in command);
		expect(presses).toEqual([{ pressKey: { key, label: "0:act" } }]);
	});

	it("scales scroll.by from dp to pixels: 100 dp on a 420 dpi phone is 263 pixels, one swipe", () => {
		const screen = { height: 1600, unit: 420 / 160, width: 1080 };
		const swipes = commands([{ scroll: { by: 100 } }], screen).filter((command) => "swipe" in command);
		expect(swipes).toEqual([{ swipe: { duration: 500, end: "540,669", label: "0:act", start: "540,932" } }]);
	});

	it("still ends when the screen could not be measured", () => {
		const swipes = commands([{ scroll: { by: 3 } }], { height: 0, unit: 1, width: 0 }).filter((command) => "swipe" in command);
		expect(swipes).toHaveLength(3);
	});

	it("splits a longer scaled scroll into swipes of at most half the screen", () => {
		const screen = { height: 1600, unit: 420 / 160, width: 1080 };
		const swipes = commands([{ scroll: { by: 600 } }], screen)
			.filter((command) => "swipe" in command)
			.map((command) => (command.swipe as { end: string; start: string }).start);
		// 600 dp is 1575 pixels: an 800 pixel swipe, then 775.
		expect(swipes).toEqual(["540,1200", "540,1188"]);
	});

	it("films a journey and takes no picture of it", () => {
		const text = buildFlow({
			appId: APP_ID,
			film: { leadMs: 1000, tailMs: 500 },
			job: journey([{ press: "enter" }]),
			origin: "http://127.0.0.1:4000",
			screen: { height: 800, unit: 1, width: 400 },
			stepTimeoutMs: 10_000,
			wipe: false,
		});
		expect(text).not.toContain("takeScreenshot");
		expect(text).toContain("/film/end");
	});
});

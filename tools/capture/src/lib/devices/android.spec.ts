import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	apkId,
	findEmulator,
	fixStatusBar,
	installApk,
	pixelsPerDp,
	readTheme,
	restoreStatusBar,
	screenshot,
	setTheme,
	stopApp,
} from "./android.ts";
import type { ProgramResult, ProgramRunner } from "./program.ts";

const SERIAL = "emulator-5554";
const ok = (stdout = ""): ProgramResult => ({ status: 0, stderr: "", stdout });
const failed = (stderr: string): ProgramResult => ({ status: 1, stderr, stdout: "" });
const adb = (...args: string[]): string[] => ["adb", "-s", SERIAL, ...args];

/** Records every program call and answers each with `answer`. */
const recorder = (answer: (args: readonly string[]) => ProgramResult = () => ok()) => {
	const calls: string[][] = [];
	const programs: ProgramRunner = (command, args) => {
		calls.push([command, ...args]);
		return answer(args);
	};
	return { calls, programs };
};

/** `adb devices` lists these serials and states; `names` answers `emu avd name` for each serial. */
const adbWith =
	(devices: Record<string, string>, names: Record<string, string> = {}): ProgramRunner =>
	(command, args) => {
		if (command !== "adb") {
			throw new Error(`expected adb, got ${command}`);
		}
		if (args[0] === "devices") {
			const lines = Object.entries(devices).map(([serial, state]) => `${serial}\t${state}`);
			return ok(["List of devices attached", ...lines, ""].join("\n"));
		}
		return ok(`${names[args[1] ?? ""] ?? "Unnamed"}\nOK\n`);
	};

describe("findEmulator", () => {
	it("finds the one running emulator, with its AVD name and serial", () => {
		const found = findEmulator("phone", undefined, adbWith({ "emulator-5554": "device" }, { "emulator-5554": "Pixel_7" }));
		expect(found).toEqual({ name: "Pixel_7", serial: "emulator-5554" });
	});

	it("picks the running emulator the name asks for, when several run", () => {
		const names = { "emulator-5554": "Pixel_7", "emulator-5556": "Pixel_8" };
		const found = findEmulator("phone", "Pixel_8", adbWith({ "emulator-5554": "device", "emulator-5556": "device" }, names));
		expect(found).toEqual({ name: "Pixel_8", serial: "emulator-5556" });
	});

	it("never picks a phone, even when it is the only device connected", () => {
		expect(() => findEmulator("phone", undefined, adbWith({ R58M123: "device" }))).toThrow(
			"phone: no Android emulator is running. Start one: emulator -avd <name>"
		);
	});

	it("ignores an emulator that is not ready yet, and so finds none", () => {
		expect(() => findEmulator("phone", undefined, adbWith({ "emulator-5554": "offline" }))).toThrow(
			"phone: no Android emulator is running. Start one: emulator -avd <name>"
		);
	});

	it("refuses a phone's serial by name, even when an emulator also runs, and never picks it", () => {
		const programs = adbWith({ R58M123: "device", "emulator-5554": "device" }, { "emulator-5554": "Pixel_7" });
		expect(() => findEmulator("phone", "R58M123", programs)).toThrow(
			'phone: "R58M123" is a physical device; capture supports emulators only'
		);
	});

	it("refuses a phone's serial when no emulator runs at all", () => {
		expect(() => findEmulator("phone", "R58M123", adbWith({ R58M123: "device" }))).toThrow(
			'phone: "R58M123" is a physical device; capture supports emulators only'
		);
	});

	it("lists the running emulators when more than one runs and none is named", () => {
		const names = { "emulator-5554": "Pixel_7", "emulator-5556": "Pixel_8" };
		const programs = adbWith({ "emulator-5554": "device", "emulator-5556": "device" }, names);
		expect(() => findEmulator("phone", undefined, programs)).toThrow(
			"phone: 2 emulators are running (Pixel_7, Pixel_8). Set emulator to one of these names."
		);
	});

	it("says the named emulator is not running, and how to start it, when others run", () => {
		const programs = adbWith({ "emulator-5554": "device" }, { "emulator-5554": "Pixel_7" });
		expect(() => findEmulator("phone", "Pixel_9", programs)).toThrow(
			'phone: emulator "Pixel_9" is not running. Start it: emulator -avd Pixel_9'
		);
	});

	it("says how to start the named emulator when none runs", () => {
		expect(() => findEmulator("phone", "Pixel_9", adbWith({}))).toThrow(
			"phone: no Android emulator is running. Start one: emulator -avd Pixel_9"
		);
	});

	it("says adb is missing, with the install command", () => {
		const run: ProgramRunner = () => ({ error: "spawn adb ENOENT", status: null, stderr: "", stdout: "" });
		expect(() => findEmulator("phone", undefined, run)).toThrow(
			"adb is not installed. Run: brew install --cask android-platform-tools"
		);
	});

	it("gives adb's own words when it cannot list the devices", () => {
		expect(() => findEmulator("phone", undefined, () => failed("cannot connect to daemon"))).toThrow(
			"adb devices failed: cannot connect to daemon"
		);
	});

	it("gives adb's own words when a query to a running emulator fails", () => {
		const run: ProgramRunner = (_command, args) => (args[0] === "devices" ? ok("emulator-5554\tdevice\n") : failed("boom"));
		expect(() => findEmulator("phone", undefined, run)).toThrow("adb emu avd failed: boom");
	});
});

describe("theme", () => {
	it("reads night mode as yes or no", () => {
		expect(readTheme(SERIAL, recorder(() => ok("Night mode: yes\n")).programs)).toBe("yes");
		expect(readTheme(SERIAL, recorder(() => ok("Night mode: no\n")).programs)).toBe("no");
	});

	it("reads no night mode when the answer has no night mode line", () => {
		expect(readTheme(SERIAL, recorder(() => ok("unexpected")).programs)).toBe("no");
	});

	it("sets night mode to the mode given", () => {
		const { calls, programs } = recorder();
		setTheme(SERIAL, "yes", programs);
		expect(calls).toEqual([adb("shell", "cmd", "uimode", "night", "yes")]);
	});

	it("says what adb printed when it cannot set the theme", () => {
		const { programs } = recorder(() => failed("denied"));
		expect(() => setTheme(SERIAL, "no", programs)).toThrow("adb shell cmd failed: denied");
	});

	it("says adb's error when adb cannot start", () => {
		const run: ProgramRunner = () => ({ error: "spawn adb ENOENT", status: null, stderr: "", stdout: "" });
		expect(() => readTheme(SERIAL, run)).toThrow("adb shell cmd failed: spawn adb ENOENT");
	});
});

describe("status bar", () => {
	it("fixes the clock, battery, network and notifications, and allows the demo mode first", () => {
		const { calls, programs } = recorder();
		fixStatusBar(SERIAL, programs);
		const demo = "com.android.systemui.demo";
		expect(calls).toEqual([
			adb("shell", "settings", "put", "global", "sysui_demo_allowed", "1"),
			adb("shell", "am", "broadcast", "-a", demo, "-e", "command", "enter"),
			adb("shell", "am", "broadcast", "-a", demo, "-e", "command", "clock", "-e", "hhmm", "0941"),
			adb("shell", "am", "broadcast", "-a", demo, "-e", "command", "battery", "-e", "level", "100", "-e", "plugged", "false"),
			adb("shell", "am", "broadcast", "-a", demo, "-e", "command", "network", "-e", "wifi", "show", "-e", "level", "4"),
			adb("shell", "am", "broadcast", "-a", demo, "-e", "command", "notifications", "-e", "visible", "false"),
		]);
	});

	it("stops at the first command that fails, and says what it printed", () => {
		const { calls, programs } = recorder(() => failed("no settings"));
		expect(() => fixStatusBar(SERIAL, programs)).toThrow("adb shell settings failed: no settings");
		expect(calls).toHaveLength(1);
	});

	it("leaves the demo mode with exit", () => {
		const { calls, programs } = recorder();
		restoreStatusBar(SERIAL, programs);
		expect(calls).toEqual([adb("shell", "am", "broadcast", "-a", "com.android.systemui.demo", "-e", "command", "exit")]);
	});
});

describe("screenshot, density and install", () => {
	let dir = "";
	beforeEach(() => {
		dir = fs.mkdtempSync(path.join(os.tmpdir(), "android-spec-"));
	});
	afterEach(() => {
		fs.rmSync(dir, { force: true, recursive: true });
	});

	it("takes the screen on the device, pulls it to the file and removes the copy on the device", () => {
		const file = path.join(dir, "out", "home.png");
		const { calls, programs } = recorder((args) => {
			if (args.includes("pull")) {
				fs.writeFileSync(args.at(-1) ?? "", "png");
			}
			return ok();
		});
		screenshot(SERIAL, file, programs);
		expect(calls).toEqual([
			adb("shell", "screencap", "-p", "/sdcard/stack-capture.png"),
			adb("pull", "/sdcard/stack-capture.png", file),
			adb("shell", "rm", "/sdcard/stack-capture.png"),
		]);
		expect(fs.existsSync(file)).toBe(true);
	});

	it("says what adb printed when a pull fails, and makes no file", () => {
		const file = path.join(dir, "home.png");
		const { programs } = recorder((args) => (args.includes("pull") ? failed("no space") : ok()));
		expect(() => screenshot(SERIAL, file, programs)).toThrow("adb pull /sdcard/stack-capture.png failed: no space");
		expect(fs.existsSync(file)).toBe(false);
	});

	it("scales pixels by the last density wm prints, which is the override", () => {
		const { programs } = recorder(() => ok("Physical density: 420\nOverride density: 320\n"));
		expect(pixelsPerDp(SERIAL, programs)).toBe(2);
	});

	it("uses the physical density when there is no override", () => {
		const { programs } = recorder(() => ok("Physical density: 420\n"));
		expect(pixelsPerDp(SERIAL, programs)).toBe(2.625);
	});

	it("counts one pixel per dp when wm prints no density", () => {
		const { programs } = recorder(() => ok("nothing here\n"));
		expect(pixelsPerDp(SERIAL, programs)).toBe(1);
	});

	it("installs the APK over the old one, with test APKs allowed", () => {
		const { calls, programs } = recorder();
		installApk(SERIAL, "/build/app.apk", programs);
		expect(calls).toEqual([adb("install", "-r", "-t", "/build/app.apk")]);
	});

	it("force-stops the app by its ID", () => {
		const { calls, programs } = recorder();
		stopApp(SERIAL, "com.sanyamarya.demo", programs);
		expect(calls).toEqual([adb("shell", "am", "force-stop", "com.sanyamarya.demo")]);
	});
});

describe("apkId", () => {
	let sdk = "";
	const tools = (version: string): string => path.join(sdk, "build-tools", version);
	const aapt2 = (version: string): void => {
		fs.mkdirSync(tools(version), { recursive: true });
		fs.writeFileSync(path.join(tools(version), "aapt2"), "");
	};

	beforeEach(() => {
		sdk = fs.mkdtempSync(path.join(os.tmpdir(), "android-sdk-"));
	});
	afterEach(() => {
		fs.rmSync(sdk, { force: true, recursive: true });
	});

	it("reads the ID with the newest build tools, sorting versions by number", () => {
		aapt2("9.0.0");
		aapt2("34.0.0");
		const { calls, programs } = recorder(() => ok("com.sanyamarya.demo\n"));
		const id = apkId("/build/app.apk", programs, { ANDROID_HOME: sdk } as NodeJS.ProcessEnv);
		expect(id).toBe("com.sanyamarya.demo");
		expect(calls).toEqual([[path.join(tools("34.0.0"), "aapt2"), "dump", "packagename", "/build/app.apk"]]);
	});

	it("looks in ANDROID_SDK_ROOT when ANDROID_HOME is not set, and prefers ANDROID_HOME when both are", () => {
		aapt2("35.0.0");
		const { calls, programs } = recorder(() => ok("com.sanyamarya.demo\n"));
		apkId("/build/app.apk", programs, { ANDROID_SDK_ROOT: sdk } as NodeJS.ProcessEnv);
		expect(calls[0]?.[0]).toBe(path.join(tools("35.0.0"), "aapt2"));
		const other = fs.mkdtempSync(path.join(os.tmpdir(), "android-other-"));
		try {
			const second = recorder(() => ok("x"));
			apkId("/build/app.apk", second.programs, { ANDROID_HOME: sdk, ANDROID_SDK_ROOT: other } as NodeJS.ProcessEnv);
			expect(second.calls[0]?.[0]).toBe(path.join(tools("35.0.0"), "aapt2"));
		} finally {
			fs.rmSync(other, { force: true, recursive: true });
		}
	});

	it("says where the build tools should be when the SDK has none", () => {
		const { programs } = recorder();
		expect(() => apkId("/build/app.apk", programs, { ANDROID_HOME: sdk } as NodeJS.ProcessEnv)).toThrow(
			`No Android build tools in ${path.join(sdk, "build-tools")}. Install them in Android Studio, or set ANDROID_HOME.`
		);
	});

	it("gives an empty ID when aapt2 cannot read the APK", () => {
		aapt2("34.0.0");
		const { programs } = recorder(() => failed("bad apk"));
		expect(apkId("/build/app.apk", programs, { ANDROID_HOME: sdk } as NodeJS.ProcessEnv)).toBe("");
	});
});

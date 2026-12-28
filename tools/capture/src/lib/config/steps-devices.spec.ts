import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "./load.ts";

const stepsHead = `version: 1
app: demo
driver: harness
harness:
  command: node harness.mjs
  steps: [open, tap, type, press, scroll, wait, waitFor, do]
  targets: [id, text, label]
demo:
  method: fakes
  wipesAppData: false
devices:
  window: { kind: offscreen, size: [200, 300] }
screens:
  - name: home
    open: home
    steps:
`;

let dir = "";

beforeAll(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "capture-steps-"));
});

afterAll(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

const write = (name: string, text: string): ReturnType<typeof loadConfig> => {
	const file = path.join(dir, `${name}.yaml`);
	fs.writeFileSync(file, text);
	return loadConfig(file, dir, `${name}.yaml`);
};

describe("step values", () => {
	it.each([
		["a tap with two targets", "      - tap: { id: a, text: b }\n", "use exactly one of id, text and label"],
		["a tap with an empty id", '      - tap: { id: "" }\n', "tap.id: must not be empty"],
		["a tap with an unknown key", "      - tap: { id: a, color: red }\n", 'unknown key "color"'],
		["a tap that is not a map", "      - tap: 5\n", "tap: must be a map, got a whole number"],
		["a type with a number as its text", "      - type: { text: 5, into: { id: a } }\n", "text: must be a string"],
		["a type whose target is not a map", "      - type: { text: Ada, into: 7 }\n", "into: must be a map"],
		["a press with an empty key", '      - press: ""\n', "press: must not be empty"],
		["a press with a number", "      - press: 3\n", "press: must be a string, got a whole number"],
		["a scroll with no amount", "      - scroll: { }\n", "use exactly one of by and to"],
		["a scroll with a text amount", '      - scroll: { by: "far" }\n', "scroll.by: must be a number, got a string"],
		["a scroll with an unknown key", "      - scroll: { by: 10, direction: sideways }\n", 'unknown key "direction"'],
		["a wait below one millisecond", "      - wait: -5\n", "wait: must be between 1 and 60000, got -5"],
		["a wait that is not a number", "      - wait: soon\n", "wait: must be a whole number, got a string"],
		["a waitFor with no target", "      - waitFor: { timeoutMs: 3000 }\n", "use exactly one of id, text and label"],
		["a waitFor with a text timeout", '      - waitFor: { id: a, timeoutMs: "x" }\n', "timeoutMs: must be a whole number"],
		["a do with an empty name", '      - do: ""\n', "do: must not be empty"],
		["a do with a number", "      - do: 4\n", "do: must be a string, got a whole number"],
	])("refuses %s", (name, step, expected) => {
		expect(() => write(name.replace(/\W+/gu, "-"), `${stepsHead}${step}`)).toThrow(expected);
	});

	it("accepts a tap on a label, a type without a target, a waitFor on a label, and open inside a screen", () => {
		expect(write("tap-label", `${stepsHead}      - tap: { label: Go }\n`).screens[0]?.steps).toEqual([{ tap: { label: "Go" } }]);
		expect(() => write("type-no-into", `${stepsHead}      - type: { text: Ada }\n`)).not.toThrow();
		expect(() => write("wait-for-label", `${stepsHead}      - waitFor: { label: Ready }\n`)).not.toThrow();
		expect(() => write("open-in-screen", `${stepsHead}      - open: home\n`)).not.toThrow();
	});
});

describe("device values", () => {
	const devicesFile = (devices: string): string => `version: 1
app: demo
driver: harness
harness:
  command: node harness.mjs
demo:
  method: fakes
  wipesAppData: false
${devices}screens:
  - name: home
    open: home
    steps:
      - waitFor: { id: a }
`;

	it.each([
		[
			"an emulator name on a Mac window",
			"devices:\n  mac: { kind: mac-window, size: [400, 300], scale: 2, emulator: x }\n",
			"emulator: only for android-emulator",
		],
		[
			"a simulator name the project does not know on an iOS device",
			"devices:\n  phone: { kind: ios-simulator, simulator: nope }\n",
			'cannot use kind "ios-simulator"',
		],
		[
			"a scale given as text",
			'devices:\n  w: { kind: offscreen, size: [200, 300], scale: "2" }\n',
			"scale: must be one of 1, 2, 3",
		],
		[
			"a font size on a non-terminal device",
			"devices:\n  w: { kind: offscreen, size: [200, 300], fontSize: 3 }\n",
			"fontSize: only for terminal",
		],
		["an unknown device key", "devices:\n  w: { kind: offscreen, size: [200, 300], nope: 1 }\n", 'unknown key "nope"'],
		["a device that is not a map", "devices:\n  w: offscreen\n", "devices.w: must be a map, got a string"],
		["a device without a kind", "devices:\n  w: { size: [200, 300] }\n", "devices.w.kind: is required"],
		["an empty devices map", "devices: {}\n", "devices: must not be empty"],
	])("refuses %s", (name, devices, expected) => {
		expect(() => write(`dev-${name.replace(/\W+/gu, "-")}`, devicesFile(devices))).toThrow(expected);
	});

	it("refuses an empty theme list and a theme list that is not a list", () => {
		expect(() =>
			write("themes-empty", `${devicesFile("devices:\n  w: { kind: offscreen, size: [200, 300] }\n")}themes: []\n`)
		).toThrow("themes: must not be empty");
		expect(() =>
			write("themes-text", `${devicesFile("devices:\n  w: { kind: offscreen, size: [200, 300] }\n")}themes: light\n`)
		).toThrow("themes: must be a list, got a string");
	});
});

const maestroProject = (press: string): string => `version: 1
app: demo
driver: maestro
maestro:
  appFile: Demo.app
demo:
  appId: com.sanyamarya.demo
  method: fakes
  wipesAppData: false
devices:
  phone: { kind: ios-simulator, simulator: iphone }
screens:
  - name: home
    open: /
    steps:
      - press: ${press}
`;

describe("keys Maestro can press", () => {
	it.each(["enter", "backspace"])("accepts %s on an iOS simulator", (press) => {
		expect(write(`maestro-accepts-${press}`, maestroProject(press)).screens[0]?.steps).toEqual([{ press }]);
	});

	it.each(["tab", "ctrl-c"])("refuses %s on an iOS simulator", (press) => {
		expect(() => write(`maestro-refuses-${press}`, maestroProject(press))).toThrow(
			`driver "maestro" cannot press "${press}" on ios-simulator`
		);
	});
});

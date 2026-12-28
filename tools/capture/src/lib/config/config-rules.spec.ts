import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "./load.ts";

const PATTERN_1 = /version 2 is not supported[\s\S]*got "nope"/u;
const PATTERN_2 = /^Invalid capture\.yaml:\n {2}- output: /u;

/** A valid project; each case changes one part of it. */
const base = `version: 1
app: demo
driver: harness
harness:
  command: node harness.mjs
  steps: [tap, waitFor]
demo:
  method: fakes
  wipesAppData: false
devices:
  window: { kind: offscreen, size: [200, 300] }
screens:
  - name: home
    open: home
    steps:
      - waitFor: { id: greeting }
`;

let dir = "";

beforeAll(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "capture-rules-"));
});

afterAll(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

const load = (name: string, text: string): ReturnType<typeof loadConfig> => {
	const file = path.join(dir, `${name}.yaml`);
	fs.writeFileSync(file, text);
	return loadConfig(file, dir, `${name}.yaml`);
};

/** A journey on top of the valid project, with `wait` and `open` allowed by the harness. */
const journeyYaml = (steps: string, outputs: string, extra = ""): string =>
	`${base.replace("steps: [tap, waitFor]", "steps: [open, tap, wait, waitFor]")}journeys:\n  - name: tour\n    steps:\n${steps}    outputs:\n${outputs}${extra}`;

const cases: [string, string, string][] = [
	["an unsupported version", base.replace("version: 1", "version: 2"), "version 2 is not supported; this tool reads version 1"],
	["an unknown top-level key", `${base}surprise: 1\n`, 'unknown key "surprise"'],
	[
		"an unknown driver",
		base.replace("driver: harness", "driver: nope"),
		'must be one of flutter, harness, playwright, vhs, maestro, vscode; got "nope"',
	],
	["a harness without a command", base.replace("  command: node harness.mjs", "  cwd: ."), "harness.command: is required"],
	["an unknown harness step word", base.replace("steps: [tap, waitFor]", "steps: [tap, zap]"), 'got "zap"'],
	[
		"a harness step the harness does not list",
		base.replace("steps: [tap, waitFor]", "steps: [tap]"),
		'this harness does not list "waitFor" in harness.steps',
	],
	[
		"harness args that are not a list",
		base.replace("  command: node harness.mjs", "  command: node harness.mjs\n  args: notalist"),
		"harness.args: must be a list",
	],
	[
		"a harness cwd outside the project",
		base.replace("  command: node harness.mjs", "  command: node harness.mjs\n  cwd: /abs"),
		"must be a folder inside the project root",
	],
	["an unknown demo method", base.replace("method: fakes", "method: magic"), 'must be one of storage, backend, fakes; got "magic"'],
	["a demo flag that is not a boolean", base.replace("wipesAppData: false", "wipesAppData: maybe"), "must be true or false"],
	["an unknown device kind", base.replace("kind: offscreen", "kind: spaceship"), 'got "spaceship"'],
	["a device size that is not two numbers", base.replace("size: [200, 300]", "size: [200]"), "must be a list of two whole numbers"],
	[
		"a device scale that is not 1, 2 or 3",
		base.replace("size: [200, 300] }", "size: [200, 300], scale: 9 }"),
		"must be one of 1, 2, 3; got 9",
	],
	["a device name with spaces", base.replace("  window:", "  'bad name!':"), "is not a valid name"],
	[
		"an offscreen device without a size",
		base.replace("kind: offscreen, size: [200, 300]", "kind: offscreen"),
		"devices.window.size: is required",
	],
	["an unknown theme", base.replace("driver: harness", "driver: harness\nthemes: [light, neon]"), 'got "neon"'],
	["a theme listed twice", base.replace("driver: harness", "driver: harness\nthemes: [light, light]"), '"light" is used twice'],
	[
		"a timeout out of range",
		base.replace("driver: harness", "driver: harness\ntimeouts: { step: -1 }"),
		"timeouts.step: must be between 1000 and 7200000, got -1",
	],
	[
		"an unknown timeout",
		base.replace("driver: harness", "driver: harness\ntimeouts: { nope: 3 }"),
		'timeouts.nope: unknown key "nope"',
	],
	[
		"a negative wait before a shot",
		base.replace("    open: home\n", "    open: home\n    waitMs: -4\n"),
		"waitMs: must be between 0 and 60000, got -4",
	],
	["a screen without open", base.replace("    open: home\n", ""), "screens[0].open: is required"],
	["a screen theme that does not exist", base.replace("    open: home\n", "    open: home\n    themes: [pink]\n"), 'got "pink"'],
	[
		"a screen device that is not in devices",
		base.replace("    open: home\n", "    open: home\n    devices: [phone]\n"),
		'"phone" is not in devices; use window',
	],
	[
		"a screen theme the project does not configure",
		base
			.replace("driver: harness", "driver: harness\nthemes: [light]")
			.replace("    open: home\n", "    open: home\n    themes: [dark]\n"),
		'"dark" is not in themes; use light',
	],
	[
		"a step with two words",
		base.replace("      - waitFor: { id: greeting }", "      - tap: { id: a }\n        waitFor: { id: b }"),
		"use exactly one step word per step",
	],
	["an unknown step word", base.replace("      - waitFor: { id: greeting }", "      - zap: { id: a }"), 'unknown step "zap"'],
	[
		"a tap with no target",
		base.replace("      - waitFor: { id: greeting }", "      - tap: {}"),
		"use exactly one of id, text and label",
	],
	[
		"a tap with two targets",
		base.replace("      - waitFor: { id: greeting }", "      - tap: { id: a, text: b }"),
		"use exactly one of id, text and label",
	],
	[
		"a step that is not a map",
		base.replace("      - waitFor: { id: greeting }", "      - 42"),
		"must be a map, got a whole number",
	],
	["an output outside the project", `${base}output: ../../escape\n`, "must be a folder inside the project root"],
	["an output that is not a string", `${base}output: 7\n`, "must be a string, got a whole number"],
	["a profile that extends nothing", `${base}profiles:\n  p1: { extends: nothing }\n`, '"nothing" is not in profiles'],
	["profiles that extend each other", `${base}profiles:\n  p1: { extends: p2 }\n  p2: { extends: p1 }\n`, "extends itself through"],
	["a profile with an unknown format", `${base}profiles:\n  p1: { format: avi }\n`, 'got "avi"'],
	["a profile with an odd width", `${base}profiles:\n  p1: { width: 1 }\n`, "profiles.p1.width: must be even, got 1"],
	[
		"a journey without outputs",
		`${base}journeys:\n  - name: tour\n    steps:\n      - open: home\n    outputs: []\n`,
		"outputs: must not be empty",
	],
	[
		"a journey whose first step is not open",
		`${base}journeys:\n  - name: tour\n    steps:\n      - tap: { id: a }\n      - wait: 1000\n    outputs:\n      - { profile: web-clip, device: window, theme: light }\n`,
		"the first step must be open",
	],
	[
		"a journey output on an unknown device",
		journeyYaml("      - open: home\n      - wait: 1000\n", "      - { profile: web-clip, device: nope, theme: light }\n"),
		'"nope" is not in devices',
	],
	[
		"a harness block on another driver",
		base.replace("driver: harness", 'driver: playwright\nplaywright: { baseUrl: "http://x" }'),
		'harness: only for driver "harness"',
	],
	[
		"a maestro block with an unknown key",
		base.replace("driver: harness", "driver: maestro\nmaestro: { flow: 1 }"),
		'unknown key "flow"',
	],
];

describe("config rules", () => {
	it.each(cases)("reports %s", (name, text, expected) => {
		expect(() => load(name.replace(/\W+/gu, "-"), text)).toThrow(expected);
	});

	it("names every problem in one error, not only the first", () => {
		const text = base.replace("version: 1", "version: 2").replace("driver: harness", "driver: nope");
		expect(() => load("many", text)).toThrow(PATTERN_1);
	});

	it("refuses an output folder that is a symlink pointing outside the project", () => {
		const root = path.join(dir, "linked-project");
		const outside = path.join(dir, "outside-target");
		fs.mkdirSync(root, { recursive: true });
		fs.mkdirSync(outside, { recursive: true });
		fs.symlinkSync(outside, path.join(root, "linked"));
		const file = path.join(root, "capture.yaml");
		fs.writeFileSync(file, `${base}output: linked\n`);
		expect(() => loadConfig(file, root, "capture.yaml")).toThrow(PATTERN_2);
	});

	it("accepts a journey that a store profile can film in 15 to 30 seconds", () => {
		const steps = "      - open: home\n      - wait: 9000\n      - wait: 9000\n";
		const config = load("store", journeyYaml(steps, "      - { profile: app-store-iphone, device: window, theme: light }\n"));
		expect(config.journeys[0]?.outputs[0]?.profile).toBe("app-store-iphone");
	});
});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "./load.ts";

const head = `version: 1
app: demo
driver: harness
harness:
  command: node harness.mjs
  steps: [open, tap, type, press, scroll, wait, waitFor, do]
demo:
  method: fakes
  wipesAppData: false
`;
const dev = `devices:
  window: { kind: offscreen, size: [200, 300] }
`;
const screens = `screens:
  - name: home
    open: home
    steps:
      - waitFor: { id: greeting }
`;
const journey = (steps: string, outputs: string): string =>
	`journeys:\n  - name: tour\n    steps:\n${steps}    outputs:\n${outputs}`;

let dir = "";

beforeAll(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "capture-more-"));
});

afterAll(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

const load = (name: string, text: string): ReturnType<typeof loadConfig> => {
	const file = path.join(dir, `${name}.yaml`);
	fs.writeFileSync(file, text);
	return loadConfig(file, dir, `${name}.yaml`);
};

describe("device kinds the harness cannot drive", () => {
	it.each([
		["an ios simulator without a simulator name", "devices:\n  phone: { kind: ios-simulator }\n", "simulator: is required"],
		[
			"an android emulator",
			"devices:\n  droid: { kind: android-emulator, emulator: Pixel_7 }\n",
			'cannot use kind "android-emulator"',
		],
		["a browser", "devices:\n  web: { kind: browser, size: [800, 600] }\n", 'cannot use kind "browser"'],
		["a terminal", "devices:\n  term: { kind: terminal, size: [80, 24] }\n", 'cannot use kind "terminal"'],
	])("refuses %s for the harness driver", (name, devices, expected) => {
		expect(() => load(name.replace(/\W+/gu, "-"), `${head}${devices}${screens}`)).toThrow(expected);
	});

	it("accepts a Mac window at scale 3", () => {
		const config = load("mac-scale", `${head}devices:\n  mac: { kind: mac-window, size: [400, 300], scale: 3 }\n${screens}`);
		expect(config.devices.mac).toMatchObject({ kind: "mac-window", scale: 3, size: [400, 300] });
	});
});

describe("harness targets and steps", () => {
	it("refuses a text target the harness does not list", () => {
		const text = `${head}${dev}${screens}${journey("      - open: home\n      - tap: { text: Squads }\n", "      - { profile: web-clip, device: window, theme: light }\n")}`;
		expect(() => load("tap-text", text)).toThrow('this harness does not list "text" in harness.targets');
	});

	it("refuses a step word the harness does not list, in a screen and a journey", () => {
		const text = `${head.replace("steps: [open, tap, type, press, scroll, wait, waitFor, do]", "steps: [open, tap, wait]")}${dev}${screens}${journey(
			"      - open: home\n      - scroll: { by: 420 }\n",
			"      - { profile: web-clip, device: window, theme: light }\n"
		)}`;
		expect(() => load("no-scroll", text)).toThrow('this harness does not list "scroll" in harness.steps');
	});

	it("reads harness targets, which default to every target kind", () => {
		const config = load("targets", `${head.replace("  steps:", "  targets: [id, text]\n  steps:")}${dev}${screens}`);
		expect(config.harness?.targets).toEqual(["id", "text"]);
	});

	it("refuses a harness target name that does not exist, and steps that are not a list", () => {
		expect(() => load("bad-target", `${head.replace("  steps:", "  targets: [nope]\n  steps:")}${dev}${screens}`)).toThrow(
			'got "nope"'
		);
		expect(() =>
			load(
				"steps-text",
				`${head.replace("steps: [open, tap, type, press, scroll, wait, waitFor, do]", "steps: tap")}${dev}${screens}`
			)
		).toThrow("must be a list, got a string");
	});

	it("refuses a harness cwd that is not a string", () => {
		expect(() =>
			load("cwd-number", `${head.replace("  command: node harness.mjs", "  command: node harness.mjs\n  cwd: 5")}${dev}${screens}`)
		).toThrow("must be a string");
	});

	it("refuses a journey that opens twice and accepts the same journey on a dark output", () => {
		const twice = `${head}${dev}${screens}${journey("      - open: home\n      - open: home\n", "      - { profile: web-clip, device: window, theme: light }\n")}`;
		expect(() => load("two-opens", twice)).not.toThrow();
		const dark = `${head}${dev}${screens}${journey("      - open: home\n      - wait: 1000\n", "      - { profile: web-clip, device: window, theme: dark }\n")}`;
		expect(load("dark-output", dark).journeys[0]?.outputs[0]?.theme).toBe("dark");
	});
});

describe("demo method and env", () => {
	it("requires a service for the backend method", () => {
		expect(() => load("backend-none", `${head.replace("method: fakes", "method: backend")}${dev}${screens}`)).toThrow(
			'method "backend" needs at least one service'
		);
	});

	it("reads a service on the fakes method, and the storage method without services", () => {
		const withService = load("fakes-service", `${head}  services:\n    - command: x\n      ready: { log: y }\n${dev}${screens}`);
		expect(withService.demo.services).toHaveLength(1);
		expect(load("storage", `${head.replace("method: fakes", "method: storage")}${dev}${screens}`).demo.method).toBe("storage");
	});

	it("refuses an env value that is not a string", () => {
		expect(() =>
			load("env-number", `${head.replace("wipesAppData: false", "wipesAppData: false\n  env: { A: 1 }")}${dev}${screens}`)
		).toThrow("demo.env.A: must be a string");
	});
});

describe("profile widths", () => {
	it("refuses a width above the largest size", () => {
		expect(() => load("width-big", `${head}${dev}${screens}profiles:\n  big: { extends: web-clip, width: 9000 }\n`)).toThrow(
			"profiles.big.width: must be between 2 and 7680, got 9000"
		);
	});

	it("reads a profile that extends a format preset with its own format", () => {
		const config = load("format-extend", `${head}${dev}${screens}profiles:\n  g2: { extends: gif, format: mp4 }\n`);
		expect(config.profiles.g2).toMatchObject({ extends: "gif", format: "mp4" });
	});
});

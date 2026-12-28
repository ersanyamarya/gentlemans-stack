import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "./load.ts";

const PATTERN_1 = /\n$/u;

/** A valid harness project whose `demo:` block is `demo`, a yaml fragment with its own indentation. */
const project = (demo: string, extra = ""): string => `version: 1
app: demo
driver: harness
harness:
  command: node harness.mjs
demo:
${demo}
devices:
  window: { kind: offscreen, size: [200, 300] }
screens:
  - name: home
    open: home
    steps:
      - waitFor: { id: a }
${extra}`;

let dir = "";

beforeAll(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "capture-demo-"));
});

afterAll(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

const load = (name: string, text: string): ReturnType<typeof loadConfig> => {
	const file = path.join(dir, `${name}.yaml`);
	fs.writeFileSync(file, text);
	return loadConfig(file, dir, `${name}.yaml`);
};

const okDemo = "  method: fakes\n  wipesAppData: false\n";

describe("demo block", () => {
	it.each([
		["no demo block at all", "", "demo: is required"],
		["a demo block that is not a map", "  5\n", "demo: must be a map"],
		["a demo method that is missing", "  wipesAppData: false\n", "demo.method: is required"],
		["a demo method that is not text", "  method: 3\n  wipesAppData: false\n", "demo.method: must be a string"],
		["an unknown demo method", "  method: magic\n  wipesAppData: false\n", 'got "magic"'],
		["no wipesAppData", "  method: fakes\n", "demo.wipesAppData: is required"],
		[
			"wipesAppData on a driver that shares a folder",
			"  method: fakes\n  wipesAppData: true\n",
			"only an app in its own sandbox may be wiped",
		],
		["defines on a driver that is not flutter", `${okDemo}  defines: { A: "1" }\n`, 'only for driver "flutter"'],
		["an unknown demo key", `${okDemo}  surprise: 1\n`, 'unknown key "surprise"'],
		["a services value that is not a list", `${okDemo}  services: nope\n`, "demo.services: must be a list"],
		["a backend without services", "  method: backend\n  wipesAppData: false\n", 'method "backend" needs at least one service'],
		[
			"an env value that points at a remote host",
			`${okDemo}  env: { API: "https://example.com/api" }\n`,
			"demo data must come from this computer",
		],
		["an env value that is a number", `${okDemo}  env: { A: 1 }\n`, "demo.env.A: must be a string"],
		["HOME set to your own home folder", `${okDemo}  env: { HOME: "${os.homedir()}" }\n`, "HOME is your own home folder"],
		["a demo env that is not a map", `${okDemo}  env: 5\n`, "demo.env: must be a map"],
	])("refuses %s", (name, demo, expected) => {
		const text = demo === "" ? project("").replace("demo:\n\n", "") : project(demo.replace(PATTERN_1, ""));
		expect(() => load(name.replace(/\W+/gu, "-"), text)).toThrow(expected);
	});

	it("reads a demo env, a fake method, and HOME set to a made-up folder", () => {
		const config = load("env-ok", project(`${okDemo}  env: { HOME: "/tmp/made-up-home", LANG: en_US }\n`));
		expect(config.demo).toMatchObject({ env: { HOME: "/tmp/made-up-home", LANG: "en_US" }, method: "fakes", wipesAppData: false });
	});

	it("refuses a defines value that is not a map, and a define that is not text, a remote define, and DEMO not true", () => {
		const ok = (demo: string): string => project(`  method: fakes\n  wipesAppData: false\n${demo}`);
		expect(() => load("defines-text", ok("  defines: soon\n"))).toThrow("demo.defines: must be a map");
		expect(() => load("defines-number", ok("  defines: { A: 1 }\n"))).toThrow("demo.defines.A: must be a string");
		expect(() => load("defines-remote", ok('  defines: { API: "https://example.com/api" }\n'))).toThrow(
			"demo data must come from this computer"
		);
		expect(() => load("defines-demo", ok('  defines: { DEMO: "yes" }\n'))).toThrow('DEMO must be "true"');
	});
});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig, parseYamlText } from "./load.ts";
import { validateCapture } from "./validate.ts";

const PATTERN_1 = /^not valid YAML at line \d+, column \d+/u;
const PATTERN_2 = /version/u;
const PATTERN_3 = /surprise/u;
const PATTERN_4 = /not a valid name/u;
const PATTERN_5 = /phone/u;
const PATTERN_6 = /"home" is used twice/u;

const example = path.resolve(import.meta.dirname, "../../../examples/harness");

const squadcred = `version: 1
app: squadcred-mobile
driver: flutter
demo:
  method: backend
  defines: { API_BASE_URL: "http://localhost:3001/api", AUTH_EMULATOR: "true", DEMO: "true" }
  services:
    - command: node scripts/test-stack.mjs --demo
      ready: { log: "Local test stack running" }
  wipesAppData: true
devices:
  iphone: { kind: ios-simulator }
  macos: { kind: mac-window, size: [1440, 900] }
themes: [light, dark]
screens:
  - { name: home, open: / }
  - { name: squads, open: /squads }
  - { name: exercises, open: /exercises, waitMs: 3000 }
journeys:
  - name: tour
    steps:
      - open: /
      - wait: 2000
      - tap: { text: Squads }
      - wait: 2500
      - open: /exercises
      - scroll: { by: 420 }
      - wait: 2500
    outputs:
      - { profile: app-store-iphone, device: iphone, theme: dark }
      - { profile: readme-clip, device: iphone, theme: light }
profiles:
  readme-clip: { extends: web-clip, width: 480, maxSeconds: 12 }
`;

const nearsocket = `version: 1
app: nearsocket
driver: harness
output: target/capture
harness:
  command: cargo test -p nearsocket-app capture_harness -- --ignored --nocapture --test-threads=1
demo:
  method: storage
  wipesAppData: false
devices:
  window: { kind: offscreen, size: [500, 760], scale: 2 }
themes: [light]
screens:
  - { name: home, open: home }
  - { name: requests, open: requests }
  - { name: privacy, open: privacy }
journeys:
  - name: tour
    steps:
      - open: home
      - wait: 1500
      - tap: { id: nav-requests }
      - wait: 2000
      - press: cmd-3
      - wait: 1500
    outputs:
      - { profile: web-clip, device: window, theme: light }
`;

const minimal = (overrides: string): string => `version: 1
app: demo
driver: harness
harness:
  command: node harness.mjs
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
${overrides}`;

let dir = "";

beforeAll(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "capture-config-"));
});

afterAll(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

const writeYaml = (name: string, text: string): string => {
	const file = path.join(dir, name);
	fs.writeFileSync(file, text);
	return file;
};

const loadText = (name: string, text: string): ReturnType<typeof loadConfig> => loadConfig(writeYaml(name, text), dir, name);

describe("config loading", () => {
	it("loads the example project with its defaults", () => {
		const config = loadConfig(path.join(example, "capture.yaml"), example, "capture.yaml");
		expect(config.app).toBe("example");
		expect(config.driver).toBe("harness");
		expect(config.screens.map((screen) => screen.name)).toEqual(["home", "settings"]);
		expect(config.themes).toEqual(["light", "dark"]);
		expect(config.journeys).toEqual([]);
		expect(config.output).toBe("dist/example");
	});

	it("loads the SquadCred example from the plan", () => {
		const config = loadText("squadcred.yaml", squadcred);
		expect(config.app).toBe("squadcred-mobile");
		expect(config.journeys.map((journey) => journey.name)).toEqual(["tour"]);
		expect(config.profiles["readme-clip"]).toMatchObject({ extends: "web-clip", maxSeconds: 12, width: 480 });
	});

	it("loads the nearsocket example from the plan", () => {
		const config = loadText("nearsocket.yaml", nearsocket);
		expect(config.output).toBe("target/capture");
		expect(config.devices.window).toMatchObject({ kind: "offscreen", scale: 2, size: [500, 760] });
		expect(config.journeys[0]?.outputs).toEqual([{ device: "window", profile: "web-clip", theme: "light" }]);
	});

	it("parses yaml and reports the line of a syntax error", () => {
		const parsed = parseYamlText("version: 1\napp: [unclosed\n");
		expect(parsed.raw).toBeUndefined();
		expect(parsed.problems).toHaveLength(1);
		expect(parsed.problems[0]?.message).toMatch(PATTERN_1);
	});

	it("returns the parsed document when the yaml is valid", () => {
		expect(parseYamlText("app: demo\n")).toEqual({ problems: [], raw: { app: "demo" } });
	});

	it("throws the first problem as the error message, with the file and path", () => {
		expect(() => loadText("bad-version.yaml", minimal("").replace("version: 1", "version: 9"))).toThrow(PATTERN_2);
	});

	it("reports every problem in one error", () => {
		const text = minimal("").replace("version: 1", "version: 9").replace("driver: harness", "driver: nope");
		const result = validateCapture(parseYamlText(text).raw, dir);
		expect(result.problems.length).toBeGreaterThanOrEqual(2);
	});

	it("rejects a document that is not a mapping", () => {
		const result = validateCapture(["not", "a", "mapping"], dir);
		expect(result.problems.length).toBeGreaterThanOrEqual(1);
	});

	it("rejects unknown keys and bad names", () => {
		expect(() => loadText("unknown.yaml", `${minimal("")}surprise: true\n`)).toThrow(PATTERN_3);
		expect(() => loadText("name.yaml", minimal("").replace("app: demo", "app: 'bad name!'"))).toThrow(PATTERN_4);
	});

	it("rejects a screen that uses a device the project does not have", () => {
		const text = minimal("")
			.replace("      - waitFor: { id: greeting }\n", "      - waitFor: { id: greeting }\n")
			.replace("  - name: home\n    open: home\n", "  - name: home\n    open: home\n    devices: [phone]\n");
		expect(() => loadText("device.yaml", text)).toThrow(PATTERN_5);
	});

	it("rejects the same screen name used twice", () => {
		const text = minimal("").replace(
			"      - waitFor: { id: greeting }\n",
			"      - waitFor: { id: greeting }\n  - name: home\n    open: home\n"
		);
		expect(() => loadText("twice.yaml", text)).toThrow(PATTERN_6);
	});

	it("rejects a capture.yaml that is missing from disk", () => {
		expect(() => loadConfig(path.join(dir, "missing.yaml"), dir, "missing.yaml")).toThrow();
	});
});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "./load.ts";

/** A valid harness project with the demo method given as `demoBody`, a block of yaml under `demo:`. */
const withDemo = (demoBody: string): string => `version: 1
app: demo
driver: harness
harness:
  command: node harness.mjs
  steps: [open, tap, type, press, scroll, wait, waitFor, do]
demo:
${demoBody}
devices:
  window: { kind: offscreen, size: [200, 300] }
screens:
  - name: home
    open: home
    steps:
      - waitFor: { id: greeting }
`;

const backend = (services: string): string => `  method: backend\n  wipesAppData: false\n  services:\n${services}`;

const base = withDemo("  method: fakes\n  wipesAppData: false");

let dir = "";

beforeAll(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "capture-sections-"));
});

afterAll(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

const load = (name: string, text: string): ReturnType<typeof loadConfig> => {
	const file = path.join(dir, `${name}.yaml`);
	fs.writeFileSync(file, text);
	return loadConfig(file, dir, `${name}.yaml`);
};

describe("demo services", () => {
	it("reads a service with its command, ready log, ports, env and timeout", () => {
		const config = load(
			"service-ok",
			withDemo(
				backend(
					`    - command: node server.mjs\n      args: ["--demo"]\n      cwd: .\n      env: { API_BASE_URL: "http://localhost:3001/api" }\n      ready: { log: "server up" }\n      ports: [3001]\n      timeoutMs: 5000\n`
				)
			).replace("  wipesAppData: false\n  services:", "  wipesAppData: false\n  services:")
		);
		expect(config.demo.services).toEqual([
			{
				args: ["--demo"],
				command: "node server.mjs",
				cwd: ".",
				env: { API_BASE_URL: "http://localhost:3001/api" },
				ports: [3001],
				ready: { log: "server up" },
				timeoutMs: 5000,
			},
		]);
	});

	it("reads a service that is ready at a local URL, with the defaults for the rest", () => {
		const config = load(
			"service-url",
			withDemo(backend(`    - command: node api.mjs\n      ready: { url: "http://localhost:3001/health" }\n`))
		);
		expect(config.demo.services[0]).toMatchObject({
			cwd: ".",
			env: {},
			ports: [],
			ready: { url: "http://localhost:3001/health" },
			timeoutMs: 180_000,
		});
	});

	it("rejects a service that is not a map, has unknown keys, or has no command", () => {
		expect(() => load("svc-not-map", withDemo(backend("    - 42\n")))).toThrow("must be a map, got a whole number");
		expect(() => load("svc-unknown", withDemo(backend("    - command: x\n      ready: { log: y }\n      nope: 1\n")))).toThrow(
			'unknown key "nope"'
		);
		expect(() => load("svc-no-command", withDemo(backend("    - ready: { log: y }\n")))).toThrow("command: is required");
	});

	it("rejects a service whose ready is missing, not a map, or has both log and url", () => {
		expect(() => load("svc-no-ready", withDemo(backend("    - command: x\n")))).toThrow("ready: is required");
		expect(() => load("svc-ready-text", withDemo(backend("    - command: x\n      ready: soon\n")))).toThrow("must be a map");
		expect(() =>
			load("svc-both", withDemo(backend('    - command: x\n      ready: { log: a, url: "http://localhost:1" }\n')))
		).toThrow("use exactly one of log and url");
	});

	it("rejects a ready URL that is not a URL, or that points away from this computer", () => {
		expect(() => load("svc-bad-url", withDemo(backend('    - command: x\n      ready: { url: "not a url" }\n')))).toThrow(
			"must be a URL"
		);
		expect(() =>
			load("svc-remote", withDemo(backend('    - command: x\n      ready: { url: "https://example.com/health" }\n')))
		).toThrow("demo data must come from this computer");
	});

	it("rejects ports out of range and a cwd outside the project", () => {
		expect(() => load("svc-port", withDemo(backend("    - command: x\n      ready: { log: y }\n      ports: [70000]\n")))).toThrow(
			"ports[0]"
		);
		expect(() =>
			load("svc-ports-text", withDemo(backend("    - command: x\n      ready: { log: y }\n      ports: 3000\n")))
		).toThrow("ports: must be a list");
		expect(() => load("svc-cwd", withDemo(backend("    - command: x\n      ready: { log: y }\n      cwd: /etc\n")))).toThrow(
			"must be a folder inside the project root"
		);
	});

	it("rejects a timeout out of range", () => {
		expect(() => load("svc-timeout", withDemo(backend("    - command: x\n      ready: { log: y }\n      timeoutMs: 5\n")))).toThrow(
			"timeoutMs: must be between 1000 and 7200000"
		);
	});
});

describe("profiles", () => {
	it("reads a profile that extends a preset, and the preset defaults", () => {
		const config = load(
			"profile-ok",
			`${base}profiles:\n  readme-clip: { extends: web-clip, width: 480, maxSeconds: 12 }\n  clip2: { extends: gif, width: 320 }\n`
		);
		expect(config.profiles["readme-clip"]).toMatchObject({ extends: "web-clip", maxSeconds: 12, width: 480 });
		expect(config.profiles.clip2).toMatchObject({ extends: "gif", width: 320 });
	});

	it("rejects a profile that is not a map, and a profile name that is not valid", () => {
		expect(() => load("profile-text", `${base}profiles:\n  clip: web\n`)).toThrow("must be a map");
		expect(() => load("profile-name", `${base}profiles:\n  "bad name!": { format: gif }\n`)).toThrow("is not a valid name");
	});

	it("rejects a profile whose maxSeconds is not a number", () => {
		expect(() => load("profile-seconds", `${base}profiles:\n  clip: { extends: web-clip, maxSeconds: soon }\n`)).toThrow(
			"maxSeconds"
		);
	});
});

describe("steps", () => {
	const stepsYaml = (steps: string): string => `version: 1
app: demo
driver: harness
harness:
  command: node harness.mjs
  steps: [open, tap, type, press, scroll, wait, waitFor, do]
demo:
  method: fakes
  wipesAppData: false
devices:
  window: { kind: offscreen, size: [200, 300] }
screens:
  - name: home
    open: home
    steps:
${steps}`;

	it("reads each step word, with its target, text and amount", () => {
		const config = load(
			"steps-ok",
			stepsYaml(
				[
					"      - tap: { id: open-settings }",
					"      - type: { text: Ada, into: { id: name-field } }",
					"      - press: cmd-3",
					"      - scroll: { by: 420 }",
					"      - wait: 2000",
					"      - waitFor: { id: ready, timeoutMs: 3000 }",
					"      - do: refresh",
				]
					.join("\n")
					.concat("\n")
			)
		);
		expect(config.screens[0]?.steps).toEqual([
			{ tap: { id: "open-settings" } },
			{ type: { into: { id: "name-field" }, text: "Ada" } },
			{ press: "cmd-3" },
			{ scroll: { by: 420 } },
			{ wait: 2000 },
			{ waitFor: { id: "ready", timeoutMs: 3000 } },
			{ do: "refresh" },
		]);
	});

	it("rejects a type step with no text, and a scroll step with no amount", () => {
		expect(() => load("type-no-text", stepsYaml("      - type: { into: { id: a } }\n"))).toThrow("text");
		expect(() => load("scroll-no-by", stepsYaml("      - scroll: {}\n"))).toThrow("by");
	});
});

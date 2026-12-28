import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "./load.ts";

const PATTERN_1 = /baseUrl/u;
const PATTERN_2 = /appFile/u;

const project = (lines: { driver?: string; themes?: string; screenThemes?: string; harness?: string } = {}): string => `version: 1
app: demo
${lines.themes ?? ""}driver: harness
harness:
  command: ${lines.harness ?? "node harness.mjs"}
demo:
  method: fakes
  wipesAppData: false
devices:
  window: { kind: offscreen, size: [200, 300] }
screens:
  - name: home
    open: home
${lines.screenThemes ?? ""}    steps:
      - waitFor: { id: a }
`;

let dir = "";

beforeAll(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "capture-themes-"));
});

afterAll(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

const load = (name: string, text: string): ReturnType<typeof loadConfig> => {
	const file = path.join(dir, `${name}.yaml`);
	fs.writeFileSync(file, text);
	return loadConfig(file, dir, `${name}.yaml`);
};

describe("themes", () => {
	it("reads a screen that uses only the dark theme of the project", () => {
		const config = load("dark-screen", project({ screenThemes: "    themes: [dark]\n", themes: "themes: [light, dark]\n" }));
		expect(config.screens[0]?.themes).toEqual(["dark"]);
	});

	it("keeps one copy of a screen theme that is listed twice, and refuses an empty list or a text value", () => {
		expect(load("screen-dup", project({ screenThemes: "    themes: [light, light]\n" })).screens[0]?.themes).toEqual(["light"]);
		expect(() => load("screen-empty", project({ screenThemes: "    themes: []\n" }))).toThrow("themes: must not be empty");
		expect(() => load("screen-text", project({ screenThemes: "    themes: light\n" }))).toThrow(
			"themes: must be a list, got a string"
		);
	});

	it("refuses a project themes value that is not a list", () => {
		expect(() => load("project-themes", project({ themes: "themes: 5\n" }))).toThrow("themes: must be a list");
	});
});

describe("driver blocks", () => {
	it("refuses a harness command that is not text, and harness targets that are not a list", () => {
		expect(() => load("harness-command", project({ harness: "5" }))).toThrow("harness.command: must be a string");
		expect(() =>
			load("harness-targets", project().replace("  command: node harness.mjs", "  command: node harness.mjs\n  targets: id"))
		).toThrow("harness.targets: must be a list");
	});

	it("refuses a playwright block with no base URL, and a maestro block with no app file", () => {
		expect(() => load("playwright-empty", project().replace("driver: harness", "driver: playwright\nplaywright: {}"))).toThrow(
			PATTERN_1
		);
		expect(() => load("maestro-empty", project().replace("driver: harness", "driver: maestro\nmaestro: {}"))).toThrow(PATTERN_2);
	});
});

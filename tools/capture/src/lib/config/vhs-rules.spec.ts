import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "./load.ts";

const project = (press: string): string => `version: 1
app: demo
driver: vhs
demo:
  method: storage
  wipesAppData: false
devices:
  term: { kind: terminal, size: [80, 24] }
screens:
  - name: home
    open: top
    steps:
      - press: ${press}
`;

let dir = "";

beforeAll(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "capture-vhs-keys-"));
});

afterAll(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

const load = (press: string): ReturnType<typeof loadConfig> => {
	const file = path.join(dir, "capture.yaml");
	fs.writeFileSync(file, project(press));
	return loadConfig(file, dir, "capture.yaml");
};

describe("keys a terminal recorder can press", () => {
	it.each([
		"enter",
		"delete",
		"pageup",
		"q",
		"minus",
		"ctrl-c",
		"ctrl-shift-p",
		"ctrl-alt-shift-enter",
		"ctrl-up",
		"ctrl-minus",
		"alt-a",
		"alt-tab",
		"shift-tab",
		"shift-a",
	])("accepts %s", (press) => {
		expect(load(press).screens[0]?.steps).toEqual([{ press }]);
	});

	it.each([
		"home",
		"end",
		"f1",
		"ctrl-tab",
		"ctrl-escape",
		"ctrl-1",
		"alt-up",
		"alt-1",
		"shift-up",
		"alt-shift-a",
		"alt-shift-enter",
		"cmd-k",
	])("refuses %s", (press) => {
		expect(() => load(press)).toThrow(`driver "vhs" cannot press "${press}" on terminal`);
	});
});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { ShotJobPlan } from "../checks.ts";
import { OLD_HARNESS_NOTE, oldPlanScreens, runOldFlutterDevice } from "./flutter-old.ts";

const UPGRADE = "iphone: the old capture harness cannot do this; upgrade it";
const temp: string[] = [];

afterEach(() => {
	for (const dir of temp.splice(0)) {
		fs.rmSync(dir, { force: true, recursive: true });
	}
});

const job = (name: string, theme: "dark" | "light", steps: unknown[] = []): ShotJobPlan =>
	({
		device: "iphone",
		file: `iphone/${name}.png`,
		name,
		screen: { name, open: `/${name}`, sameAs: [], sameInThemes: false, steps, waitMs: 5 },
		theme,
	}) as unknown as ShotJobPlan;

const run = (exitCode: number, extra: Record<string, unknown> = {}) => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "flutter-old-"));
	temp.push(dir);
	const command = path.join(dir, "flutter");
	fs.writeFileSync(command, `#!/bin/sh\necho building\nexit ${exitCode}\n`, { mode: 0o755 });
	const lines: string[] = [];
	const options = {
		appRoot: dir,
		capturesDir: dir,
		command,
		config: { demo: { defines: {}, env: {} }, themes: ["light", "dark"] },
		device: "iphone",
		deviceConfig: { kind: "ios-simulator" },
		filtered: false,
		jobs: [job("home", "light"), job("home", "dark")],
		log: (line: string) => lines.push(line),
		target: { kind: "ios-simulator", udid: "UDID" },
		...extra,
	} as unknown as Parameters<typeof runOldFlutterDevice>[0];
	return { lines, result: runOldFlutterDevice(options) };
};

describe("the 1.3.0 harness fallback", () => {
	it("turns a screen with one do step into an action", () => {
		expect(oldPlanScreens("iphone", [job("home", "light", [{ do: "openMenu" }])], ["light", "dark"])).toEqual([
			{ action: "openMenu", name: "home", route: "/home", waitMs: 5 },
		]);
	});

	it.each([
		["one theme", [job("home", "light")], ["light"]],
		["a dark-only screen", [job("home", "dark")], ["light", "dark"]],
		["two steps", [job("home", "light", [{ do: "a" }, { do: "b" }])], ["light", "dark"]],
		["another step", [job("home", "light", [{ wait: 1 }])], ["light", "dark"]],
	])("asks for an upgrade for %s", (_label, jobs, themes) => {
		expect(() => oldPlanScreens("iphone", jobs, themes)).toThrow(UPGRADE);
	});

	it("says how to upgrade and returns one shot per job", async () => {
		const { lines, result } = run(0);
		await expect(result).resolves.toMatchObject({
			protocol: 0,
			shots: [
				{ name: "home", shotBy: "harness", theme: "light" },
				{ name: "home", shotBy: "harness", theme: "dark" },
			],
		});
		expect(lines).toEqual([OLD_HARNESS_NOTE, "building"]);
	});

	it("fails when flutter fails", async () => {
		await expect(run(3).result).rejects.toThrow("iphone: the old capture harness ended with exit code 3");
	});

	it("refuses a filtered run before starting anything", async () => {
		const { lines, result } = run(0, { filtered: true });
		await expect(result).rejects.toThrow(UPGRADE);
		expect(lines).toEqual([]);
	});
});

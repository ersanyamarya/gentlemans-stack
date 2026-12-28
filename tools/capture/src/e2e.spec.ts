import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { CliIo } from "./cli.ts";
import { runCli } from "./cli.ts";
import type { CaptureIndex } from "./lib/checks.ts";

const PATTERN_1 = /^[0-9a-f]{64}$/u;

const example = path.resolve(import.meta.dirname, "../examples/harness");
const dist = path.join(example, "dist");
const capturesDir = path.join(dist, "example", "captures");

const collect = (): { io: CliIo; out: string[]; err: string[] } => {
	const out: string[] = [];
	const err: string[] = [];
	return { err, io: { stderr: (text) => err.push(text), stdout: (text) => out.push(text) }, out };
};

describe("capture end to end on examples/harness", () => {
	beforeAll(() => {
		fs.rmSync(dist, { force: true, recursive: true });
	});

	afterEach(() => {
		delete process.env.EXAMPLE_BREAK;
	});

	afterAll(() => {
		fs.rmSync(dist, { force: true, recursive: true });
	});

	it("captures every screen in light and dark and writes index.json", async () => {
		const { err, io } = collect();
		const code = await runCli(["run", "--root", example], io);
		expect(err).toEqual([]);
		expect(code).toBe(0);

		for (const file of ["window/home.png", "window/settings.png", "window/dark/home.png", "window/dark/settings.png"]) {
			expect(fs.existsSync(path.join(capturesDir, file)), file).toBe(true);
		}
		const index = JSON.parse(fs.readFileSync(path.join(capturesDir, "index.json"), "utf8")) as CaptureIndex;
		expect(index.app).toBe("example");
		expect(index.driver).toBe("harness");
		expect(index.schema).toBe(1);
		expect(index.screenshots.map((record) => `${record.theme}/${record.screen}`).sort()).toEqual([
			"dark/home",
			"dark/settings",
			"light/home",
			"light/settings",
		]);
		for (const record of index.screenshots) {
			expect(record.width).toBe(400);
			expect(record.height).toBe(600);
			expect(record.sha256).toMatch(PATTERN_1);
		}
		expect(index.videos).toEqual([]);
	});

	it("lists what run would write, and checks the file without starting anything", async () => {
		const listed = collect();
		expect(await runCli(["list", "--root", example], listed.io)).toBe(0);
		const text = listed.out.join("");
		expect(text).toContain("app: example");
		expect(text).toContain("screens: home (window, light, dark), settings (window, light, dark)");
		expect(text).toContain("journeys: none");

		const checked = collect();
		expect(await runCli(["check", "--root", example], checked.io)).toBe(0);
		expect(checked.out.join("")).toContain("valid.");
	});

	it("keeps the old output when a filtered run succeeds without the other screens", async () => {
		const { err, io } = collect();
		const code = await runCli(["run", "--root", example, "--only", "home", "--theme", "light"], io);
		expect(err).toEqual([]);
		expect(code).toBe(0);
		const index = JSON.parse(fs.readFileSync(path.join(capturesDir, "index.json"), "utf8")) as CaptureIndex;
		expect(index.screenshots.map((record) => `${record.theme}/${record.screen}`).sort()).toEqual([
			"dark/home",
			"dark/settings",
			"light/home",
			"light/settings",
		]);
	});

	it("fails and names the screen when a target is missing", async () => {
		process.env.EXAMPLE_BREAK = "missing-element";
		const { err, io } = collect();
		const code = await runCli(["run", "--root", example], io);
		expect(code).toBe(1);
		expect(err.join("")).toContain("window/light/settings");
		expect(err.join("")).toContain('no element with id "open-settings"');
	});

	it("fails when a picture is blank", async () => {
		process.env.EXAMPLE_BREAK = "blank";
		const { err, io } = collect();
		const code = await runCli(["run", "--root", example], io);
		expect(code).toBe(1);
		expect(err.join("")).toContain("window/light/settings: the picture is blank");
	});

	it("fails when two screens draw the same picture", async () => {
		process.env.EXAMPLE_BREAK = "duplicate";
		const { err, io } = collect();
		const code = await runCli(["run", "--root", example], io);
		expect(code).toBe(1);
		expect(err.join("")).toContain("the same picture as home");
	});
});

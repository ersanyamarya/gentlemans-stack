import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { CaptureIndex } from "./checks.ts";
import { runCapture } from "./run-capture.ts";

const PATTERN_1 = /version/u;

const example = path.resolve(import.meta.dirname, "../../examples/harness");
const harnessScript = path.join(example, "harness.mjs");

let base = "";

/** A project whose harness is the example's harness.mjs, writing its output into `out` next to the yaml. */
const project = (name: string): string => {
	const root = path.join(base, name);
	fs.mkdirSync(root, { recursive: true });
	const yaml = fs
		.readFileSync(path.join(example, "capture.yaml"), "utf8")
		.replace("harness:\n  command: node harness.mjs", `output: out\nharness:\n  command: node ${harnessScript}\n  cwd: .`);
	fs.writeFileSync(path.join(root, "capture.yaml"), yaml);
	return root;
};

const readIndex = (root: string): CaptureIndex =>
	JSON.parse(fs.readFileSync(path.join(root, "out", "captures", "index.json"), "utf8")) as CaptureIndex;

beforeAll(() => {
	base = fs.mkdtempSync(path.join(os.tmpdir(), "capture-run-"));
});

afterEach(() => {
	delete process.env.EXAMPLE_BREAK;
});

afterAll(() => {
	fs.rmSync(base, { force: true, recursive: true });
});

describe("runCapture", () => {
	it("captures, checks and replaces the output, and leaves no temporary folders behind", async () => {
		const root = project("success");
		const result = await runCapture({ root });
		expect(result.errors).toEqual([]);
		expect(result.exitCode).toBe(0);
		expect(result.app).toBe("example");
		expect(result.index?.screenshots).toHaveLength(4);
		expect(
			readIndex(root)
				.screenshots.map((record) => record.file)
				.sort()
		).toEqual(["window/dark/home.png", "window/dark/settings.png", "window/home.png", "window/settings.png"]);
		expect(fs.readdirSync(path.join(root, "out")).sort()).toEqual(["captures"]);
		expect(fs.existsSync(path.join(root, "out", ".capture.lock"))).toBe(false);
	});

	it("keeps the old output when a new run fails its checks", async () => {
		const root = project("failed-keeps-old");
		const first = await runCapture({ root });
		expect(first.exitCode).toBe(0);
		const before = readIndex(root);

		process.env.EXAMPLE_BREAK = "blank";
		const failed = await runCapture({ root });
		expect(failed.exitCode).toBe(1);
		expect(failed.errors.join("\n")).toContain("the picture is blank");
		expect(readIndex(root).finishedAt).toBe(before.finishedAt);
		const rejected = failed.errors.at(-1)?.replace("The rejected pictures are in ", "") ?? "";
		expect(fs.readdirSync(rejected).length).toBeGreaterThan(0);

		delete process.env.EXAMPLE_BREAK;
		expect((await runCapture({ root })).exitCode).toBe(0);
		expect(fs.existsSync(rejected)).toBe(false);
	});

	it("a filtered run replaces only its screens and keeps the others", async () => {
		const root = project("filtered");
		await runCapture({ root });
		const filtered = await runCapture({ devices: ["window"], only: ["home"], root, themes: ["light"] });
		expect(filtered.exitCode).toBe(0);
		const names = readIndex(root)
			.screenshots.map((record) => `${record.theme}/${record.screen}`)
			.sort();
		expect(names).toEqual(["dark/home", "dark/settings", "light/home", "light/settings"]);
	});

	it("a run without journeys replaces an existing videos folder without a crash", async () => {
		// An empty videos folder is what makes the swap run with nothing copied into the temporary folder.
		const root = project("old-videos");
		expect((await runCapture({ root })).exitCode).toBe(0);
		fs.mkdirSync(path.join(root, "out", "videos"));

		const result = await runCapture({ root });
		expect(result.errors).toEqual([]);
		expect(result.exitCode).toBe(0);
		expect(fs.readdirSync(path.join(root, "out", "videos"))).toEqual([]);
	});

	it("reports an unknown device, theme, or screen and starts nothing", async () => {
		const root = project("bad-filters");
		const result = await runCapture({ devices: ["phone"], only: ["nope"], root, themes: ["sepia"] });
		expect(result.exitCode).toBe(2);
		expect(result.errors).toEqual([
			'Unknown device "phone". Use window.',
			'Unknown theme "sepia". Use light, dark.',
			'Unknown screen or journey "nope". Use home, settings.',
		]);
		expect(fs.existsSync(path.join(root, "out"))).toBe(false);
	});

	it("refuses to run while another capture holds the lock", async () => {
		const root = project("locked");
		fs.mkdirSync(path.join(root, "out"), { recursive: true });
		fs.writeFileSync(path.join(root, "out", ".capture.lock"), `${process.pid}\n`);
		const result = await runCapture({ root });
		expect(result.exitCode).toBe(1);
		expect(result.errors).toEqual([`Another capture is running for example (process ${process.pid}).`]);
		expect(fs.existsSync(path.join(root, "out", ".capture.lock"))).toBe(true);
	});

	it("takes over a stale lock left by a process that is gone", async () => {
		const root = project("stale-lock");
		fs.mkdirSync(path.join(root, "out"), { recursive: true });
		fs.writeFileSync(path.join(root, "out", ".capture.lock"), "2147483646\n");
		const result = await runCapture({ root });
		expect(result.errors).toEqual([]);
		expect(result.exitCode).toBe(0);
	});

	it("exits 2 when the project root is not a folder, or has no capture.yaml", async () => {
		const notFolder = await runCapture({ root: path.join(base, "does-not-exist") });
		expect(notFolder.exitCode).toBe(2);
		expect(notFolder.errors[0]).toContain("is not a folder");

		const empty = path.join(base, "empty");
		fs.mkdirSync(empty, { recursive: true });
		const noYaml = await runCapture({ root: empty });
		expect(noYaml.exitCode).toBe(2);
		expect(noYaml.errors[0]).toContain("No capture.yaml found");
	});

	it("exits 2 when the named app has no capture.yaml", async () => {
		const root = project("named");
		const result = await runCapture({ app: "other", root });
		expect(result.exitCode).toBe(2);
		expect(result.errors[0]).toContain('No capture.yaml has app "other"');
	});

	it("exits 2 when the capture.yaml does not load", async () => {
		const root = path.join(base, "broken");
		fs.mkdirSync(root, { recursive: true });
		fs.writeFileSync(path.join(root, "capture.yaml"), "version: 9\n");
		const result = await runCapture({ root });
		expect(result.exitCode).toBe(2);
		expect(result.errors[0]).toMatch(PATTERN_1);
		expect(result.appFile).toBe(path.join(root, "capture.yaml"));
	});

	it("exits 130 when the run is interrupted by Ctrl-C, and 143 when it is terminated", async () => {
		const interrupted = new AbortController();
		interrupted.abort("SIGINT");
		const interruptedRoot = project("interrupted");
		expect((await runCapture({ root: interruptedRoot, signal: interrupted.signal })).exitCode).toBe(130);

		const terminated = new AbortController();
		terminated.abort("SIGTERM");
		const terminatedRoot = project("terminated");
		expect((await runCapture({ root: terminatedRoot, signal: terminated.signal })).exitCode).toBe(143);
	});

	it("stops a run that is already in progress when it is aborted", async () => {
		const root = project("abort-midway");
		const controller = new AbortController();
		setTimeout(() => controller.abort("SIGINT"), 150);
		const result = await runCapture({ root, signal: controller.signal });
		expect([130, 0]).toContain(result.exitCode);
		expect(fs.existsSync(path.join(root, "out", ".capture.lock"))).toBe(false);
	});

	it("keeps a file in the output folder that the old index never listed", async () => {
		const root = project("unlisted");
		await runCapture({ root });
		fs.writeFileSync(path.join(root, "out", "captures", "window", "notes.txt"), "kept by hand");
		const result = await runCapture({ root });
		expect(result.errors).toEqual([]);
		expect(result.exitCode).toBe(0);
		expect(fs.readFileSync(path.join(root, "out", "captures", "window", "notes.txt"), "utf8")).toBe("kept by hand");
	});

	it("treats an unreadable old index as no previous output, and replaces it", async () => {
		const root = project("garbage-index");
		fs.mkdirSync(path.join(root, "out", "captures"), { recursive: true });
		fs.writeFileSync(path.join(root, "out", "captures", "index.json"), "{not json");
		const result = await runCapture({ root });
		expect(result.exitCode).toBe(0);
		expect(readIndex(root).schema).toBe(1);
	});

	it("treats a lock held by a process it cannot signal as a running capture", async () => {
		const root = project("eperm-lock");
		fs.mkdirSync(path.join(root, "out"), { recursive: true });
		fs.writeFileSync(path.join(root, "out", ".capture.lock"), "1\n");
		const result = await runCapture({ root });
		expect(result.exitCode).toBe(1);
		expect(result.errors[0]).toContain("Another capture is running for example (process 1).");
	});
});

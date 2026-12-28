import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ShotJobPlan } from "../checks.ts";
import type { CaptureConfig } from "../config/index.ts";
import type { ProgramRunner } from "../devices/program.ts";
import type { CommandExit, RunCommandOptions, startCommand } from "../run-command.ts";
import type { JourneyJobPlan } from "../video/journeys.ts";
import type { VhsRunOptions } from "./vhs.ts";
import { preflightVhs, runVhsDevice } from "./vhs.ts";

let dir = "";

beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "capture-vhs-"));
});

afterEach(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

const answer =
	(stdout: string, status = 0): ProgramRunner =>
	() => ({ status, stderr: "boom", stdout });

const config = (env: Record<string, string> = {}): CaptureConfig =>
	({ demo: { env }, timeouts: { overall: 60_000, step: 10_000 } }) as unknown as CaptureConfig;

const screen = { open: "top", sameAs: [], sameInThemes: false, steps: [{ waitFor: { text: "Ready" } }], waitMs: 0 };
const jobs = [{ file: "term/home.png", name: "home", screen, theme: "light" }] as unknown as ShotJobPlan[];
const journeys = [
	{ journey: { steps: [{ open: "top" }, { press: "q" }] }, name: "tour", outputs: [], theme: "dark" },
] as unknown as JourneyJobPlan[];

type Behaviour = {
	code?: number | null;
	lines?: string[];
	noFile?: boolean;
	spawnError?: Error;
	status?: string;
	timedOut?: boolean;
};

/** A `vhs` that writes what a real one would, without a terminal. */
const fakeVhs = (behaviour: Behaviour = {}) => {
	const calls: RunCommandOptions[] = [];
	const start = ((options: RunCommandOptions) => {
		calls.push(options);
		const folder = options.cwd ?? "";
		const tape = fs.readFileSync(path.join(folder, "job.tape"), "utf8");
		if (behaviour.noFile !== true) {
			fs.writeFileSync(path.join(folder, tape.includes("Output video.mp4") ? "video.mp4" : "shot.png"), "data");
		}
		if (behaviour.status !== undefined) {
			fs.writeFileSync(path.join(folder, "status"), behaviour.status);
		}
		for (const line of behaviour.lines ?? []) {
			options.onLine?.(line, "stdout");
		}
		const exit: CommandExit = {
			code: behaviour.code === undefined ? 0 : behaviour.code,
			signal: null,
			timedOut: behaviour.timedOut === true,
			...(behaviour.spawnError === undefined ? {} : { spawnError: behaviour.spawnError }),
		};
		return { done: Promise.resolve(exit), stop: () => undefined };
	}) as unknown as typeof startCommand;
	return { calls, start };
};

const run = (vhs: ReturnType<typeof fakeVhs>, options: Partial<VhsRunOptions> = {}) =>
	runVhsDevice({
		capturesDir: path.join(dir, "captures"),
		config: config(),
		device: "term",
		deviceConfig: { kind: "terminal", size: [80, 24] },
		jobs,
		programs: answer("2.5\n"),
		rawDir: path.join(dir, "raw"),
		root: dir,
		start: vhs.start,
		tempDir: path.join(dir, "temp"),
		...options,
	});

describe("preflightVhs", () => {
	it("accepts VHS 2", () => {
		expect(() => preflightVhs(answer("vhs version 2.0.1\n"))).not.toThrow();
	});

	it.each([
		["an old VHS", answer("vhs version v0.7.2\n")],
		["a failing VHS", answer("vhs version 2.0.1", 1)],
		["no VHS", (() => ({ error: "ENOENT", status: null, stderr: "", stdout: "" })) as ProgramRunner],
	])("asks for an install with %s", (_name, programs) => {
		expect(() => preflightVhs(programs)).toThrow("Run: brew install vhs");
	});
});

describe("runVhsDevice", () => {
	it("runs each job in its own folder with an empty HOME and all colours, and collects the files", async () => {
		const vhs = fakeVhs();

		const result = await run(vhs, { journeys });

		expect(vhs.calls.map((call) => path.basename(call.cwd ?? ""))).toEqual(["term-s1", "term-j1"]);
		const env = vhs.calls[0]?.env ?? {};
		expect(env.HOME).toBe(path.join(dir, "temp", "vhs", "term-s1", "home"));
		expect(env.CAPTURE_STATE_DIR).toBe(env.HOME);
		expect([env.COLORTERM, env.DEMO, env.NO_COLOR, env.FORCE_COLOR, env.CI]).toEqual([
			"truecolor",
			"true",
			undefined,
			undefined,
			undefined,
		]);
		expect(fs.existsSync(path.join(dir, "captures", "term", "home.png"))).toBe(true);
		expect(result.shots).toEqual([expect.objectContaining({ file: "term/home.png", name: "home", theme: "light" })]);
		expect(result.recordings[0]?.recording).toEqual({
			file: path.join(dir, "raw", "term-j1.mp4"),
			seconds: 2.5,
			startSeconds: 0,
		});
	});

	it("lets demo.env set HOME", async () => {
		const vhs = fakeVhs();

		await run(vhs, { config: config({ HOME: "/made-up" }) });

		expect(vhs.calls[0]?.env?.HOME).toBe("/made-up");
		expect(vhs.calls[0]?.env?.CAPTURE_STATE_DIR).toBe("/made-up");
	});

	it("names the screen, the step and the text that never appeared, and logs what was on screen", async () => {
		const logged: string[] = [];
		const vhs = fakeVhs({
			code: 1,
			lines: ["Wait 10000ms Screen Ready", 'failed: timeout waiting for "Screen Ready"', "> top", "recording failed"],
		});

		await expect(run(vhs, { log: (line) => logged.push(line) })).rejects.toThrow(
			'term/light/home, step 1 (waitFor): "Ready" did not appear within 10000 ms'
		);
		expect(logged).toContain("> top");
	});

	it.each([
		["the command failed", { code: 1, status: "127\n" }, "term/light/home, open: the command exited with status 127"],
		["the command failed before the picture", { status: "2" }, "exited with status 2"],
		["vhs failed", { code: 1, lines: ["parser: 1 error(s)", ""] }, "term/light/home: vhs failed: parser: 1 error(s)"],
		["vhs said nothing", { code: 1 }, "vhs failed: status 1"],
		["vhs did not start", { spawnError: new Error("spawn vhs ENOENT") }, "term/light/home: spawn vhs ENOENT"],
		["vhs took too long", { code: null, timedOut: true }, "not finished within 60000 ms (timeouts.overall)"],
		["no picture was made", { noFile: true }, "term/light/home: vhs made no picture"],
	])("fails when %s", async (_name, behaviour, message) => {
		await expect(run(fakeVhs(behaviour))).rejects.toThrow(message);
	});

	it("does not count a program that the closing terminal stopped", async () => {
		await expect(run(fakeVhs({ status: "129" }))).resolves.toBeDefined();
	});

	it("fails when the length of a video cannot be read", async () => {
		await expect(run(fakeVhs(), { jobs: [], journeys, programs: answer("", 1) })).rejects.toThrow("ffprobe cannot read");
	});

	it("needs a size", async () => {
		await expect(run(fakeVhs(), { deviceConfig: { kind: "terminal" } })).rejects.toThrow("needs a size");
	});

	it("stops when the run is stopped", async () => {
		const before = new AbortController();
		before.abort();
		const vhs = fakeVhs();

		await expect(run(vhs, { signal: before.signal })).rejects.toMatchObject({ name: "AbortError" });
		expect(vhs.calls).toHaveLength(0);

		const during = new AbortController();
		const slow = fakeVhs();
		const start = ((options: RunCommandOptions) => {
			const command = slow.start(options);
			during.abort();
			return command;
		}) as typeof startCommand;
		await expect(run(slow, { signal: during.signal, start })).rejects.toMatchObject({ name: "AbortError" });
	});
});

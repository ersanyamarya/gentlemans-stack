import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { planShotJobs } from "../checks.ts";
import type { CaptureConfig, DeviceConfig } from "../config/index.ts";
import { loadConfig } from "../config/index.ts";
import { planJourneyJobs } from "../video/journeys.ts";
import type { HarnessRunOptions } from "./harness.ts";
import { runHarnessDevice } from "./harness.ts";

const PATTERN_1 = /^window: the harness sent a line that is not valid JSON: CAPTURE \{not json/u;
const PATTERN_2 = /^window: the harness sent an invalid "shot" event:/u;
const PATTERN_3 = /^window: could not start the harness: /u;

const example = path.resolve(import.meta.dirname, "../../../examples/harness");

/** A harness that reads the plan, then runs `body` with the parsed plan and a `emit` function in scope. */
const fakeHarness = (body: string): string => `
const fs = require("node:fs");
const plan = JSON.parse(fs.readFileSync(process.env.CAPTURE_PLAN_FILE, "utf8"));
const emit = (event) => process.stdout.write("CAPTURE " + JSON.stringify({ run: plan.run, ...event }) + "\\n");
const raw = (text) => process.stdout.write(text + "\\n");
${body}
`;

const honest = fakeHarness(`
for (const job of plan.jobs) emit({ type: "shot", job: job.id });
emit({ type: "done", jobs: plan.jobs.length });
`);

let tempDir = "";
let baseConfig: CaptureConfig;

beforeAll(() => {
	tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "capture-harness-"));
	baseConfig = loadConfig(path.join(example, "capture.yaml"), example, "capture.yaml");
});

afterAll(() => {
	fs.rmSync(tempDir, { force: true, recursive: true });
});

const runWith = (
	script: string,
	overrides: {
		journeys?: HarnessRunOptions["journeys"];
		programs?: HarnessRunOptions["programs"];
		overallMs?: number;
		signal?: AbortSignal;
		command?: string;
		log?: (line: string) => void;
	} = {}
): ReturnType<typeof runHarnessDevice> => {
	const config: CaptureConfig = {
		...baseConfig,
		harness: {
			args: ["-e", script],
			command: overrides.command ?? process.execPath,
			cwd: ".",
			steps: [...(baseConfig.harness?.steps ?? [])],
			targets: [...(baseConfig.harness?.targets ?? [])],
		},
		timeouts: { ...baseConfig.timeouts, overall: overrides.overallMs ?? baseConfig.timeouts.overall },
	};
	const jobs = planShotJobs(config.screens, config.devices, config.themes, {});
	const deviceConfig = config.devices.window as DeviceConfig;
	const capturesDir = path.join(tempDir, `captures-${Math.random().toString(36).slice(2)}`);
	return runHarnessDevice({
		app: config.app,
		capturesDir,
		config,
		device: "window",
		deviceConfig,
		jobs,
		...(overrides.journeys === undefined ? {} : { journeys: overrides.journeys }),
		...(overrides.programs === undefined ? {} : { programs: overrides.programs }),
		root: example,
		run: "r1",
		tempDir,
		...(overrides.signal === undefined ? {} : { signal: overrides.signal }),
		...(overrides.log === undefined ? {} : { log: (line) => overrides.log?.(line) }),
	});
};

const messageOf = async (promise: Promise<unknown>): Promise<string> => {
	try {
		await promise;
	} catch (error) {
		return error instanceof Error ? error.message : String(error);
	}
	throw new Error("expected the harness run to fail");
};

describe("harness driver", () => {
	it("returns one shot per planned job when the events arrive in plan order", async () => {
		const result = await runWith(honest);
		expect(result.shots).toHaveLength(4);
		expect(result.shots.map((shot) => shot.file)).toEqual([
			"window/home.png",
			"window/settings.png",
			"window/dark/home.png",
			"window/dark/settings.png",
		]);
		for (const shot of result.shots) {
			expect(shot.shotBy).toBe("harness");
			expect(shot.takenAt).toEqual(expect.any(String));
		}
	});

	it("passes the harness log lines that are not protocol events to the log", async () => {
		const lines: string[] = [];
		await runWith(
			fakeHarness(`
raw("starting up");
for (const job of plan.jobs) emit({ type: "shot", job: job.id });
emit({ type: "done", jobs: plan.jobs.length });
`),
			{
				log: (line) => lines.push(line),
			}
		);
		expect(lines).toContain("starting up");
	});

	it("fails with the step when the harness reports an error for a step", async () => {
		const message = await messageOf(
			runWith(
				fakeHarness(`emit({ type: "error", code: "target-not-found", job: plan.jobs[0].id, message: "no element", step: 0 });`)
			)
		);
		expect(message).toBe("window/light/home, step 1 (waitFor): no element");
	});

	it("names the open step when the error is for opening the screen", async () => {
		const message = await messageOf(
			runWith(fakeHarness(`emit({ type: "error", code: "unknown-open", job: plan.jobs[0].id, message: "no screen", step: -1 });`))
		);
		expect(message).toBe("window/light/home, open: no screen");
	});

	it("reports an error without a step, and an error with an unknown step, plainly", async () => {
		expect(await messageOf(runWith(fakeHarness(`emit({ type: "error", code: "x", message: "broken" });`)))).toBe("window: broken");
		expect(
			await messageOf(runWith(fakeHarness(`emit({ type: "error", code: "x", job: plan.jobs[0].id, message: "odd", step: 9 });`)))
		).toBe("window/light/home, step 10 (unknown): odd");
		expect(await messageOf(runWith(fakeHarness(`emit({ type: "error", code: "x", job: "nope", message: "gone" });`)))).toBe(
			"window: gone"
		);
	});

	it("fails when the harness is silent past the time limit for the whole run", async () => {
		const message = await messageOf(runWith(fakeHarness("setTimeout(() => {}, 60000);"), { overallMs: 300 }));
		expect(message).toBe("window: not finished within 300 ms (timeouts.overall)");
	});

	it("fails when the harness exits before it says done", async () => {
		expect(await messageOf(runWith(fakeHarness("process.exit(0);")))).toBe(
			'window: the harness ended without "done" (exit code 0)'
		);
	});

	it("fails on a line that is not valid JSON", async () => {
		expect(await messageOf(runWith(fakeHarness(`raw("CAPTURE {not json");`)))).toMatch(PATTERN_1);
	});

	it("fails on an event the protocol does not allow", async () => {
		expect(await messageOf(runWith(fakeHarness(`emit({ type: "shot" });`)))).toMatch(PATTERN_2);
	});

	it("fails when an event for a later job comes first", async () => {
		expect(await messageOf(runWith(fakeHarness(`emit({ type: "shot", job: plan.jobs[1].id }); process.stdin.resume();`)))).toBe(
			"window: expected shot for home, got shot for settings"
		);
	});

	it("fails when done arrives before every job has a shot", async () => {
		expect(await messageOf(runWith(fakeHarness(`emit({ type: "done", jobs: 4 });`)))).toBe(
			"window: expected shot for home, got done"
		);
	});

	it("fails when done reports a different number of jobs", async () => {
		const script = fakeHarness(`
for (const job of plan.jobs) emit({ type: "shot", job: job.id });
emit({ type: "done", jobs: 3 });
`);
		expect(await messageOf(runWith(script))).toBe("window: expected done for 4 jobs, got done for 3 jobs");
	});

	it("fails when an event comes after done", async () => {
		const script = fakeHarness(`
for (const job of plan.jobs) emit({ type: "shot", job: job.id });
emit({ type: "done", jobs: plan.jobs.length });
emit({ type: "shot", job: plan.jobs[0].id });
`);
		expect(await messageOf(runWith(script))).toBe("window: expected done for all jobs, got shot for home");
	});

	it("fails when the harness exits non-zero after done", async () => {
		const script = fakeHarness(`
for (const job of plan.jobs) emit({ type: "shot", job: job.id });
emit({ type: "done", jobs: plan.jobs.length });
process.exitCode = 3;
`);
		expect(await messageOf(runWith(script))).toBe("window: the harness reported done but exited with code 3");
	});

	it("fails when the harness is killed by a signal after done", async () => {
		const script = fakeHarness(`
for (const job of plan.jobs) emit({ type: "shot", job: job.id });
emit({ type: "done", jobs: plan.jobs.length });
process.kill(process.pid, "SIGKILL");
`);
		expect(await messageOf(runWith(script))).toBe("window: the harness reported done but exited with signal SIGKILL");
	});

	it("fails when the harness command cannot be started", async () => {
		expect(await messageOf(runWith(honest, { command: path.join(tempDir, "no-such-binary") }))).toMatch(PATTERN_3);
	});

	it("stops the harness when the run is aborted, and rejects with the abort error", async () => {
		const controller = new AbortController();
		const pending = runWith(fakeHarness("setTimeout(() => {}, 60000);"), { signal: controller.signal });
		setTimeout(() => controller.abort(), 200);
		const error = await pending.then(
			() => null,
			(caught: unknown) => caught as Error
		);
		expect(error?.name).toBe("AbortError");
	});

	it("does not start when the run is already aborted", async () => {
		const controller = new AbortController();
		controller.abort();
		await expect(runWith(honest, { signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
	});
});

describe("runHarnessDevice with a journey", () => {
	it("gives the harness a folder for frames and returns them as a recording", async () => {
		const journeys = [
			{
				name: "tour",
				outputs: [{ device: "window", profile: "web-clip", theme: "light" }],
				steps: [{ open: "home" }, { waitFor: { id: "x" } }],
			},
		] as unknown as CaptureConfig["journeys"];
		// Any PNG with more than one colour will do.
		const frame = await sharp({ create: { background: "#fff", channels: 4, height: 4, width: 4 } })
			.composite([{ input: { create: { background: "#000", channels: 4, height: 4, width: 2 } }, left: 0, top: 0 }])
			.png()
			.toBuffer();
		const script = fakeHarness(`
for (const job of plan.jobs) {
	if (job.type === "shot") { emit({ type: "shot", job: job.id }); continue; }
	emit({ type: "journey-start", job: job.id });
	for (const name of ["000000.png", "000001.png"]) fs.writeFileSync(job.framesDir + "/" + name, Buffer.from("${frame.toString("base64")}", "base64"));
	emit({ type: "journey-end", job: job.id, frames: 2 });
}
emit({ type: "done", jobs: plan.jobs.length });
`);
		const result = await runWith(script, {
			journeys: planJourneyJobs(journeys, baseConfig.devices, {}),
			programs: () => ({ status: 0, stderr: "", stdout: "" }),
		});

		expect(result.recordings?.map(({ job, recording }) => [job.name, recording.seconds])).toEqual([["tour", 2 / 30]]);
	});
});

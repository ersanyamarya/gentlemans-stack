import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ProgramResult, ProgramRunner } from "../devices/program.ts";
import { createScrcpyRecorder } from "./scrcpy-recorder.ts";

const ok: ProgramResult = { status: 0, stderr: "", stdout: "" };
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

let dir = "";
let clock = 0;

beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "scrcpy-spec-"));
	clock = 0;
});

afterEach(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

/**
 * Stands in for `scrcpy`: prints each line, touches `ready` in the test folder, then runs until SIGINT, as scrcpy does.
 * A shell can take over a second to start under load, so a test waits for `ready` and not for a fixed time.
 */
const standIn = (lines: readonly string[]): string => {
	const file = path.join(dir, "scrcpy");
	const says = lines.map((line) => `echo "${line}"`).join("\n");
	const script = `#!/bin/sh\ntrap 'exit 0' INT\n${says}\ntouch "${path.join(dir, "ready")}"\nwhile :; do sleep 0.1; done\n`;
	fs.writeFileSync(file, script, { mode: 0o755 });
	return file;
};

/** Waits until the stand-in has printed its lines, then a moment more so the recorder has read them. */
const ready = async (): Promise<void> => {
	const marker = path.join(dir, "ready");
	const started = Date.now();
	while (!fs.existsSync(marker) && Date.now() - started < 10_000) {
		// biome-ignore lint/performance/noAwaitInLoops: polling is one check after another, by design
		await wait(20);
	}
	await wait(100);
};

/** Records the ffmpeg calls, and answers with `answer`. */
const ffmpeg = (answer: ProgramResult = ok) => {
	const calls: { args: readonly string[]; command: string }[] = [];
	const programs: ProgramRunner = (command, args) => {
		calls.push({ args, command });
		return answer;
	};
	return { calls, programs };
};

const DEVICE_LINE = "Device: [server] Pixel_7 (Android 16)";

describe("scrcpy recorder", () => {
	it("cuts the clip to start when the lead ends, measured from the first frame", async () => {
		const { calls, programs } = ffmpeg();
		const recorder = createScrcpyRecorder({
			command: standIn([DEVICE_LINE]),
			leadMs: 1000,
			now: () => clock,
			programs,
			serial: "emulator-5554",
		});
		const file = path.join(dir, "journey.mp4");
		recorder.start(file);
		await ready();
		clock = 3000;
		const made = await recorder.end("iphone/light/tour");
		// The lead ends at 1000 ms; the first frame came 200 ms after the Device line, which was printed at 0 ms.
		expect(made).toEqual({ file: `${file}.mkv`, seconds: 2, startSeconds: 0.8 });
		expect(calls).toEqual([
			{
				args: [
					"-v",
					"error",
					"-y",
					"-i",
					`${file}.raw.mkv`,
					"-c",
					"copy",
					"-bsf:v",
					"h264_metadata=matrix_coefficients=1:colour_primaries=1:transfer_characteristics=1",
					`${file}.mkv`,
				],
				command: "ffmpeg",
			},
		]);
	});

	it("removes the raw recording once it is tagged", async () => {
		const raw = path.join(dir, "journey.mp4.raw.mkv");
		fs.writeFileSync(raw, "raw");
		const recorder = createScrcpyRecorder({
			command: standIn([DEVICE_LINE]),
			leadMs: 1000,
			now: () => clock,
			programs: ffmpeg().programs,
			serial: "emulator-5554",
		});
		recorder.start(path.join(dir, "journey.mp4"));
		await ready();
		clock = 2000;
		await recorder.end("iphone/light/tour");
		expect(fs.existsSync(raw)).toBe(false);
	});

	it("fails when the recorder started after the lead ended, and says to run it again", async () => {
		const { calls, programs } = ffmpeg();
		const recorder = createScrcpyRecorder({
			command: standIn([DEVICE_LINE]),
			leadMs: 500,
			now: () => clock,
			programs,
			serial: "emulator-5554",
		});
		recorder.start(path.join(dir, "journey.mp4"));
		clock = 5000;
		await ready();
		await expect(recorder.end("iphone/light/tour")).rejects.toThrow(
			"iphone/light/tour: the recorder started too late; run it again"
		);
		expect(calls).toHaveLength(0);
	});

	it("fails the same way when scrcpy never prints a device line", async () => {
		const recorder = createScrcpyRecorder({
			command: standIn(["Recording started"]),
			leadMs: 0,
			now: () => clock,
			programs: ffmpeg().programs,
			serial: "emulator-5554",
		});
		recorder.start(path.join(dir, "journey.mp4"));
		await ready();
		await expect(recorder.end("iphone/light/tour")).rejects.toThrow("the recorder started too late; run it again");
	});

	it("says ffmpeg's last words when it cannot read the recording", async () => {
		const stderr = `${"x".repeat(500)} moov atom not found`;
		const recorder = createScrcpyRecorder({
			command: standIn([DEVICE_LINE]),
			leadMs: 1000,
			now: () => clock,
			programs: ffmpeg({ status: 1, stderr, stdout: "" }).programs,
			serial: "emulator-5554",
		});
		recorder.start(path.join(dir, "journey.mp4"));
		await ready();
		clock = 2000;
		const message = await recorder.end("iphone/light/tour").then(
			() => "",
			(error: Error) => error.message
		);
		expect(message.startsWith("iphone/light/tour: ffmpeg could not read the recording: ")).toBe(true);
		expect(message).toContain("moov atom not found");
		// Only the last 400 characters of ffmpeg's words are kept.
		expect(message.length).toBeLessThanOrEqual("iphone/light/tour: ffmpeg could not read the recording: ".length + 400);
	});

	it("says why ffmpeg could not start", async () => {
		const recorder = createScrcpyRecorder({
			command: standIn([DEVICE_LINE]),
			leadMs: 1000,
			now: () => clock,
			programs: ffmpeg({ error: "spawn ffmpeg ENOENT", status: null, stderr: "", stdout: "" }).programs,
			serial: "emulator-5554",
		});
		recorder.start(path.join(dir, "journey.mp4"));
		await ready();
		clock = 2000;
		await expect(recorder.end("iphone/light/tour")).rejects.toThrow("ffmpeg could not read the recording: spawn ffmpeg ENOENT");
	});

	it("has nothing to end when it never started, and nothing to stop", async () => {
		const recorder = createScrcpyRecorder({ leadMs: 0, programs: ffmpeg().programs, serial: "emulator-5554" });
		await expect(recorder.end("x")).rejects.toThrow("x: no recording was running");
		await expect(recorder.stop()).resolves.toBeUndefined();
	});

	it("stops a running recording without making a clip, and then has nothing to end", async () => {
		const { calls, programs } = ffmpeg();
		const recorder = createScrcpyRecorder({
			command: standIn([DEVICE_LINE]),
			leadMs: 0,
			now: () => clock,
			programs,
			serial: "emulator-5554",
		});
		recorder.start(path.join(dir, "journey.mp4"));
		await ready();
		await expect(recorder.stop()).resolves.toBeUndefined();
		expect(calls).toHaveLength(0);
		await expect(recorder.end("iphone/light/tour")).rejects.toThrow("iphone/light/tour: no recording was running");
	});
});

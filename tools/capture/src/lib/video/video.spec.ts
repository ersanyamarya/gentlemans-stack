import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProgramRunner } from "../devices/program.ts";
import { buildJourneyJobs, buildPlanJobs, cleanPlanJobs } from "../drivers/plan-jobs.ts";
import { encodeArgs, encodeVideo } from "./encode.ts";
import { joinFrames } from "./frames.ts";
import { makeVideos, planJourneyJobs } from "./journeys.ts";
import { createMacRecorder } from "./mac-recorder.ts";
import { outputSeconds, outputSize, videoProfile } from "./profiles.ts";
import { createSimulatorRecorder } from "./simulator-recorder.ts";

const PHONE = { height: 2622, width: 1206 };
const store = videoProfile("app-store-iphone", {});
const clip = videoProfile("web-clip", {});
const gif = videoProfile("gif", {});

let dir = "";
let light: Buffer;
let dark: Buffer;

const picture = (left: string, right: string): Promise<Buffer> =>
	sharp({ create: { background: left, channels: 4, height: 20, width: 20 } })
		.composite([{ input: { create: { background: right, channels: 4, height: 20, width: 10 } }, left: 0, top: 0 }])
		.png()
		.toBuffer();

beforeAll(async () => {
	light = await picture("#ffffff", "#000000");
	dark = await picture("#000000", "#ffffff");
});
beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "video-spec-"));
});
afterEach(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

type Made = { audio?: boolean; codec?: string; duration: number; fps?: string; height: number; width: number };

/** Answers as ffmpeg and ffprobe would: the source is `source`, anything in `dir/out` is `made`. */
const programs =
	(made: Made, source = PHONE, frames: () => Buffer[] = () => [light, dark]): ProgramRunner =>
	(command, args) => {
		const file = args.at(-1) as string;
		const ok = { status: 0, stderr: "", stdout: "" };
		if (command === "ffprobe") {
			const isSource = file.endsWith("raw.mp4");
			const video = {
				avg_frame_rate: isSource ? "60/1" : (made.fps ?? "30/1"),
				codec_name: made.codec ?? "h264",
				codec_type: "video",
				pix_fmt: "yuv420p",
				...(isSource ? source : { height: made.height, width: made.width }),
			};
			const audio = !isSource && made.audio === true ? [{ channels: 2, codec_name: "aac", codec_type: "audio" }] : [];
			return { ...ok, stdout: JSON.stringify({ format: { duration: String(made.duration) }, streams: [video, ...audio] }) };
		}
		if (file.endsWith("%04d.png")) {
			for (const [index, frame] of frames().entries()) {
				fs.writeFileSync(file.replace("%04d", String(index + 1).padStart(4, "0")), frame);
			}
		} else {
			fs.writeFileSync(file, file.endsWith("last.png") ? (frames().at(-1) as Buffer) : "video");
		}
		return ok;
	};

const recording = { file: "raw.mp4", seconds: 20, startSeconds: 1.5 };

describe("profiles", () => {
	it("knows which profiles are App Store previews, through extends too", () => {
		expect(store.store).toBe(true);
		expect(clip.store).toBe(false);
		expect(videoProfile("mine", { mine: { extends: "app-store-iphone" } }).store).toBe(true);
		expect(() => videoProfile("nothing", {})).toThrow('unknown profile "nothing"');
	});

	it("sizes a video to the profile, keeping the shape when only one side is set", () => {
		expect(outputSize(store, PHONE, "t")).toEqual({ height: 1920, width: 886 });
		expect(outputSize(clip, PHONE, "t")).toEqual({ height: 1566, width: 720 });
		expect(outputSize(clip, { height: 800, width: 400 }, "t")).toEqual({ height: 800, width: 400 });
	});

	it("refuses a source that is too small or would lose too much", () => {
		expect(() => outputSize(store, { height: 1000, width: 500 }, "t/s")).toThrow(
			"t/s: the source is 500x1000, smaller than 886x1920"
		);
		expect(() => outputSize(store, { height: 2000, width: 2000 }, "t/s")).toThrow("% when cropped to 886x1920");
		expect(outputSize({ ...store, fit: "contain" }, { height: 2000, width: 2000 }, "t")).toEqual({ height: 1920, width: 886 });
	});

	it("fails a short video and a long preview, and cuts a long clip", () => {
		expect(() => outputSeconds(store, 10, "t/s")).toThrow("t/s: is 10.0 s, must be 15 to 30 s; change the waits in the journey");
		expect(() => outputSeconds(store, 31, "t/s")).toThrow("must be 15 to 30 s");
		expect(outputSeconds(gif, 20, "t/g")).toBe(15);
		expect(outputSeconds(clip, 20, "t/c")).toBe(20);
	});
});

describe("encoding", () => {
	it("adds a silent stereo track to a preview, none to a clip, and a palette to a gif", () => {
		const size = { height: 1920, width: 886 };
		const preview = encodeArgs(store, size, recording, 20, "out.mp4").join(" ");
		expect(preview).toContain("anullsrc=channel_layout=stereo");
		expect(preview).toContain("-level 4.0");
		expect(preview).toContain("trim=start=1.500:duration=20.000");
		expect(encodeArgs(clip, size, recording, 20, "out.mp4")).toContain("-an");
		expect(encodeArgs(gif, size, recording, 15, "out.gif").join(" ")).toContain("palettegen");
		expect(encodeArgs({ ...store, fit: "contain" }, size, recording, 20, "o").join(" ")).toContain("pad=886:1920");
	});

	const encode = (made: Made, profile = store) =>
		encodeVideo({ clip: "tour/x", outDir: path.join(dir, "out"), profile, programs: programs(made), recording });

	it("describes what it made, and writes a poster when the profile has one", () => {
		const made = encode({ audio: true, duration: 20, height: 1920, width: 886 });
		expect(made).toMatchObject({ audioCodec: "aac", durationSeconds: 20, height: 1920, poster: null, width: 886 });
		const web = encode({ duration: 20, height: 1566, width: 720 }, clip);
		expect(web.poster).toBe(path.join(dir, "out", "web-clip.jpg"));
	});

	it.each([
		["width", { audio: true, duration: 20, height: 1920, width: 884 }],
		["fps", { audio: true, duration: 20, fps: "25/1", height: 1920, width: 886 }],
		["length", { audio: true, duration: 19, height: 1920, width: 886 }],
		["codec", { audio: true, codec: "hevc", duration: 20, height: 1920, width: 886 }],
		["audio codec", { duration: 20, height: 1920, width: 886 }],
	])("fails when the result has the wrong %s", (property, made) => {
		expect(() => encode(made)).toThrow(`tour/x: ${property} is`);
	});

	it("fails when ffmpeg does", () => {
		const failing: ProgramRunner = () => ({ status: 1, stderr: "no such file", stdout: "" });
		expect(() => encodeVideo({ clip: "tour/x", outDir: dir, profile: store, programs: failing, recording })).toThrow(
			"tour/x: ffprobe failed: no such file"
		);
	});
});

const journey = {
	name: "tour",
	outputs: [
		{ device: "iphone", profile: "web-clip", theme: "dark" as const },
		{ device: "iphone", profile: "gif", theme: "dark" as const },
		{ device: "iphone", profile: "web-clip", theme: "light" as const },
	],
	steps: [{ open: "/" }, { wait: 1000 }],
};
const devices = { iphone: { kind: "ios-simulator" as const, simulator: "iphone" } };
const config = { profiles: {} } as never;

describe("journeys", () => {
	it("records once per device and theme, light first, with every output of that recording", () => {
		const jobs = planJourneyJobs([journey], devices, {});
		expect(jobs.map((job) => [job.theme, job.outputs.map((output) => output.profile)])).toEqual([
			["light", ["web-clip"]],
			["dark", ["web-clip", "gif"]],
		]);
		expect(planJourneyJobs([journey], devices, { only: ["other"] })).toEqual([]);
		expect(planJourneyJobs([journey], devices, { themes: ["dark"] })).toHaveLength(1);
		expect(planJourneyJobs([journey], devices, { devices: ["macos"] })).toEqual([]);
	});

	it("opens before filming, and runs each theme's screenshots before its journeys", () => {
		const jobs = buildJourneyJobs(planJourneyJobs([journey], devices, {}), 10_000);
		expect(jobs[0]).toMatchObject({ id: "j1", open: "/", steps: [{ wait: 1000 }], type: "journey" });
		const shot = { screen: { open: "/", steps: [], waitMs: 0 }, theme: "dark" } as never;
		const plan = cleanPlanJobs(buildPlanJobs([shot], 10_000), jobs);
		expect(plan.map((job) => [job.theme, job.type])).toEqual([
			["light", "journey"],
			["dark", "shot"],
			["dark", "journey"],
		]);
	});

	const make = (made: Made, frames: () => Buffer[]) => {
		const [job] = planJourneyJobs([journey], devices, { themes: ["light"] });
		return makeVideos({
			config,
			programs: programs(made, PHONE, frames),
			recordings: [{ job: job as never, recording }],
			sampleDir: path.join(dir, "samples"),
			videosDir: path.join(dir, "out"),
		});
	};
	const good = { duration: 20, height: 1566, width: 720 };

	it("lists each video relative to captures/", async () => {
		const { failures, records } = await make(good, () => [light, dark]);
		expect(failures).toEqual([]);
		expect(records[0]).toMatchObject({
			file: "../videos/tour/web-clip.mp4",
			journey: "tour",
			poster: "../videos/tour/web-clip.jpg",
			theme: "light",
		});
	});

	it("fails a video in which nothing moves, or a frame is blank", async () => {
		expect((await make(good, () => [light, light])).failures).toEqual(["iphone/light/tour: nothing moves in the video"]);
		const white = await sharp({ create: { background: "#ffffff", channels: 4, height: 20, width: 20 } })
			.png()
			.toBuffer();
		expect((await make(good, () => [white, light])).failures).toEqual(["iphone/light/tour: blank in the video"]);
	});
});

describe("simulator recorder", () => {
	/** Stands in for `xcrun simctl io recordVideo`: says it started, and ends on SIGINT. A shell starts fast under load. */
	const standIn = (says: string): string => {
		const file = path.join(dir, "simctl");
		fs.writeFileSync(file, `#!/bin/sh\ntrap 'exit 0' INT\necho "${says}" >&2\nwhile :; do sleep 0.1; done\n`, { mode: 0o755 });
		return file;
	};
	/** Records with a clock the test moves, after the stand-in's line has arrived: a slow start cannot fail it. */
	const record = async (says: string, leadMs: number) => {
		let time = 0;
		let asked = 0;
		const now = (): number => {
			asked += 1;
			return time;
		};
		const recorder = createSimulatorRecorder({ command: standIn(says), leadMs, now, udid: "u" });
		recorder.start(path.join(dir, "raw.mp4"));
		if (says === "Recording started") {
			time = 100;
			await vi.waitFor(
				() => {
					if (asked < 2) {
						throw new Error("the line has not arrived");
					}
				},
				{ timeout: 15_000 }
			);
		}
		time = 2000;
		return recorder.end("iphone/light/tour");
	};

	it("cuts the clip to start when the lead ends", async () => {
		const made = await record("Recording started", 1500);
		expect(made.startSeconds).toBeCloseTo(1.4);
		expect(made.seconds).toBeCloseTo(0.5);
	}, 20_000);

	it("fails when the recorder was not running when the lead ended", async () => {
		await expect(record("starting", 500)).rejects.toThrow("iphone/light/tour: the recorder started too late; run it again");
	}, 20_000);

	it("has nothing to end or stop when it never started", async () => {
		const recorder = createSimulatorRecorder({ leadMs: 0, udid: "u" });
		await expect(recorder.end("x")).rejects.toThrow("x: no recording was running");
		await expect(recorder.stop()).resolves.toBeUndefined();
	});
});

describe("Mac recorder", () => {
	it("moves the pointer out of the picture before it records", async () => {
		const scripts: string[] = [];
		const answers: ProgramRunner = (_command, args) => {
			scripts.push(args.join(" "));
			return { status: 0, stderr: "", stdout: "" };
		};
		const recorder = createMacRecorder({ command: "true", leadMs: 0, processName: "App", programs: answers, size: [1440, 810] });

		recorder.start(path.join(dir, "raw.mov"));
		await recorder.stop();

		expect(scripts.at(-1)).toContain("CGWarpMouseCursorPosition");
	});

	const record = async (length: string, resize = 0, leadMs = 100) => {
		const file = path.join(dir, "screencapture");
		fs.writeFileSync(file, `#!/bin/sh\ntrap 'exit 0' INT\nwhile :; do sleep 0.05; done\n`, { mode: 0o755 });
		const answers: ProgramRunner = (command) => ({ status: command === "osascript" ? resize : 0, stderr: "", stdout: length });
		const recorder = createMacRecorder({ command: file, leadMs, processName: "App", programs: answers, size: [1440, 810] });
		recorder.start(path.join(dir, "raw.mov"));
		await new Promise((resolve) => setTimeout(resolve, 400));
		return recorder.end("macos/light/tour");
	};

	it("works out the start from the length of the file", async () => {
		const made = await record("0.5");
		expect(made.startSeconds).toBeGreaterThan(0);
		expect(made.seconds).toBeGreaterThan(0.2);
	});

	it("fails when nothing was recorded, the recording began late or the window cannot be sized", async () => {
		await expect(record("")).rejects.toThrow("macos/light/tour: nothing was recorded. Allow Screen Recording");
		await expect(record("0.1")).rejects.toThrow("the recorder started too late");
		await expect(record("0.5", 1)).rejects.toThrow("Could not resize the window");
	});

	it("has nothing to end or stop when it never started", async () => {
		const recorder = createMacRecorder({ leadMs: 0, processName: "App", size: [1, 1] });
		await expect(recorder.end("x")).rejects.toThrow("x: no recording was running");
		await expect(recorder.stop()).resolves.toBeUndefined();
	});
});

describe("frames", () => {
	const write = (frames: Record<string, Buffer>): string => {
		const folder = path.join(dir, "frames");
		fs.mkdirSync(folder, { recursive: true });
		for (const [name, frame] of Object.entries(frames)) {
			fs.writeFileSync(path.join(folder, name), frame);
		}
		return folder;
	};
	const join = (folder: string, reported: number | undefined, status = 0) =>
		joinFrames({
			dir: folder,
			file: path.join(dir, "out", "j1.mp4"),
			fps: 30,
			label: "window/light/tour",
			programs: () => ({ status, stderr: "bad input", stdout: "" }),
			reported,
		});

	it("joins numbered frames into a recording of their length", async () => {
		const made = await join(write({ "000000.png": light, "000001.png": dark, "000002.png": light }), 3);
		expect(made).toEqual({ file: path.join(dir, "out", "j1.mp4"), seconds: 0.1, startSeconds: 0 });
	});

	it("fails without frames, or when the count differs from the harness's", async () => {
		await expect(join(path.join(dir, "none"), 1)).rejects.toThrow("window/light/tour: the harness saved no frames");
		await expect(join(write({ "000000.png": light }), 2)).rejects.toThrow("reported 2 frames and saved 1");
		await expect(join(write({}), undefined)).rejects.toThrow("reported no frames and saved 1");
	});

	it("fails on a gap, a blank frame, a different size or a failed join", async () => {
		await expect(join(write({ "000000.png": light, "000002.png": dark }), 2)).rejects.toThrow("frame 000001.png is missing");
		fs.rmSync(path.join(dir, "frames"), { recursive: true });
		const blank = await sharp({ create: { background: "#000000", channels: 4, height: 20, width: 20 } })
			.png()
			.toBuffer();
		await expect(join(write({ "000000.png": light, "000001.png": blank }), 2)).rejects.toThrow("frame 000001.png is blank");
		const small = await sharp(light).extract({ height: 10, left: 0, top: 0, width: 20 }).png().toBuffer();
		await expect(join(write({ "000001.png": small }), 2)).rejects.toThrow("000001.png is 20x10, the first is 20x20");
		fs.rmSync(path.join(dir, "frames"), { recursive: true });
		await expect(join(write({ "000000.png": light }), 1, 1)).rejects.toThrow("ffmpeg failed: bad input");
	});
});

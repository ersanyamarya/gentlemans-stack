import fs from "node:fs";
import type { ProgramRunner } from "../devices/program.ts";
import { runProgram } from "../devices/program.ts";
import type { RunningCommand } from "../run-command.ts";
import { startCommand } from "../run-command.ts";
import type { Recording } from "./encode.ts";

/** SPEC 6.6: how long a recorder gets to finish its file after SIGINT. */
const FINISH_MS = 10_000;
/** From scrcpy 5.1's `Device:` line to the first frame on an emulator. */
const FIRST_FRAME_MS = 200;
/** scrcpy can tag its stream with a colour matrix ffmpeg cannot filter; this says BT.709 instead. */
const BT709 = "h264_metadata=matrix_coefficients=1:colour_primaries=1:transfer_characteristics=1";

export type ScrcpyRecorderOptions = {
	/** "scrcpy" in a real run; tests put a stand-in here. */
	command?: string;
	/** The harness holds this long after `journey-start`; the clip begins when the hold ends. */
	leadMs: number;
	/** The clock, for tests. */
	now?: () => number;
	/** Runs ffmpeg; the default runs it. */
	programs?: ProgramRunner;
	serial: string;
};

type Running = { command: RunningCommand; file: string; startedAt: number | undefined; toldAt: number };

/** SPEC 6.7: records an emulator with `scrcpy` from `journey-start` to `journey-end`, one journey at a time. */
export const createScrcpyRecorder = (options: ScrcpyRecorderOptions) => {
	const now = options.now ?? Date.now;
	const programs = options.programs ?? runProgram;
	let running: Running | undefined;

	const finish = async (current: Running): Promise<void> => {
		current.command.kill("SIGINT");
		const timer = setTimeout(() => current.command.kill("SIGKILL"), FINISH_MS);
		await current.command.done.finally(() => clearTimeout(timer));
	};

	return {
		/** Ends the journey's recording and says which part of the file is the journey. */
		end: async (label: string): Promise<Recording> => {
			const endedAt = now();
			const current = running;
			running = undefined;
			if (current === undefined) {
				throw new Error(`${label}: no recording was running`);
			}
			await finish(current);
			const from = current.toldAt + options.leadMs;
			if (current.startedAt === undefined || current.startedAt > from) {
				throw new Error(`${label}: the recorder started too late; run it again`);
			}
			const file = `${current.file}.mkv`;
			const tagged = programs("ffmpeg", [
				"-v",
				"error",
				"-y",
				"-i",
				`${current.file}.raw.mkv`,
				"-c",
				"copy",
				"-bsf:v",
				BT709,
				file,
			]);
			if (tagged.error !== undefined || tagged.status !== 0) {
				throw new Error(`${label}: ffmpeg could not read the recording: ${(tagged.error ?? tagged.stderr).slice(-400)}`);
			}
			fs.rmSync(`${current.file}.raw.mkv`, { force: true });
			return { file, seconds: (endedAt - from) / 1000, startSeconds: (from - current.startedAt) / 1000 };
		},
		start: (file: string): void => {
			const current: Running = {
				command: startCommand({
					args: [
						"-s",
						options.serial,
						"--no-playback",
						"--no-audio",
						"--no-window",
						`--record=${file}.raw.mkv`,
						"--record-format=mkv",
					],
					command: options.command ?? "scrcpy",
					killGraceMs: FINISH_MS,
					onLine: (line) => {
						// Its own "Recording started" line stays in a buffer until it ends; this one comes at once.
						if (line.includes("Device:")) {
							current.startedAt ??= now() + FIRST_FRAME_MS;
						}
					},
				}),
				file,
				startedAt: undefined,
				toldAt: now(),
			};
			running = current;
		},
		/** For a run that failed in the middle of a journey. */
		stop: async (): Promise<void> => {
			const current = running;
			running = undefined;
			if (current !== undefined) {
				await finish(current);
			}
		},
	};
};

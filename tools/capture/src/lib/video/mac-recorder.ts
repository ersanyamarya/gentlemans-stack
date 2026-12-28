import { parkPointer, resizeWindow } from "../devices/mac-window.ts";
import type { ProgramRunner } from "../devices/program.ts";
import { runProgram, terminalName } from "../devices/program.ts";
import type { RunningCommand } from "../run-command.ts";
import { startCommand } from "../run-command.ts";
import type { Recording } from "./encode.ts";

/** SPEC 6.6: how long a recorder gets to finish its file after SIGINT. */
const FINISH_MS = 10_000;
/** Where `resizeWindow` puts the window, in points. */
const ORIGIN = { x: 0, y: 40 };

export type MacRecorderOptions = {
	/** The recording program. "screencapture" in a real run; tests put a stand-in here. */
	command?: string;
	leadMs: number;
	/** The clock, for tests. */
	now?: () => number;
	processName: string;
	/** Runs osascript and ffprobe. */
	programs?: ProgramRunner;
	/** The window's size, in points. */
	size: readonly [number, number];
};

type Running = { command: RunningCommand; file: string; toldAt: number };

/**
 * SPEC 6.7: records the rectangle of a Mac window. `screencapture -v` does not say when it began, so the start is the time it
 * was stopped less the length of the file. Needs Screen Recording permission.
 */
export const createMacRecorder = (options: MacRecorderOptions) => {
	const now = options.now ?? Date.now;
	const programs = options.programs ?? runProgram;
	let running: Running | undefined;

	const finish = async (current: Running): Promise<void> => {
		current.command.kill("SIGINT");
		const timer = setTimeout(() => current.command.kill("SIGKILL"), FINISH_MS);
		await current.command.done.finally(() => clearTimeout(timer));
	};

	return {
		end: async (label: string): Promise<Recording> => {
			const endedAt = now();
			const current = running;
			running = undefined;
			if (current === undefined) {
				throw new Error(`${label}: no recording was running`);
			}
			await finish(current);
			const probe = programs("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", current.file]);
			const length = Number(probe.stdout.trim());
			if (probe.status !== 0 || !(length > 0)) {
				throw new Error(
					`${label}: nothing was recorded. Allow Screen Recording for ${terminalName()} in System Settings > Privacy & Security.`
				);
			}
			const from = current.toldAt + options.leadMs;
			const startSeconds = (from - (endedAt - length * 1000)) / 1000;
			if (startSeconds < 0) {
				throw new Error(`${label}: the recorder started too late; run it again`);
			}
			return { file: current.file, seconds: (endedAt - from) / 1000, startSeconds };
		},
		start: (file: string): void => {
			const toldAt = now();
			const [width, height] = options.size;
			const problem = resizeWindow(options.processName, options.size, programs);
			if (problem !== undefined) {
				throw new Error(problem);
			}
			parkPointer(programs);
			running = {
				command: startCommand({
					args: ["-x", "-v", `-R${ORIGIN.x},${ORIGIN.y},${width},${height}`, file],
					command: options.command ?? "screencapture",
					killGraceMs: FINISH_MS,
				}),
				file,
				toldAt,
			};
		},
		stop: async (): Promise<void> => {
			const current = running;
			running = undefined;
			if (current !== undefined) {
				await finish(current);
			}
		},
	};
};

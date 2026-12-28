import type { RunningCommand } from "../run-command.ts";
import { startCommand } from "../run-command.ts";
import type { Recording } from "./encode.ts";

/** SPEC 6.6: how long a recorder gets to finish its file after SIGINT. */
const FINISH_MS = 10_000;

export type SimulatorRecorderOptions = {
	/** The program that runs `simctl`. "xcrun" in a real run; tests put a stand-in here. */
	command?: string;
	/** The harness holds this long after `journey-start`; the clip begins when the hold ends. */
	leadMs: number;
	/** The clock, for tests. */
	now?: () => number;
	udid: string;
};

type Running = { command: RunningCommand; file: string; startedAt: number | undefined; toldAt: number };

/** SPEC 6.7: records a simulator from `journey-start` to `journey-end`, one journey at a time. */
export const createSimulatorRecorder = (options: SimulatorRecorderOptions) => {
	const now = options.now ?? Date.now;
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
			return { file: current.file, seconds: (endedAt - from) / 1000, startSeconds: (from - current.startedAt) / 1000 };
		},
		start: (file: string): void => {
			const current: Running = {
				command: startCommand({
					args: ["simctl", "io", options.udid, "recordVideo", "--codec=h264", "--force", file],
					command: options.command ?? "xcrun",
					killGraceMs: FINISH_MS,
					onLine: (line) => {
						if (line.includes("Recording started")) {
							current.startedAt = now();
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

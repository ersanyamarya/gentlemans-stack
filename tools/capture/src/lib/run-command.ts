import type { ChildProcess } from "node:child_process";
import { spawn } from "node:child_process";

export type Stream = "stderr" | "stdout";

export type RunCommandOptions = {
	/** Executable arguments. Without `args`, `command` runs through `/bin/sh -c`. */
	args?: readonly string[];
	command: string;
	cwd?: string;
	env?: NodeJS.ProcessEnv;
	/** How long to wait after SIGTERM before SIGKILL when stopping. Default 5000 ms. */
	killGraceMs?: number;
	onLine?: (line: string, stream: Stream) => void;
	/** Stop the process after this long and resolve with `timedOut: true`. */
	timeoutMs?: number;
};

export type CommandExit = {
	code: number | null;
	signal: NodeJS.Signals | null;
	spawnError?: Error;
	timedOut: boolean;
};

export type RunningCommand = {
	/** The process group leader. */
	readonly child: ChildProcess;
	readonly done: Promise<CommandExit>;
	/** Send a signal to the whole process group now. */
	kill: (signal?: NodeJS.Signals) => void;
	/** SIGTERM the whole process group, wait up to `killGraceMs`, then SIGKILL it. */
	stop: () => void;
};

export type CommandRunner = (options: RunCommandOptions) => Promise<CommandExit>;

const isPosix = process.platform !== "win32";
const activeChildren = new Set<ChildProcess>();

export const killProcessGroup = (child: ChildProcess, signal: NodeJS.Signals): void => {
	const { pid } = child;
	if (pid === undefined) {
		return;
	}
	try {
		if (isPosix) {
			process.kill(-pid, signal);
		} else {
			child.kill(signal);
		}
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ESRCH") {
			child.kill(signal);
		}
	}
};

/** Send a signal to every running command's process group at once (the second Ctrl-C). */
export const killAll = (signal: NodeJS.Signals = "SIGKILL"): void => {
	for (const child of activeChildren) {
		killProcessGroup(child, signal);
	}
};

/** Start a command as the leader of its own process group and stream its lines as they arrive. */
export const startCommand = (options: RunCommandOptions): RunningCommand => {
	const { command, args, cwd, env, onLine, timeoutMs } = options;
	const graceMs = options.killGraceMs ?? 5000;
	const file = args === undefined ? "/bin/sh" : command;
	const argv = args === undefined ? ["-c", command] : [...args];
	const child = spawn(file, argv, {
		cwd,
		detached: isPosix,
		env: env ?? process.env,
		stdio: ["ignore", "pipe", "pipe"],
	});
	activeChildren.add(child);

	let settled = false;
	let timedOut = false;
	let timeoutTimer: NodeJS.Timeout | undefined;
	let graceTimer: NodeJS.Timeout | undefined;

	const clearTimers = (): void => {
		if (timeoutTimer !== undefined) {
			clearTimeout(timeoutTimer);
		}
		if (graceTimer !== undefined) {
			clearTimeout(graceTimer);
		}
		timeoutTimer = undefined;
		graceTimer = undefined;
	};

	const forceKillLater = (): void => {
		if (graceTimer !== undefined) {
			return;
		}
		graceTimer = setTimeout(() => {
			killProcessGroup(child, "SIGKILL");
		}, graceMs);
		graceTimer.unref();
	};

	const stop = (): void => {
		if (settled) {
			return;
		}
		killProcessGroup(child, "SIGTERM");
		forceKillLater();
	};

	const kill = (signal: NodeJS.Signals = "SIGTERM"): void => {
		if (!settled) {
			killProcessGroup(child, signal);
		}
	};

	if (timeoutMs !== undefined) {
		timeoutTimer = setTimeout(() => {
			if (settled) {
				return;
			}
			timedOut = true;
			stop();
		}, timeoutMs);
	}

	const done = new Promise<CommandExit>((resolve) => {
		const buffers: Record<Stream, string> = { stderr: "", stdout: "" };

		const emit = (stream: Stream, chunk: Buffer): void => {
			if (onLine === undefined) {
				return;
			}
			const combined = buffers[stream] + chunk.toString("utf8");
			let start = 0;
			let newline = combined.indexOf("\n", start);
			while (newline >= 0) {
				let line = combined.slice(start, newline);
				if (line.endsWith("\r")) {
					line = line.slice(0, -1);
				}
				onLine(line, stream);
				start = newline + 1;
				newline = combined.indexOf("\n", start);
			}
			buffers[stream] = combined.slice(start);
		};

		child.stdout?.on("data", (chunk: Buffer) => emit("stdout", chunk));
		child.stderr?.on("data", (chunk: Buffer) => emit("stderr", chunk));

		const finish = (exit: Omit<CommandExit, "timedOut">): void => {
			if (settled) {
				return;
			}
			settled = true;
			activeChildren.delete(child);
			clearTimers();
			for (const stream of ["stdout", "stderr"] as const) {
				const rest = buffers[stream];
				if (rest.length > 0 && onLine !== undefined) {
					onLine(rest.endsWith("\r") ? rest.slice(0, -1) : rest, stream);
				}
			}
			resolve({ ...exit, timedOut });
		};

		child.on("error", (error: Error) => {
			finish({ code: null, signal: null, spawnError: error });
		});
		child.on("close", (code, signal) => {
			finish({ code, signal });
		});
	});

	return { child, done, kill, stop };
};

export const runCommand: CommandRunner = (options) => startCommand(options).done;

/** Format an exit for error messages: `exit code 1` or `signal SIGTERM`. */
export const describeExit = (exit: Pick<CommandExit, "code" | "signal">): string =>
	exit.code === null ? `signal ${exit.signal ?? "unknown"}` : `exit code ${exit.code}`;

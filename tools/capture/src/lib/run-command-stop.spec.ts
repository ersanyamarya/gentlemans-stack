import type { ChildProcess } from "node:child_process";
import { describe, expect, it } from "vitest";
import { describeExit, killAll, killProcessGroup, runCommand, startCommand } from "./run-command.ts";

const hang = "setInterval(() => {}, 1000)";
const ignoreTerm = 'process.on("SIGTERM", () => {}); console.log("ready"); setInterval(() => {}, 1000);';

describe("process groups", () => {
	it("does nothing for a child that has no process ID", () => {
		let called = false;
		const child = {
			kill: () => {
				called = true;
			},
			pid: undefined,
		} as unknown as ChildProcess;
		killProcessGroup(child, "SIGTERM");
		expect(called).toBe(false);
	});

	it("ignores a group that is already gone", () => {
		let called = false;
		const child = {
			kill: () => {
				called = true;
			},
			pid: 2_147_483_646,
		} as unknown as ChildProcess;
		killProcessGroup(child, "SIGTERM");
		expect(called).toBe(false);
	});

	it("stops every running command with killAll", async () => {
		const running = startCommand({ args: ["-e", hang], command: process.execPath });
		killAll("SIGKILL");
		const exit = await running.done;
		expect(exit.signal).toBe("SIGKILL");
		expect(describeExit(exit)).toBe("signal SIGKILL");
	});
});

describe("starting and stopping a command", () => {
	it("stops with SIGTERM, then SIGKILL after the grace period when the command ignores SIGTERM", async () => {
		const lines: string[] = [];
		const running = startCommand({
			args: ["-e", ignoreTerm],
			command: process.execPath,
			killGraceMs: 150,
			onLine: (line) => lines.push(line),
		});
		await new Promise((resolve) => setTimeout(resolve, 300));
		running.stop();
		running.stop();
		const exit = await running.done;
		expect(exit.signal).toBe("SIGKILL");
		expect(lines).toContain("ready");
	});

	it("kills a command by hand with the given signal, and does nothing after it has ended", async () => {
		const running = startCommand({ args: ["-e", hang], command: process.execPath });
		running.kill("SIGINT");
		const exit = await running.done;
		expect(exit.signal).toBe("SIGINT");
		running.kill();
		running.stop();
	});

	it("stops a command that exceeds its timeout and reports it as timed out", async () => {
		const exit = await runCommand({ args: ["-e", hang], command: process.execPath, timeoutMs: 150 });
		expect(exit.timedOut).toBe(true);
		expect(exit.signal).toBe("SIGTERM");
	});

	it("reports a command that cannot start, with a spawn error and no exit code", async () => {
		const exit = await runCommand({ args: [], command: "/no/such/program-capture-test" });
		expect(exit.spawnError).toBeInstanceOf(Error);
		expect(exit.code).toBeNull();
		expect(describeExit(exit)).toBe("signal unknown");
	});

	it("sends the last line without a newline, and strips a carriage return from each line", async () => {
		const lines: string[] = [];
		await runCommand({
			args: ["-e", 'process.stdout.write("one\\r\\ntwo\\r"); process.stderr.write("err\\n")'],
			command: process.execPath,
			onLine: (line, stream) => lines.push(`${stream}:${line}`),
		});
		expect(lines).toEqual(expect.arrayContaining(["stdout:one", "stdout:two", "stderr:err"]));
	});

	it("runs a shell command with no output callback", async () => {
		const exit = await runCommand({ command: "true" });
		expect(exit.code).toBe(0);
	});

	it("describes an exit by its code", () => {
		expect(describeExit({ code: 2, signal: null })).toBe("exit code 2");
	});
});

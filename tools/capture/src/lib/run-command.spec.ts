import { describe, expect, it } from "vitest";
import { describeExit, runCommand, startCommand } from "./run-command.ts";

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe("run-command", () => {
	it("streams stdout and stderr lines and reports the exit code", async () => {
		const lines: [string, string][] = [];
		const exit = await runCommand({
			args: ["-e", 'console.log("one"); console.error("two"); console.log("three"); process.exit(3)'],
			command: process.execPath,
			onLine: (line, stream) => lines.push([stream, line]),
		});
		expect(lines).toHaveLength(3);
		expect(lines).toContainEqual(["stdout", "one"]);
		expect(lines).toContainEqual(["stderr", "two"]);
		expect(lines).toContainEqual(["stdout", "three"]);
		expect(lines.map(([stream, line]) => (stream === "stdout" ? line : null)).filter(Boolean)).toEqual(["one", "three"]);
		expect(exit.code).toBe(3);
		expect(exit.timedOut).toBe(false);
		expect(describeExit(exit)).toBe("exit code 3");
	});

	it("runs a command through /bin/sh when args is omitted", async () => {
		const exit = await runCommand({ command: 'printf "plain\\n"' });
		expect(exit.code).toBe(0);
	});

	it("times out and stops the process", async () => {
		const started = Date.now();
		const exit = await runCommand({
			args: ["-e", "setInterval(() => {}, 1000)"],
			command: process.execPath,
			killGraceMs: 100,
			timeoutMs: 100,
		});
		expect(exit.timedOut).toBe(true);
		expect(Date.now() - started).toBeLessThan(3000);
	});

	it("stop kills the whole process group, not only the shell", async () => {
		let grandchild = 0;
		const running = startCommand({
			command: `${JSON.stringify(process.execPath)} -e "const {spawn}=require('child_process');const c=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});console.log('CHILD '+c.pid);setInterval(()=>{},1000)"`,
			killGraceMs: 100,
			onLine: (line) => {
				if (line.startsWith("CHILD ")) {
					grandchild = Number(line.slice(6));
				}
			},
		});
		for (let index = 0; index < 50 && grandchild === 0; index += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: the test waits between polls, one after another
			await sleep(20);
		}
		expect(grandchild).toBeGreaterThan(0);
		running.stop();
		await running.done;
		await sleep(50);
		expect(() => process.kill(grandchild, 0)).toThrow();
	});

	it("resolves with spawnError when the program is missing", async () => {
		const exit = await runCommand({ args: ["-e", "1"], command: "/definitely/not/a/program" });
		expect(exit.spawnError).toBeDefined();
		expect(exit.code).toBeNull();
	});

	it("kills immediately with kill(SIGKILL)", async () => {
		const running = startCommand({ args: ["-e", "setInterval(() => {}, 1000)"], command: process.execPath });
		running.kill("SIGKILL");
		const exit = await running.done;
		expect(exit.signal).toBe("SIGKILL");
		expect(describeExit(exit)).toBe("signal SIGKILL");
	});
});

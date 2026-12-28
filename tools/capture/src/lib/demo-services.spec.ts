import net from "node:net";
import { describe, expect, it } from "vitest";
import type { ServiceConfig } from "./config/index.ts";
import { mergeEnv, portIsFree, servicePorts, startDemoServices } from "./demo-services.ts";

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const service = (overrides: Partial<ServiceConfig> & Pick<ServiceConfig, "ready">): ServiceConfig => ({
	command: process.execPath,
	cwd: ".",
	env: {},
	ports: [],
	timeoutMs: 5000,
	...overrides,
});

const freePort = (): Promise<number> =>
	new Promise((resolve, reject) => {
		const server = net.createServer();
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			const port = typeof address === "object" && address !== null ? address.port : 0;
			server.close(() => resolve(port));
		});
	});

describe("demo services", () => {
	it("merges env layers and removes null variables", () => {
		expect(mergeEnv({ A: "1", B: "2" }, { A: null, C: "3" }, { C: "4", D: null })).toEqual({ B: "2", C: "4" });
	});

	it("collects ports from ports, env URLs and ready.url", () => {
		const item = service({
			env: { API_URL: "http://localhost:4100/api", OTHER: "not a url" },
			ports: [4101],
			ready: { url: "http://127.0.0.1:4102/health" },
		});
		expect(servicePorts(item, { DEMO_API: "https://localhost:4103" }).sort()).toEqual([4100, 4101, 4102, 4103]);
	});

	it("starts a service that reports ready on a log line and stops it", async () => {
		const item = service({
			args: ["-e", 'console.log("listening on http://127.0.0.1:1"); setInterval(() => {}, 1000)'],
			ready: { log: "listening" },
		});
		const running = await startDemoServices({ root: process.cwd(), services: [item] });
		expect(running.problem()).toBeNull();
		await running.stop();
		expect(running.problem()).toBeNull();
	});

	it("starts a service that reports ready on a local URL", async () => {
		const port = await freePort();
		const script = `require("http").createServer((req,res)=>{res.end("ok")}).listen(${port},"127.0.0.1")`;
		const item = service({
			args: ["-e", script],
			ready: { url: `http://127.0.0.1:${port}/health` },
			timeoutMs: 5000,
		});
		expect(await portIsFree(port)).toBe(true);
		const running = await startDemoServices({ root: process.cwd(), services: [item] });
		expect(running.commands).toEqual([process.execPath]);
		expect(await portIsFree(port)).toBe(false);
		await running.stop();
		expect(await portIsFree(port)).toBe(true);
	});

	it("fails clearly when the port is already in use", async () => {
		const port = await freePort();
		const blocker = net.createServer();
		await new Promise<void>((resolve) => blocker.listen(port, "127.0.0.1", resolve));
		try {
			const item = service({
				args: ["-e", "setInterval(() => {}, 1000)"],
				ports: [port],
				ready: { log: "ready" },
			});
			await expect(startDemoServices({ root: process.cwd(), services: [item] })).rejects.toThrow(
				`Port ${port} is already in use, so "${process.execPath}" cannot start. Stop the other program first.`
			);
		} finally {
			await new Promise<void>((resolve) => blocker.close(() => resolve()));
		}
	});

	it("fails when the service is not ready in time", async () => {
		const item = service({
			args: ["-e", "setInterval(() => {}, 1000)"],
			ready: { log: "never printed" },
			timeoutMs: 200,
		});
		await expect(startDemoServices({ root: process.cwd(), services: [item] })).rejects.toThrow(
			`"${process.execPath}" was not ready within 200 ms (waiting for never printed)`
		);
	});

	it("fails when the service ends before it is ready", async () => {
		const item = service({
			args: ["-e", "process.exit(4)"],
			ready: { log: "ready" },
		});
		await expect(startDemoServices({ root: process.cwd(), services: [item] })).rejects.toThrow(
			`"${process.execPath}" stopped with exit code 4 before it was ready`
		);
	});

	it("reports a service that stops during the capture", async () => {
		const item = service({
			args: ["-e", 'console.log("ready"); setTimeout(() => process.exit(5), 50)'],
			ready: { log: "ready" },
		});
		const running = await startDemoServices({ root: process.cwd(), services: [item] });
		for (let index = 0; index < 50 && running.problem() === null; index += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: the test waits between polls, one after another
			await sleep(20);
		}
		expect(running.problem()).toBe(`"${process.execPath}" stopped during the capture (exit code 5)`);
		await running.stop();
	});

	it("stops services already started when a later one fails", async () => {
		const first = service({
			args: ["-e", 'console.log("first ready"); setInterval(() => {}, 1000)'],
			ready: { log: "first ready" },
		});
		const second = service({
			args: ["-e", "process.exit(1)"],
			ready: { log: "second ready" },
		});
		await expect(startDemoServices({ root: process.cwd(), services: [first, second] })).rejects.toThrow("before it was ready");
	});
});

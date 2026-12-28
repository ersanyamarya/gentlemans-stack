import http from "node:http";
import net from "node:net";
import { describe, expect, it } from "vitest";
import type { ServiceConfig } from "./config/index.ts";
import { mergeEnv, portIsFree, servicePorts, startDemoServices, urlAnswers } from "./demo-services.ts";

const service = (overrides: Partial<ServiceConfig> = {}): ServiceConfig => ({
	command: "node server.mjs",
	cwd: ".",
	env: {},
	ports: [],
	ready: { log: "ready" },
	timeoutMs: 5000,
	...overrides,
});

const listen = (): Promise<{ port: number; server: net.Server }> =>
	new Promise((resolve) => {
		const server = net.createServer();
		server.listen({ host: "127.0.0.1", port: 0 }, () => {
			const address = server.address();
			resolve({ port: typeof address === "object" && address !== null ? address.port : 0, server });
		});
	});

describe("mergeEnv", () => {
	it("lets later layers win, and drops a layer value that is null", () => {
		expect(mergeEnv({ A: "1", B: "2" }, { A: "x" }, { B: null, C: "3" })).toEqual({ A: "x", C: "3" });
	});
});

describe("service ports", () => {
	it("reads the explicit ports and the default port of each URL", () => {
		expect(servicePorts(service({ ports: [4000] }))).toEqual([4000]);
		expect(servicePorts(service({ env: { API: "http://localhost/api" } }))).toEqual([80]);
		expect(servicePorts(service({ env: { API: "https://localhost/api" } }))).toEqual([443]);
		expect(servicePorts(service({ env: { SOCKET: "ws://localhost" } }))).toEqual([80]);
		expect(servicePorts(service({ env: { SOCKET: "wss://localhost" } }))).toEqual([443]);
	});

	it("reads URLs from the demo env and the ready URL, and ignores values that are not local URLs", () => {
		const ports = servicePorts(
			service({ env: { NOTE: "not a url", WEB: "mailto:me@localhost" }, ready: { url: "http://localhost:3001/health" } }),
			{ DEMO_API: "http://localhost:3002", EMPTY: null }
		);
		expect(ports.sort()).toEqual([3001, 3002]);
		expect(servicePorts(service({ env: { ZERO: "http://localhost:0" } }))).toEqual([]);
	});
});

describe("port and URL checks", () => {
	it("reports a port that is in use, and a free one", async () => {
		const { port, server } = await listen();
		try {
			expect(await portIsFree(port)).toBe(false);
		} finally {
			server.close();
		}
		const free = await listen();
		const freePort = free.port;
		free.server.close();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(await portIsFree(freePort)).toBe(true);
	});

	it("reports whether a URL answers", async () => {
		const server = http.createServer((_request, response) => response.end("ok"));
		await new Promise<void>((resolve) => server.listen({ host: "127.0.0.1", port: 0 }, () => resolve()));
		const address = server.address();
		const port = typeof address === "object" && address !== null ? address.port : 0;
		try {
			expect(await urlAnswers(`http://127.0.0.1:${port}/`)).toBe(true);
		} finally {
			server.close();
		}
		expect(await urlAnswers("http://127.0.0.1:1/never")).toBe(false);
	});

	it("refuses to start a service on a port that another program is using", async () => {
		const { port, server } = await listen();
		try {
			await expect(
				startDemoServices({ root: process.cwd(), services: [service({ command: process.execPath, ports: [port] })] })
			).rejects.toThrow(`Port ${port} is already in use`);
		} finally {
			server.close();
		}
	});
});

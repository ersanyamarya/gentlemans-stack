import { createServer } from "node:net";
import { describe, expect, it } from "vitest";
import { findFreePort } from "./index";

// The ports here are below the range an operating system hands out on its own, so another process is unlikely to hold one.
const occupy = (port: number) =>
	new Promise<() => Promise<void>>((resolve) => {
		const server = createServer();
		server.listen(port, "127.0.0.1", () => resolve(() => new Promise((done) => server.close(() => done()))));
	});

describe("findFreePort", () => {
	it("returns the starting port when it is free", async () => {
		expect(await findFreePort({ from: 17_900, host: "127.0.0.1" })).toBe(17_900);
	});

	it("moves to the next port when the first is taken", async () => {
		const release = await occupy(17_910);
		try {
			expect(await findFreePort({ from: 17_910, host: "127.0.0.1" })).toBe(17_911);
		} finally {
			await release();
		}
	});

	it("skips ports already chosen for something else", async () => {
		expect(await findFreePort({ exclude: [17_930], from: 17_930, host: "127.0.0.1" })).toBe(17_931);
	});

	it("gives up after the attempts run out", async () => {
		const release = await occupy(17_920);
		try {
			await expect(findFreePort({ attempts: 1, from: 17_920, host: "127.0.0.1" })).rejects.toThrow("No free port");
		} finally {
			await release();
		}
	});
});

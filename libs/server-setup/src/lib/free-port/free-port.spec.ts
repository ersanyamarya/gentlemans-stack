import { createServer } from "node:net";
import { describe, expect, it } from "vitest";
import { findFreePort } from "./index";

const occupy = (port: number) =>
	new Promise<() => Promise<void>>((resolve) => {
		const server = createServer();
		server.listen(port, "127.0.0.1", () => resolve(() => new Promise((done) => server.close(() => done()))));
	});

describe("findFreePort", () => {
	it("returns the starting port when it is free", async () => {
		expect(await findFreePort({ from: 47_900, host: "127.0.0.1" })).toBe(47_900);
	});

	it("moves to the next port when the first is taken", async () => {
		const release = await occupy(47_910);
		try {
			expect(await findFreePort({ from: 47_910, host: "127.0.0.1" })).toBe(47_911);
		} finally {
			await release();
		}
	});

	it("skips ports already chosen for something else", async () => {
		expect(await findFreePort({ exclude: [47_930], from: 47_930, host: "127.0.0.1" })).toBe(47_931);
	});

	it("gives up after the attempts run out", async () => {
		const release = await occupy(47_920);
		try {
			await expect(findFreePort({ attempts: 1, from: 47_920, host: "127.0.0.1" })).rejects.toThrow("No free port");
		} finally {
			await release();
		}
	});
});

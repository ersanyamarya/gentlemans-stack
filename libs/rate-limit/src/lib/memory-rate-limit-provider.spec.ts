import { describe, expect, it } from "vitest";
import { createMemoryRateLimitProvider } from "./memory-rate-limit-provider.js";

describe("createMemoryRateLimitProvider", () => {
	it("counts hits within a window and reports when it resets", async () => {
		let currentTime = 1000;
		const provider = createMemoryRateLimitProvider({ now: () => currentTime });

		await expect(provider.hit("k", 500)).resolves.toEqual({ count: 1, resetAt: 1500 });
		currentTime = 1200;
		await expect(provider.hit("k", 500)).resolves.toEqual({ count: 2, resetAt: 1500 });
	});

	it("starts a fresh window once the previous one has ended", async () => {
		let currentTime = 0;
		const provider = createMemoryRateLimitProvider({ now: () => currentTime });
		await provider.hit("k", 100);
		await provider.hit("k", 100);

		currentTime = 100;

		await expect(provider.hit("k", 100)).resolves.toEqual({ count: 1, resetAt: 200 });
	});

	it("counts concurrent hits exactly", async () => {
		const provider = createMemoryRateLimitProvider();

		const results = await Promise.all(Array.from({ length: 20 }, () => provider.hit("k", 60_000)));

		expect(Math.max(...results.map((result) => result.count))).toBe(20);
	});
});

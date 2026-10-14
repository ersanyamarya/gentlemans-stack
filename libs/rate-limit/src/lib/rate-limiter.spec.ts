import { describe, expect, it } from "vitest";
import { createMemoryRateLimitProvider } from "./memory-rate-limit-provider.js";
import { createRateLimiter } from "./rate-limiter.js";

const setup = () => {
	let currentTime = 0;
	const now = () => currentTime;
	const limiter = createRateLimiter(createMemoryRateLimitProvider({ now }), now);
	return {
		advance: (ms: number) => {
			currentTime += ms;
		},
		limiter,
	};
};

describe("createRateLimiter", () => {
	it("allows hits up to the limit and blocks the next one", async () => {
		const { limiter } = setup();
		const input = { key: "route:ip:1", limit: 2, windowMs: 1000 };

		await expect(limiter.check(input)).resolves.toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
		await expect(limiter.check(input)).resolves.toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
		await expect(limiter.check(input)).resolves.toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
	});

	it("keeps blocking until the window resets, then allows again", async () => {
		const { advance, limiter } = setup();
		const input = { key: "route:ip:1", limit: 1, windowMs: 1000 };
		await limiter.check(input);
		advance(400);

		await expect(limiter.check(input)).resolves.toMatchObject({ allowed: false, retryAfterMs: 600 });
		advance(600);

		await expect(limiter.check(input)).resolves.toMatchObject({ allowed: true, remaining: 0 });
	});

	it("keeps separate keys from interfering", async () => {
		const { limiter } = setup();

		await limiter.check({ key: "a", limit: 1, windowMs: 1000 });

		await expect(limiter.check({ key: "b", limit: 1, windowMs: 1000 })).resolves.toMatchObject({ allowed: true });
	});

	it.each([
		[0, 1000],
		[1.5, 1000],
		[1, 0],
		[1, Number.NaN],
	])("rejects invalid limit %s and window %s", async (limit, windowMs) => {
		const { limiter } = setup();

		await expect(limiter.check({ key: "k", limit, windowMs })).rejects.toThrow(RangeError);
	});
});

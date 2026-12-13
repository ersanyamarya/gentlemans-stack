import { call, os } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";
import { createMemoryRateLimitProvider } from "./memory-rate-limit-provider.js";
import type { RateLimitContext, RateLimitMeta } from "./rate-limit.middleware.js";
import { createRateLimitMiddleware } from "./rate-limit.middleware.js";
import { createRateLimiter } from "./rate-limiter.js";

type TestContext = RateLimitContext & { ip: string | undefined };

const createContext = (overrides: Partial<TestContext> = {}): TestContext => ({
	ip: "203.0.113.7",
	logger: { error: vi.fn() },
	rateLimiter: createRateLimiter(createMemoryRateLimitProvider()),
	responseHeaders: new Headers(),
	...overrides,
});

const middleware = createRateLimitMiddleware<TestContext>({
	createLimitExceededError: ({ retryAfterSeconds }) => new Error(`Too many requests, retry in ${retryAfterSeconds}s`),
	resolveSubject: ({ context, dimension, input }) => {
		if (dimension === "ip") {
			return context.ip;
		}
		return typeof input === "object" && input !== null && "email" in input ? String(input.email) : undefined;
	},
});

const buildProcedure = (meta: RateLimitMeta, handler: () => unknown = () => "ok") =>
	os.$context<TestContext>().$meta<RateLimitMeta>({}).use(middleware).meta(meta).handler(handler);

const ipLimit = { rateLimit: { rules: [{ by: "ip", limit: 2, windowMs: 60_000 }] } } satisfies RateLimitMeta;

describe("createRateLimitMiddleware", () => {
	it("passes a procedure without rateLimit meta straight through", async () => {
		const handler = vi.fn(() => "ok");
		const procedure = buildProcedure({}, handler);

		await Promise.all(Array.from({ length: 5 }, () => call(procedure, undefined, { context: createContext() })));

		expect(handler).toHaveBeenCalledTimes(5);
	});

	it("refuses calls over the limit and sets Retry-After", async () => {
		const procedure = buildProcedure(ipLimit);
		const context = createContext();

		await expect(call(procedure, undefined, { context })).resolves.toBe("ok");
		await expect(call(procedure, undefined, { context })).resolves.toBe("ok");
		await expect(call(procedure, undefined, { context })).rejects.toThrow("Too many requests");

		expect(context.responseHeaders.get("retry-after")).toBe("60");
	});

	it("keeps separate clients in separate windows", async () => {
		const procedure = buildProcedure(ipLimit);
		const rateLimiter = createRateLimiter(createMemoryRateLimitProvider());

		await Promise.all(
			Array.from({ length: 2 }, () => call(procedure, undefined, { context: createContext({ ip: "198.51.100.1", rateLimiter }) }))
		);

		await expect(call(procedure, undefined, { context: createContext({ ip: "198.51.100.2", rateLimiter }) })).resolves.toBe("ok");
	});

	it("checks every listed dimension and refuses when any one is over", async () => {
		const procedure = buildProcedure({
			rateLimit: {
				rules: [
					{ by: "ip", limit: 5, windowMs: 60_000 },
					{ by: "email", limit: 1, windowMs: 60_000 },
				],
			},
		});
		const rateLimiter = createRateLimiter(createMemoryRateLimitProvider());

		await call(procedure, { email: "a@example.com" }, { context: createContext({ ip: "192.0.2.1", rateLimiter }) });

		await expect(
			call(procedure, { email: "a@example.com" }, { context: createContext({ ip: "192.0.2.2", rateLimiter }) })
		).rejects.toThrow("Too many requests");
	});

	it("skips a dimension whose subject cannot be resolved", async () => {
		const procedure = buildProcedure({ rateLimit: { rules: [{ by: "email", limit: 1, windowMs: 60_000 }] } });
		const context = createContext();

		await call(procedure, {}, { context });
		await expect(call(procedure, {}, { context })).resolves.toBe("ok");
	});

	it("lets requests through when the store fails on a fail-open procedure, and logs the failure", async () => {
		const failingStore = { check: vi.fn().mockRejectedValue(new Error("store down")) };
		const context = createContext({ rateLimiter: failingStore });
		const procedure = buildProcedure({
			rateLimit: { onStoreFailure: "open", rules: [{ by: "ip", limit: 1, windowMs: 60_000 }] },
		});

		await expect(call(procedure, undefined, { context })).resolves.toBe("ok");
		expect(context.logger.error).toHaveBeenCalledWith(
			"Rate limit store failed; letting the request through",
			expect.objectContaining({ dimension: "ip" })
		);
	});

	it("refuses requests when the store fails on a fail-closed procedure", async () => {
		const failingStore = { check: vi.fn().mockRejectedValue(new Error("store down")) };
		const procedure = buildProcedure({
			rateLimit: { onStoreFailure: "closed", rules: [{ by: "ip", limit: 1, windowMs: 60_000 }] },
		});

		await expect(call(procedure, undefined, { context: createContext({ rateLimiter: failingStore }) })).rejects.toThrow(
			"store down"
		);
	});

	it("refuses requests when the store fails and the procedure sets no onStoreFailure (the default)", async () => {
		const failingStore = { check: vi.fn().mockRejectedValue(new Error("store down")) };
		const procedure = buildProcedure(ipLimit);

		await expect(call(procedure, undefined, { context: createContext({ rateLimiter: failingStore }) })).rejects.toThrow(
			"store down"
		);
	});
});

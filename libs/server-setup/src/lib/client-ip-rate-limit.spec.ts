import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import type { RateLimitMeta } from "@gentlemans-stack/rate-limit/rate-limit.middleware";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { call, os } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";
import { createClientIpRateLimitMiddleware } from "./client-ip-rate-limit";
import type { RequestContext } from "./context";

const rateLimiter = () => createRateLimiter(createMemoryRateLimitProvider());

const contextFrom = (forwardedFor: string | undefined, limiter: RequestContext["rateLimiter"]) =>
	({
		headers: { "x-forwarded-for": forwardedFor },
		logger: { error: vi.fn() },
		rateLimiter: limiter,
		responseHeaders: new Headers(),
	}) as unknown as RequestContext;

const limitedBy = (by: string, options?: Parameters<typeof createClientIpRateLimitMiddleware>[0]) =>
	os
		.$context<RequestContext>()
		.$meta<RateLimitMeta>({})
		.use(createClientIpRateLimitMiddleware(options))
		.meta({ rateLimit: { rules: [{ by, limit: 1, windowMs: 60_000 }] } })
		.handler(() => "ok");

describe("createClientIpRateLimitMiddleware", () => {
	it("limits by the address the trusted proxy wrote, not one the caller sent", async () => {
		const limiter = rateLimiter();
		const procedure = limitedBy("ip");

		await call(procedure, undefined, { context: contextFrom("198.51.100.1, 203.0.113.7", limiter) });

		await expect(call(procedure, undefined, { context: contextFrom("198.51.100.2, 203.0.113.7", limiter) })).rejects.toMatchObject({
			code: "RATE_LIMIT_EXCEEDED",
		});
		await expect(call(procedure, undefined, { context: contextFrom("203.0.113.8", limiter) })).resolves.toBe("ok");
	});

	it("puts callers without a readable address in one shared bucket", async () => {
		const limiter = rateLimiter();
		const procedure = limitedBy("ip");

		await call(procedure, undefined, { context: contextFrom(undefined, limiter) });

		await expect(call(procedure, undefined, { context: contextFrom(" , ", limiter) })).rejects.toMatchObject({
			code: "RATE_LIMIT_EXCEEDED",
		});
	});

	it("refuses to run a rule that no limiter handles", async () => {
		await expect(call(limitedBy("user"), undefined, { context: contextFrom("203.0.113.7", rateLimiter()) })).rejects.toThrow(
			'No limiter handles the rate limit rule by "user"'
		);
	});

	it("leaves a rule to the limiter named in otherDimensions", async () => {
		const context = contextFrom("203.0.113.7", rateLimiter());
		const procedure = limitedBy("user", { otherDimensions: ["user"] });

		await expect(call(procedure, undefined, { context })).resolves.toBe("ok");
		await expect(call(procedure, undefined, { context })).resolves.toBe("ok");
	});
});

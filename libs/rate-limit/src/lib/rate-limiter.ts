import type { RateLimiter, RateLimitProvider } from "./rate-limit-provider.js";
import { assertValidRateLimit } from "./rate-limit-provider.js";

/**
 * Fixed-window limiter. A key gets `limit` hits per `windowMs`, counted from its first hit in the window.
 * Blocked hits still count, so a client that keeps trying stays blocked until the window resets.
 */
export const createRateLimiter = (provider: RateLimitProvider, now: () => number = Date.now): RateLimiter => ({
	check: async ({ key, limit, windowMs }) => {
		assertValidRateLimit(limit, windowMs);
		const { count, resetAt } = await provider.hit(key, windowMs);
		const allowed = count <= limit;
		return {
			allowed,
			remaining: Math.max(0, limit - count),
			retryAfterMs: allowed ? 0 : Math.max(0, resetAt - now()),
		};
	},
});

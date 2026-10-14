export type RateLimitHit = Readonly<{
	count: number;
	resetAt: number;
}>;

export type RateLimitProvider = Readonly<{
	/** Atomically adds one hit to the window for `key` (creating it if missing or expired). */
	hit: (key: string, windowMs: number) => Promise<RateLimitHit>;
}>;

export type RateLimitCheck = Readonly<{
	allowed: boolean;
	remaining: number;
	retryAfterMs: number;
}>;

export type RateLimiter = Readonly<{
	check: (input: { key: string; limit: number; windowMs: number }) => Promise<RateLimitCheck>;
}>;

export const assertValidRateLimit = (limit: number, windowMs: number): void => {
	if (!(Number.isInteger(limit) && limit > 0)) {
		throw new RangeError("Rate limit must be a positive integer");
	}
	if (!(Number.isFinite(windowMs) && windowMs > 0)) {
		throw new RangeError("Rate limit window must be a positive, finite number of milliseconds");
	}
};

import { os } from "@orpc/server";
import type { RateLimitCheck, RateLimiter } from "./rate-limit-provider.js";

export type RateLimitRule = Readonly<{
	/** Dimension to key on, such as "ip" or "email". The resolver decides what each dimension means. */
	by: string;
	limit: number;
	windowMs: number;
}>;

export type RateLimitMeta = Readonly<{
	/**
	 * Rules that apply to this procedure. Every rule is checked and the call is refused if any one is over its limit.
	 * Absent means "not limited". Give each dimension at most one rule.
	 */
	rateLimit?: Readonly<{
		/**
		 * What to do when the limiter store fails. Defaults to "closed": a refused call is safer than an unlimited one, so a
		 * store outage blocks rate-limited procedures until the store is back. Set "open" only where availability matters more.
		 */
		onStoreFailure?: "closed" | "open";
		rules: readonly RateLimitRule[];
	}>;
}>;

/** Context shape the middleware needs. Generic over the caller's full context so it never imports the composition root. */
export type RateLimitContext = {
	logger: {
		error: (message: string, fields?: Record<string, unknown>) => void;
	};
	rateLimiter: RateLimiter;
	/** Headers the transport adds to the HTTP response, such as `Retry-After` on a refused request. */
	responseHeaders: Headers;
};

export type RateLimitMiddlewareOptions<TContext extends RateLimitContext> = Readonly<{
	/** Builds the error thrown when a limit is exceeded, so the caller can use its own error machinery. */
	createLimitExceededError: (params: { retryAfterSeconds: number }) => Error;
	/** Returns the subject for a dimension (for example the caller's IP, or a hashed email), or undefined to skip it. */
	resolveSubject: (params: { context: TContext; dimension: string; input: unknown }) => string | undefined;
}>;

const toRetryAfterSeconds = (retryAfterMs: number): number => Math.max(1, Math.ceil(retryAfterMs / 1000));

/**
 * Refuses a procedure's call once a `rateLimit` dimension is over its limit, and sets `Retry-After`. Attach it once at the
 * root implementer; a procedure without `rateLimit` meta passes through untouched.
 */
export const createRateLimitMiddleware = <TContext extends RateLimitContext>(options: RateLimitMiddlewareOptions<TContext>) =>
	os
		.$context<TContext>()
		.$meta<RateLimitMeta>({})
		.middleware(async ({ context, next, path, procedure }, input) => {
			const config = procedure["~orpc"].meta.rateLimit;
			if (!config || config.rules.length === 0) {
				return next();
			}

			// Rules run in order so a refused call stops before the later rules are counted.
			for (const { by: dimension, limit, windowMs } of config.rules) {
				const subject = options.resolveSubject({ context, dimension, input });
				if (subject === undefined) {
					continue;
				}
				const key = `${path.join("/")}:${dimension}:${subject}`;
				let result: RateLimitCheck;
				try {
					// biome-ignore lint/performance/noAwaitInLoops: rules are checked in order on purpose; see above
					result = await context.rateLimiter.check({ key, limit, windowMs });
				} catch (error) {
					if (config.onStoreFailure !== "open") {
						throw error;
					}
					context.logger.error("Rate limit store failed; letting the request through", {
						dimension,
						error,
						path: path.join("/"),
					});
					continue;
				}
				if (!result.allowed) {
					const retryAfterSeconds = toRetryAfterSeconds(result.retryAfterMs);
					context.responseHeaders.set("retry-after", String(retryAfterSeconds));
					throw options.createLimitExceededError({ retryAfterSeconds });
				}
			}

			return next();
		});

export type RateLimitMiddleware = ReturnType<typeof createRateLimitMiddleware>;

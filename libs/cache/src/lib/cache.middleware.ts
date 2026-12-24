import { os } from "@orpc/server";
import type { CacheStore } from "./cache-store.js";

export type CacheMeta = Readonly<{
	/** Tags to cache this response under. Absent or empty means "don't cache". */
	cache?: readonly string[];
	/** Tags to invalidate after this procedure's handler succeeds. Absent or empty means "don't invalidate". */
	invalidatesCache?: readonly string[];
}>;

/**
 * Context shape `createCacheMiddleware` needs. Generic over the caller's full context type so
 * this middleware never has to import the composition root's concrete `RequestContext`.
 */
export type CacheContext = {
	cache: CacheStore;
	logger: {
		warn: (message: string, fields?: Record<string, unknown>) => void;
	};
};

const NO_INPUT_MARKER = "-";

const buildCacheKey = (path: readonly string[], input: unknown): string => {
	// JSON.stringify(undefined) is the value `undefined`, not a string, so a template literal
	// would coerce it to the misleading text "undefined" — use an explicit marker instead.
	const serializedInput = input === undefined ? NO_INPUT_MARKER : JSON.stringify(input);
	return `${path.join("/")}:${serializedInput}`;
};

/**
 * Caches or invalidates a procedure's response based on its own `cache`/`invalidatesCache`
 * metadata — attach it once at the root implementer and every procedure behaves according to
 * its own contract; a procedure with neither field set passes through untouched. A store failure is logged and never fails
 * the request: a read counts as a miss, and a failed invalidation leaves the old entry until its TTL ends.
 */
export const createCacheMiddleware = <TContext extends CacheContext>() =>
	os
		.$context<TContext>()
		.$meta<CacheMeta>({})
		.middleware(async ({ context, next, path, procedure }, input, output) => {
			const { cache: cacheTags, invalidatesCache: invalidateTags } = procedure["~orpc"].meta;
			const logFailure = (message: string) => (error: unknown) => {
				context.logger.warn(message, { error, path: path.join("/") });
			};

			if (cacheTags && cacheTags.length > 0) {
				const key = buildCacheKey(path, input);
				let isDown = false;
				const cached = await context.cache.get(key).catch((error: unknown) => {
					isDown = true;
					logFailure("Could not read the cache")(error);
				});
				if (cached !== undefined) {
					return output(cached);
				}
				const result = await next();
				if (isDown) {
					return result;
				}
				await context.cache.set(key, result.output, { tags: cacheTags }).catch(logFailure("Could not write the cache"));
				return result;
			}

			if (invalidateTags && invalidateTags.length > 0) {
				const result = await next(); // only invalidate after a successful mutation
				await Promise.all(
					invalidateTags.map((tag) => context.cache.invalidateTag(tag).catch(logFailure("Could not invalidate the cache")))
				);
				return result;
			}

			return next();
		});

export type CacheMiddleware = ReturnType<typeof createCacheMiddleware>;

import { call, os } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";
import type { CacheContext, CacheMeta } from "./cache.middleware.js";
import { createCacheMiddleware } from "./cache.middleware.js";
import { createCacheStore } from "./cache-store.js";
import { createMemoryCacheProvider } from "./memory-cache-provider.js";

type TestContext = CacheContext;

const logger = { error: vi.fn() };

const buildProcedure = (meta: CacheMeta, handler: () => unknown) =>
	os.$context<TestContext>().$meta<CacheMeta>({}).use(createCacheMiddleware<TestContext>()).meta(meta).handler(handler);

describe("createCacheMiddleware", () => {
	it("caches a response under the given tags on a miss, then serves it from cache on a hit", async () => {
		const cache = createCacheStore(createMemoryCacheProvider());
		const handler = vi.fn(() => ({ id: 1 }));
		const procedure = buildProcedure({ cache: ["todo"] }, handler);

		await expect(call(procedure, undefined, { context: { cache, logger } })).resolves.toEqual({ id: 1 });
		await expect(call(procedure, undefined, { context: { cache, logger } })).resolves.toEqual({ id: 1 });

		expect(handler).toHaveBeenCalledTimes(1);
	});

	it("passes through untouched when neither cache nor invalidatesCache is set", async () => {
		const cache = createCacheStore(createMemoryCacheProvider());
		const handler = vi.fn(() => "value");
		const procedure = buildProcedure({}, handler);

		await call(procedure, undefined, { context: { cache, logger } });
		await call(procedure, undefined, { context: { cache, logger } });

		expect(handler).toHaveBeenCalledTimes(2);
	});

	it("does not invalidate when the handler throws", async () => {
		const cache = createCacheStore(createMemoryCacheProvider());
		await cache.set("stale", "value", { tags: ["todo"] });
		const procedure = buildProcedure({ invalidatesCache: ["todo"] }, () => {
			throw new Error("boom");
		});

		await expect(call(procedure, undefined, { context: { cache, logger } })).rejects.toThrow("boom");
		await expect(cache.get("stale")).resolves.toBe("value");
	});

	it("invalidates every given tag after a successful mutation", async () => {
		const cache = createCacheStore(createMemoryCacheProvider());
		await cache.set("stale-a", "value", { tags: ["a"] });
		await cache.set("stale-b", "value", { tags: ["b"] });
		const procedure = buildProcedure({ invalidatesCache: ["a", "b"] }, () => "ok");

		await expect(call(procedure, undefined, { context: { cache, logger } })).resolves.toBe("ok");

		await expect(cache.get("stale-a")).resolves.toBeUndefined();
		await expect(cache.get("stale-b")).resolves.toBeUndefined();
	});

	it("still answers, and logs each failure, when the store is down", async () => {
		const error = new Error("Redis is down");
		const down = () => Promise.reject(error);
		const cache = { ...createCacheStore(createMemoryCacheProvider()), get: down, invalidateTag: down, set: down };
		logger.error.mockClear();

		await expect(
			call(
				buildProcedure({ cache: ["todo"] }, () => "read"),
				undefined,
				{ context: { cache, logger }, path: ["todos", "list"] }
			)
		).resolves.toBe("read");
		await expect(
			call(
				buildProcedure({ invalidatesCache: ["todo"] }, () => "saved"),
				undefined,
				{ context: { cache, logger }, path: ["todos", "create"] }
			)
		).resolves.toBe("saved");

		expect(logger.error.mock.calls).toEqual([
			["Could not read the cache", { error, path: "todos/list" }],
			["Could not write the cache", { error, path: "todos/list" }],
			["Could not invalidate the cache", { error, path: "todos/create" }],
		]);
	});
});

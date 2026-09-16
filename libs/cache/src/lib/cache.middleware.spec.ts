import { call, os } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";
import type { CacheMeta } from "./cache.middleware.js";
import { createCacheMiddleware } from "./cache.middleware.js";
import { createCacheStore } from "./cache-store.js";
import { createMemoryCacheProvider } from "./memory-cache-provider.js";

type TestContext = { cache: ReturnType<typeof createCacheStore> };

const buildProcedure = (meta: CacheMeta, handler: () => unknown) =>
	os.$context<TestContext>().$meta<CacheMeta>({}).use(createCacheMiddleware<TestContext>()).meta(meta).handler(handler);

describe("createCacheMiddleware", () => {
	it("caches a response under the given tags on a miss, then serves it from cache on a hit", async () => {
		const cache = createCacheStore(createMemoryCacheProvider());
		const handler = vi.fn(() => ({ id: 1 }));
		const procedure = buildProcedure({ cache: ["todo"] }, handler);

		await expect(call(procedure, undefined, { context: { cache } })).resolves.toEqual({ id: 1 });
		await expect(call(procedure, undefined, { context: { cache } })).resolves.toEqual({ id: 1 });

		expect(handler).toHaveBeenCalledTimes(1);
	});

	it("passes through untouched when neither cache nor invalidatesCache is set", async () => {
		const cache = createCacheStore(createMemoryCacheProvider());
		const handler = vi.fn(() => "value");
		const procedure = buildProcedure({}, handler);

		await call(procedure, undefined, { context: { cache } });
		await call(procedure, undefined, { context: { cache } });

		expect(handler).toHaveBeenCalledTimes(2);
	});

	it("does not invalidate when the handler throws", async () => {
		const cache = createCacheStore(createMemoryCacheProvider());
		await cache.set("stale", "value", { tags: ["todo"] });
		const procedure = buildProcedure({ invalidatesCache: ["todo"] }, () => {
			throw new Error("boom");
		});

		await expect(call(procedure, undefined, { context: { cache } })).rejects.toThrow("boom");
		await expect(cache.get("stale")).resolves.toBe("value");
	});

	it("invalidates every given tag after a successful mutation", async () => {
		const cache = createCacheStore(createMemoryCacheProvider());
		await cache.set("stale-a", "value", { tags: ["a"] });
		await cache.set("stale-b", "value", { tags: ["b"] });
		const procedure = buildProcedure({ invalidatesCache: ["a", "b"] }, () => "ok");

		await expect(call(procedure, undefined, { context: { cache } })).resolves.toBe("ok");

		await expect(cache.get("stale-a")).resolves.toBeUndefined();
		await expect(cache.get("stale-b")).resolves.toBeUndefined();
	});
});

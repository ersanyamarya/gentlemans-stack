import { describe, expect, it, vi } from "vitest";
import { createCacheStore } from "./cache-store.js";
import { createMemoryCacheProvider } from "./memory-cache-provider.js";

const CACHE_KEY_ERROR = /Cache key/u;
const CACHE_TAG_ERROR = /Cache tag/u;

describe("createCacheStore", () => {
	it("serializes and restores JSON values", async () => {
		const store = createCacheStore(createMemoryCacheProvider());
		const value = { active: true, name: "Ada", roles: ["admin"] };

		await store.set("user:1", value);

		await expect(store.get("user:1")).resolves.toEqual(value);
	});

	it("tracks cache hits and misses without exposing mutable state", async () => {
		const store = createCacheStore(createMemoryCacheProvider());
		await store.set("present", null);

		await store.get("present");
		await store.get("missing");
		const snapshot = store.getStats();
		await store.get("present");

		expect(snapshot).toEqual({ hits: 1, misses: 1 });
		expect(store.getStats()).toEqual({ hits: 2, misses: 1 });
	});

	it("uses the default TTL and allows an entry-level override", async () => {
		let currentTime = 0;
		const provider = createMemoryCacheProvider({ now: () => currentTime });
		const store = createCacheStore(provider, { defaultTtlMs: 10 });
		await store.set("default", "value");
		await store.set("override", "value", { ttlMs: 20 });

		currentTime = 10;
		await expect(store.get("default")).resolves.toBeUndefined();
		await expect(store.get("override")).resolves.toBe("value");
	});

	it("loads and stores a value on a cache miss", async () => {
		const store = createCacheStore(createMemoryCacheProvider());
		const load = vi.fn().mockResolvedValue({ id: "one" });

		await expect(store.getOrSet("item", load)).resolves.toEqual({ id: "one" });
		await expect(store.getOrSet("item", load)).resolves.toEqual({ id: "one" });
		expect(load).toHaveBeenCalledOnce();
	});

	it("does not cache a rejected loader result", async () => {
		const store = createCacheStore(createMemoryCacheProvider());
		const failure = new Error("load failed");

		await expect(store.getOrSet("item", () => Promise.reject(failure))).rejects.toBe(failure);
		await expect(store.get("item")).resolves.toBeUndefined();
	});

	it("invalidates every entry with a tag and cleans overlapping tag indexes", async () => {
		const store = createCacheStore(createMemoryCacheProvider());
		await store.set("user:1", { id: 1 }, { tags: ["users", "team:1"] });
		await store.set("user:2", { id: 2 }, { tags: ["users", "users"] });

		await expect(store.invalidateTag("users")).resolves.toBe(2);
		await expect(store.get("user:1")).resolves.toBeUndefined();
		await expect(store.get("user:2")).resolves.toBeUndefined();
		await expect(store.invalidateTag("team:1")).resolves.toBe(0);
	});

	it("removes stale tag membership when replacing an entry", async () => {
		const store = createCacheStore(createMemoryCacheProvider());
		await store.set("item", "first", { tags: ["old"] });
		await store.set("item", "second", { tags: ["new"] });

		await expect(store.invalidateTag("old")).resolves.toBe(0);
		await expect(store.get("item")).resolves.toBe("second");
		await expect(store.invalidateTag("new")).resolves.toBe(1);
	});

	it("deletes an entry and its tag memberships", async () => {
		const store = createCacheStore(createMemoryCacheProvider());
		await store.set("item", "value", { tags: ["items"] });

		await expect(store.delete("item")).resolves.toBe(true);
		await expect(store.delete("item")).resolves.toBe(false);
		await expect(store.invalidateTag("items")).resolves.toBe(0);
	});

	it("clears cached values and internal indexes", async () => {
		const store = createCacheStore(createMemoryCacheProvider());
		await store.set("one", 1, { tags: ["numbers"] });
		await store.set("two", 2);

		await store.clear();

		await expect(store.get("one")).resolves.toBeUndefined();
		await expect(store.invalidateTag("numbers")).resolves.toBe(0);
	});

	it.each(["", "   ", "__cache_internal__:key"])("rejects invalid cache key %j", async (key) => {
		const store = createCacheStore(createMemoryCacheProvider());

		await expect(store.get(key)).rejects.toThrow(CACHE_KEY_ERROR);
	});

	it.each(["", "   ", "__cache_internal__:tag"])("rejects invalid cache tag %j", async (tag) => {
		const store = createCacheStore(createMemoryCacheProvider());

		await expect(store.set("key", "value", { tags: [tag] })).rejects.toThrow(CACHE_TAG_ERROR);
	});

	it("rejects invalid default and entry TTL values", async () => {
		const provider = createMemoryCacheProvider();

		expect(() => createCacheStore(provider, { defaultTtlMs: 0 })).toThrow(
			"Cache TTL must be a positive, finite number of milliseconds"
		);
		const store = createCacheStore(provider);
		await expect(store.set("key", "value", { ttlMs: Number.NaN })).rejects.toThrow(
			"Cache TTL must be a positive, finite number of milliseconds"
		);
	});

	it("rejects values that JSON cannot represent", async () => {
		const store = createCacheStore(createMemoryCacheProvider());

		await expect(store.set("key", undefined)).rejects.toThrow("Cache values must be JSON serializable");
	});

	it("rejects malformed cached JSON", async () => {
		const provider = createMemoryCacheProvider();
		const store = createCacheStore(provider);
		await provider.set("key", "not-json");

		await expect(store.get("key")).rejects.toThrow();
	});

	it("rejects malformed tag metadata", async () => {
		const provider = createMemoryCacheProvider();
		const store = createCacheStore(provider);
		await provider.set("__cache_internal__:metadata:item", JSON.stringify({ tag: "items" }));

		await expect(store.delete("item")).rejects.toThrow("Invalid cache tag metadata");
	});
});

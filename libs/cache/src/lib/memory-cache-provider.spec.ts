import { describe, expect, it } from "vitest";
import { createMemoryCacheProvider } from "./memory-cache-provider.js";

describe("createMemoryCacheProvider", () => {
	it("stores and retrieves values without expiration", async () => {
		const provider = createMemoryCacheProvider();

		await provider.set("user:1", "Ada");

		await expect(provider.get("user:1")).resolves.toBe("Ada");
	});

	it("expires values at the configured TTL boundary", async () => {
		let currentTime = 1000;
		const provider = createMemoryCacheProvider({ now: () => currentTime });
		await provider.set("session", "active", 50);

		currentTime = 1049;
		await expect(provider.get("session")).resolves.toBe("active");
		currentTime = 1050;
		await expect(provider.get("session")).resolves.toBeUndefined();
	});

	it("returns only live keys matching the prefix", async () => {
		let currentTime = 0;
		const provider = createMemoryCacheProvider({ now: () => currentTime });
		await Promise.all([provider.set("user:1", "one"), provider.set("user:2", "two", 10), provider.set("team:1", "team")]);
		currentTime = 10;

		await expect(provider.keys("user:")).resolves.toEqual(["user:1"]);
	});

	it("reports whether a value was deleted", async () => {
		const provider = createMemoryCacheProvider();
		await provider.set("key", "value");

		await expect(provider.delete("key")).resolves.toBe(true);
		await expect(provider.delete("key")).resolves.toBe(false);
	});

	it("clears every value", async () => {
		const provider = createMemoryCacheProvider();
		await Promise.all([provider.set("one", "1"), provider.set("two", "2")]);

		await provider.clear();

		await expect(provider.keys()).resolves.toEqual([]);
	});

	it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])("rejects invalid TTL %s", async (ttlMs) => {
		const provider = createMemoryCacheProvider();

		await expect(provider.set("key", "value", ttlMs)).rejects.toThrow(
			"Cache TTL must be a positive, finite number of milliseconds"
		);
	});
});

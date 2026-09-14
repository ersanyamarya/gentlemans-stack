import { describe, expect, it, vi } from "vitest";
import { createRedisCacheProvider } from "./redis-cache-provider.js";

const createRedisDouble = () => {
	const get = vi.fn();
	const scan = vi.fn();
	const set = vi.fn();
	const unlink = vi.fn();
	return {
		client: { get, scan, set, unlink } as unknown as Parameters<typeof createRedisCacheProvider>[0],
		get,
		scan,
		set,
		unlink,
	};
};

describe("createRedisCacheProvider", () => {
	it("reads from the default namespace and normalizes cache misses", async () => {
		const { client, get } = createRedisDouble();
		get.mockResolvedValueOnce("value").mockResolvedValueOnce(null);
		const provider = createRedisCacheProvider(client);

		await expect(provider.get("key")).resolves.toBe("value");
		await expect(provider.get("missing")).resolves.toBeUndefined();
		expect(get).toHaveBeenNthCalledWith(1, "cache:key");
	});

	it("writes values with and without millisecond expiration", async () => {
		const { client, set } = createRedisDouble();
		set.mockResolvedValue("OK");
		const provider = createRedisCacheProvider(client, { namespace: "sessions", scanCount: undefined });

		await provider.set("persistent", "one");
		await provider.set("temporary", "two", 250);

		expect(set).toHaveBeenNthCalledWith(1, "sessions:persistent", "one");
		expect(set).toHaveBeenNthCalledWith(2, "sessions:temporary", "two", "PX", 250);
	});

	it("deletes values asynchronously with UNLINK", async () => {
		const { client, unlink } = createRedisDouble();
		unlink.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
		const provider = createRedisCacheProvider(client);

		await expect(provider.delete("one")).resolves.toBe(true);
		await expect(provider.delete("missing")).resolves.toBe(false);
		expect(unlink).toHaveBeenNthCalledWith(1, "cache:one");
	});

	it("scans every cursor, escapes glob characters, strips the namespace, and removes duplicates", async () => {
		const { client, scan } = createRedisDouble();
		scan
			.mockResolvedValueOnce(["7", ["tenant[1]:user*:1", "tenant[1]:user*:1"]])
			.mockResolvedValueOnce(["0", ["tenant[1]:user*:2"]]);
		const provider = createRedisCacheProvider(client, { namespace: "tenant[1]", scanCount: 25 });

		await expect(provider.keys("user*")).resolves.toEqual(["user*:1", "user*:2"]);
		expect(scan).toHaveBeenNthCalledWith(1, "0", "MATCH", "tenant\\[1\\]:user\\**", "COUNT", 25);
		expect(scan).toHaveBeenNthCalledWith(2, "7", "MATCH", "tenant\\[1\\]:user\\**", "COUNT", 25);
	});

	it("clears namespaced keys in scan-count batches", async () => {
		const { client, scan, unlink } = createRedisDouble();
		scan.mockResolvedValue(["0", ["cache:one", "cache:two", "cache:three"]]);
		unlink.mockResolvedValue(1);
		const provider = createRedisCacheProvider(client, { namespace: undefined, scanCount: 2 });

		await provider.clear();

		expect(unlink).toHaveBeenNthCalledWith(1, ["cache:one", "cache:two"]);
		expect(unlink).toHaveBeenNthCalledWith(2, ["cache:three"]);
	});

	it("does not issue UNLINK when the namespace is empty", async () => {
		const { client, scan, unlink } = createRedisDouble();
		scan.mockResolvedValue(["0", []]);
		const provider = createRedisCacheProvider(client);

		await provider.clear();

		expect(unlink).not.toHaveBeenCalled();
	});

	it.each([
		[{ namespace: "", scanCount: undefined }, "Redis cache namespace cannot be empty"],
		[{ namespace: undefined, scanCount: 0 }, "Redis cache scan count must be a positive integer"],
		[{ namespace: undefined, scanCount: 1.5 }, "Redis cache scan count must be a positive integer"],
	] as const)("rejects invalid configuration %o", (config, message) => {
		const { client } = createRedisDouble();

		expect(() => createRedisCacheProvider(client, config)).toThrow(message);
	});

	it("rejects invalid TTL before calling Redis", async () => {
		const { client, set } = createRedisDouble();
		const provider = createRedisCacheProvider(client);

		await expect(provider.set("key", "value", 0)).rejects.toThrow("Cache TTL must be a positive, finite number of milliseconds");
		expect(set).not.toHaveBeenCalled();
	});
});

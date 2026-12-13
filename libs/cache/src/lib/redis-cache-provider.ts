import type { Redis } from "ioredis";
import type { CacheProvider } from "./cache-provider.js";
import { assertValidCacheTtl } from "./cache-provider.js";

const DEFAULT_SCAN_COUNT = 100;

export type RedisCacheProviderConfig = Readonly<{
	namespace: string | undefined;
	scanCount: number | undefined;
}>;

const escapeRedisGlob = (value: string): string => value.replaceAll(/(?<special>[\\*?[\]])/gu, "\\$1");

export const createRedisCacheProvider = (
	redis: Redis,
	config: RedisCacheProviderConfig = { namespace: undefined, scanCount: undefined }
): CacheProvider => {
	const namespace = config.namespace ?? "cache";
	const scanCount = config.scanCount ?? DEFAULT_SCAN_COUNT;
	if (namespace.length === 0) {
		throw new Error("Redis cache namespace cannot be empty");
	}
	if (!(Number.isInteger(scanCount) && scanCount > 0)) {
		throw new RangeError("Redis cache scan count must be a positive integer");
	}

	const namespacePrefix = `${namespace}:`;
	const toRedisKey = (key: string): string => `${namespacePrefix}${key}`;

	const scanKeys = async (cursor: string, prefix: string, matchingKeys: Set<string>): Promise<readonly string[]> => {
		const [nextCursor, batch] = await redis.scan(cursor, "MATCH", `${escapeRedisGlob(toRedisKey(prefix))}*`, "COUNT", scanCount);
		for (const key of batch) {
			matchingKeys.add(key.slice(namespacePrefix.length));
		}
		return nextCursor === "0" ? [...matchingKeys] : scanKeys(nextCursor, prefix, matchingKeys);
	};

	const keys = (prefix = ""): Promise<readonly string[]> => scanKeys("0", prefix, new Set());

	return {
		clear: async () => {
			const namespacedKeys = await keys();
			const deletions: Promise<number>[] = [];
			for (let index = 0; index < namespacedKeys.length; index += scanCount) {
				deletions.push(redis.unlink(namespacedKeys.slice(index, index + scanCount).map(toRedisKey)));
			}
			await Promise.all(deletions);
		},
		delete: async (key) => (await redis.unlink(toRedisKey(key))) > 0,
		get: async (key) => (await redis.get(toRedisKey(key))) ?? undefined,
		keys,
		set: async (key, value, ttlMs) => {
			assertValidCacheTtl(ttlMs);
			if (ttlMs === undefined) {
				await redis.set(toRedisKey(key), value);
				return;
			}
			await redis.set(toRedisKey(key), value, "PX", ttlMs);
		},
	};
};

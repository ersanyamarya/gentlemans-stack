import type { CacheProvider } from "./cache-provider.js";
import { assertValidCacheTtl } from "./cache-provider.js";

type MemoryCacheEntry = Readonly<{
	expiresAt: number | undefined;
	value: string;
}>;

export type MemoryCacheProviderConfig = Readonly<{
	now: (() => number) | undefined;
}>;

export const createMemoryCacheProvider = (config: MemoryCacheProviderConfig = { now: undefined }): CacheProvider => {
	const entries = new Map<string, MemoryCacheEntry>();
	const now = config.now ?? Date.now;

	const getLiveEntry = (key: string): MemoryCacheEntry | undefined => {
		const entry = entries.get(key);
		if (entry?.expiresAt !== undefined && entry.expiresAt <= now()) {
			entries.delete(key);
			return undefined;
		}
		return entry;
	};

	return {
		clear: () => {
			entries.clear();
			return Promise.resolve();
		},
		delete: (key) => Promise.resolve(entries.delete(key)),
		get: (key) => Promise.resolve(getLiveEntry(key)?.value),
		keys: (prefix = "") =>
			Promise.resolve([...entries.keys()].filter((key) => getLiveEntry(key) !== undefined && key.startsWith(prefix))),
		set: (key, value, ttlMs) =>
			Promise.resolve().then(() => {
				assertValidCacheTtl(ttlMs);
				entries.set(key, { expiresAt: ttlMs === undefined ? undefined : now() + ttlMs, value });
			}),
	};
};

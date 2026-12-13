import type { CacheProvider } from "./cache-provider.js";
import { assertValidCacheTtl } from "./cache-provider.js";

const INTERNAL_KEY_PREFIX = "__cache_internal__:";
const METADATA_KEY_PREFIX = `${INTERNAL_KEY_PREFIX}metadata:`;
const TAG_KEY_PREFIX = `${INTERNAL_KEY_PREFIX}tag:`;

export type CacheSetOptions = Readonly<{
	tags?: readonly string[];
	ttlMs?: number;
}>;

export type CacheStats = Readonly<{
	hits: number;
	misses: number;
}>;

export type CacheStore = Readonly<{
	clear: () => Promise<void>;
	delete: (key: string) => Promise<boolean>;
	get: <Value>(key: string) => Promise<Value | undefined>;
	getOrSet: <Value>(key: string, load: () => Promise<Value>, options?: CacheSetOptions) => Promise<Value>;
	getStats: () => CacheStats;
	invalidateTag: (tag: string) => Promise<number>;
	set: <Value>(key: string, value: Value, options?: CacheSetOptions) => Promise<void>;
}>;

export type CacheStoreConfig = Readonly<{
	defaultTtlMs: number | undefined;
}>;

const assertValidName = (kind: "key" | "tag", value: string): void => {
	if (value.trim().length === 0) {
		throw new Error(`Cache ${kind} cannot be empty`);
	}
	if (value.startsWith(INTERNAL_KEY_PREFIX)) {
		throw new Error(`Cache ${kind} cannot use the reserved internal prefix`);
	}
};

const metadataKey = (key: string): string => `${METADATA_KEY_PREFIX}${encodeURIComponent(key)}`;
const tagKeyPrefix = (tag: string): string => `${TAG_KEY_PREFIX}${encodeURIComponent(tag)}:`;
const tagKey = (tag: string, key: string): string => `${tagKeyPrefix(tag)}${encodeURIComponent(key)}`;

const parseTags = (value: string | undefined): readonly string[] => {
	if (value === undefined) {
		return [];
	}
	const tags: unknown = JSON.parse(value);
	if (!(Array.isArray(tags) && tags.every((tag) => typeof tag === "string"))) {
		throw new Error("Invalid cache tag metadata");
	}
	return tags;
};

const serialize = <Value>(value: Value): string => {
	// `JSON.stringify` returns undefined for a value with no JSON form (undefined, a function, a symbol); its declared type says string.
	const serialized: string | undefined = JSON.stringify(value);
	if (serialized === undefined) {
		throw new Error("Cache values must be JSON serializable");
	}
	return serialized;
};

export const createCacheStore = (provider: CacheProvider, config: CacheStoreConfig = { defaultTtlMs: undefined }): CacheStore => {
	assertValidCacheTtl(config.defaultTtlMs);
	let hits = 0;
	let misses = 0;

	const getTags = async (key: string): Promise<readonly string[]> => parseTags(await provider.get(metadataKey(key)));

	const deleteEntry = async (key: string): Promise<boolean> => {
		assertValidName("key", key);
		const tags = await getTags(key);
		const [deleted] = await Promise.all([
			provider.delete(key),
			provider.delete(metadataKey(key)),
			...tags.map((tag) => provider.delete(tagKey(tag, key))),
		]);
		return deleted;
	};

	const get = async <Value>(key: string): Promise<Value | undefined> => {
		assertValidName("key", key);
		const cached = await provider.get(key);
		if (cached === undefined) {
			misses += 1;
			return undefined;
		}
		hits += 1;
		return JSON.parse(cached) as Value;
	};

	const set = async <Value>(key: string, value: Value, options: CacheSetOptions = {}): Promise<void> => {
		assertValidName("key", key);
		const ttlMs = options.ttlMs ?? config.defaultTtlMs;
		assertValidCacheTtl(ttlMs);
		const tags = [...new Set(options.tags ?? [])];
		for (const tag of tags) {
			assertValidName("tag", tag);
		}

		const previousTags = await getTags(key);
		await Promise.all([...previousTags.map((tag) => provider.delete(tagKey(tag, key))), provider.delete(metadataKey(key))]);

		const writes: Promise<void>[] = [provider.set(key, serialize(value), ttlMs)];
		if (tags.length > 0) {
			writes.push(provider.set(metadataKey(key), JSON.stringify(tags), ttlMs));
			writes.push(...tags.map((tag) => provider.set(tagKey(tag, key), key, ttlMs)));
		}
		await Promise.all(writes);
	};

	return {
		clear: () => provider.clear(),
		delete: deleteEntry,
		get,
		getOrSet: async <Value>(key: string, load: () => Promise<Value>, options?: CacheSetOptions): Promise<Value> => {
			const cached = await get<Value>(key);
			if (cached !== undefined) {
				return cached;
			}
			const value = await load();
			await set(key, value, options);
			return value;
		},
		getStats: () => ({ hits, misses }),
		invalidateTag: async (tag) => {
			assertValidName("tag", tag);
			const markerKeys = await provider.keys(tagKeyPrefix(tag));
			const targets = new Set(
				(await Promise.all(markerKeys.map((key) => provider.get(key)))).filter((target): target is string => target !== undefined)
			);
			await Promise.all(markerKeys.map((key) => provider.delete(key)));
			const results = await Promise.all([...targets].map(deleteEntry));
			return results.filter(Boolean).length;
		},
		set,
	};
};

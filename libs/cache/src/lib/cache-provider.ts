export type CacheProvider = Readonly<{
	clear: () => Promise<void>;
	delete: (key: string) => Promise<boolean>;
	get: (key: string) => Promise<string | undefined>;
	keys: (prefix?: string) => Promise<readonly string[]>;
	set: (key: string, value: string, ttlMs?: number) => Promise<void>;
}>;

export const assertValidCacheTtl = (ttlMs: number | undefined): void => {
	if (ttlMs !== undefined && (!Number.isFinite(ttlMs) || ttlMs <= 0)) {
		throw new RangeError("Cache TTL must be a positive, finite number of milliseconds");
	}
};

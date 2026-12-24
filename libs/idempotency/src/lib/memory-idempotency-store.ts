import type { IdempotencyRecord, IdempotencyStore } from "./idempotency-store.js";

/** Records live in process memory, so another instance never sees them. Use for tests and local development only. */
export const createMemoryIdempotencyStore = ({ now = Date.now }: { now?: () => number } = {}): IdempotencyStore => {
	const entries = new Map<string, { expiresAt: number; record: IdempotencyRecord }>();
	const write = (key: string, record: IdempotencyRecord, ttlMs: number): void => {
		entries.set(key, { expiresAt: now() + ttlMs, record });
	};

	return {
		claim: (key, record, ttlMs) => {
			const entry = entries.get(key);
			if (entry && entry.expiresAt > now()) {
				return Promise.resolve(entry.record);
			}
			write(key, record, ttlMs);
			return Promise.resolve(undefined);
		},
		release: (key) => {
			entries.delete(key);
			return Promise.resolve();
		},
		save: (key, record, ttlMs) => {
			write(key, record, ttlMs);
			return Promise.resolve();
		},
	};
};

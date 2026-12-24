import type { Redis } from "ioredis";
import type { IdempotencyRecord, IdempotencyStore } from "./idempotency-store.js";

const DEFAULT_NAMESPACE = "idempotency";

/** GET and SET run in one script, so two simultaneous requests cannot both claim a key. */
const CLAIM_SCRIPT = `
local existing = redis.call('GET', KEYS[1])
if existing then
	return existing
end
redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
return false
`;

/** It never owns the Redis connection. */
export const createRedisIdempotencyStore = (
	redis: Redis,
	{ namespace = DEFAULT_NAMESPACE }: { namespace?: string } = {}
): IdempotencyStore => {
	if (namespace.length === 0) {
		throw new Error("Redis idempotency namespace cannot be empty");
	}
	const namespaced = (key: string): string => `${namespace}:${key}`;

	return {
		claim: async (key, record, ttlMs) => {
			const existing = (await redis.eval(CLAIM_SCRIPT, 1, namespaced(key), JSON.stringify(record), String(ttlMs))) as string | null;
			return existing === null ? undefined : (JSON.parse(existing) as IdempotencyRecord);
		},
		release: async (key) => {
			await redis.del(namespaced(key));
		},
		save: async (key, record, ttlMs) => {
			await redis.set(namespaced(key), JSON.stringify(record), "PX", ttlMs);
		},
	};
};

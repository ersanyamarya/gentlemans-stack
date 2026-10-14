import type { Redis } from "ioredis";
import type { RateLimitProvider } from "./rate-limit-provider.js";

const DEFAULT_NAMESPACE = "rate-limit";

/** INCR and PEXPIRE run in one script, so a crash between them cannot leave a key without a TTL. */
const HIT_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
	redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
return { count, redis.call('PTTL', KEYS[1]) }
`;

export type RedisRateLimitProviderConfig = Readonly<{
	namespace: string | undefined;
	now: (() => number) | undefined;
}>;

export const createRedisRateLimitProvider = (
	redis: Redis,
	config: RedisRateLimitProviderConfig = { namespace: undefined, now: undefined }
): RateLimitProvider => {
	const namespace = config.namespace ?? DEFAULT_NAMESPACE;
	if (namespace.length === 0) {
		throw new Error("Redis rate limit namespace cannot be empty");
	}
	const now = config.now ?? Date.now;

	return {
		hit: async (key, windowMs) => {
			const [count, ttlMs] = (await redis.eval(HIT_SCRIPT, 1, `${namespace}:${key}`, String(windowMs))) as [number, number];
			return { count, resetAt: now() + ttlMs };
		},
	};
};

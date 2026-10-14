import type { Principal } from "@gentlemans-stack/auth";
import type { CacheStore } from "@gentlemans-stack/cache/cache-store";
import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import type { RequestLogger } from "@gentlemans-stack/request-logger";

export type RequestContext = {
	cache: CacheStore;
	headers: Record<string, string | undefined>;
	logger: RequestLogger;
	principal?: Principal;
	rateLimiter: RateLimiter;
	/** Response headers a middleware wants on the HTTP response, such as `Retry-After` on a refused request. */
	responseHeaders: Headers;
};

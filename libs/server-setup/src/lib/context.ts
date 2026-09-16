import type { Principal } from "@gentlemans-stack/auth";
import type { CacheStore } from "@gentlemans-stack/cache/cache-store";
import type { RequestLogger } from "@gentlemans-stack/request-logger";

export type RequestContext = {
	cache: CacheStore;
	headers: Record<string, string | undefined>;
	logger: RequestLogger;
	principal?: Principal;
};

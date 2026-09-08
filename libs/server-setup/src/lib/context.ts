import type { Principal } from "@gentlemans-stack/auth";
import type { RequestLogger } from "@gentlemans-stack/request-logger";

export type RequestContext = {
	headers: Record<string, string | undefined>;
	logger: RequestLogger;
	principal?: Principal;
};

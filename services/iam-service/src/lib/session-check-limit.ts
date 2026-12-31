import { createHash } from "node:crypto";
import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import { getSessionCookie } from "better-auth/cookies";

const BEARER_REGEX = /^Bearer\s+(?<token>\S+)\s*$/iu;
const GET_SESSION_PATH = "/api/auth/get-session";
const MAX_CHECKS = 300;
const WINDOW_MS = 60_000;

export type LimitSessionChecksParams = {
	/** The prefix of the session cookie, as passed to `createIamAuth`. */
	cookiePrefix: string | undefined;
	handler: (request: Request) => Promise<Response>;
	rateLimiter: RateLimiter;
};

/** The session's token without its signature, so the cookie and the bearer form of one session count together. */
const sessionToken = (headers: Headers, cookiePrefix: string | undefined): string | undefined =>
	(headers.get("authorization")?.match(BEARER_REGEX)?.groups?.token ?? getSessionCookie(headers, { cookiePrefix }))?.split(".")[0];

/**
 * Limits `get-session` per session instead of per address. The web app's server and the other services ask for many people
 * from one address, so a limit by address would refuse everyone at once. A call without a session reads nothing and passes.
 */
export const limitSessionChecks =
	({ cookiePrefix, handler, rateLimiter }: LimitSessionChecksParams) =>
	async (request: Request): Promise<Response> => {
		const token = new URL(request.url).pathname === GET_SESSION_PATH ? sessionToken(request.headers, cookiePrefix) : undefined;
		if (token) {
			const key = `get-session:${createHash("sha256").update(token).digest("hex")}`;
			const { allowed, retryAfterMs } = await rateLimiter.check({ key, limit: MAX_CHECKS, windowMs: WINDOW_MS });
			if (!allowed) {
				return Response.json(
					{ message: "Too many requests. Please try again later." },
					{ headers: { "retry-after": String(Math.ceil(retryAfterMs / 1000)) }, status: 429 }
				);
			}
		}
		return handler(request);
	};

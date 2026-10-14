import { AppError } from "@gentlemans-stack/app-errors";
import { createRateLimitMiddleware } from "@gentlemans-stack/rate-limit/rate-limit.middleware";
import type { RequestContext } from "@gentlemans-stack/server-setup/context";

const FORWARDED_FOR_HEADER = "x-forwarded-for";
/** Shared bucket for callers whose address cannot be read, so they are limited instead of unlimited. */
const UNKNOWN_CLIENT = "unknown";
/** Cloud Run's front end appends one address to x-forwarded-for. Raise this if another proxy sits in front of it. */
const TRUSTED_PROXY_HOPS = 1;

/**
 * The caller's address. Each trusted proxy appends the address it received, so the entry `trustedProxyHops` places from the
 * right is the one a trusted proxy wrote. Entries further left come from the caller and can be forged.
 */
export const resolveClientIp = (headers: Record<string, string | undefined>, trustedProxyHops = TRUSTED_PROXY_HOPS): string => {
	const hops = (headers[FORWARDED_FOR_HEADER] ?? "")
		.split(",")
		.map((hop) => hop.trim())
		.filter((hop) => hop !== "");
	return hops.at(-trustedProxyHops) ?? UNKNOWN_CLIENT;
};

export const createTodoRateLimitMiddleware = () =>
	createRateLimitMiddleware<RequestContext>({
		// The wait goes in the Retry-After header (set by the middleware), so the error body only names the cause.
		createLimitExceededError: () => new AppError("RATE_LIMIT_EXCEEDED", { cause: "too_many_requests" }),
		resolveSubject: ({ context, dimension }) => (dimension === "ip" ? resolveClientIp(context.headers) : undefined),
	});

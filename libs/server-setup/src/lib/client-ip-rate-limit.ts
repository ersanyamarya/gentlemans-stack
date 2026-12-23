import { AppError } from "@gentlemans-stack/app-errors";
import { createRateLimitMiddleware } from "@gentlemans-stack/rate-limit/rate-limit.middleware";
import type { RequestContext } from "./context";

const FORWARDED_FOR_HEADER = "x-forwarded-for";
/** Shared bucket for callers whose address cannot be read, so they are limited instead of unlimited. */
const UNKNOWN_CLIENT = "unknown";
/** Cloud Run's front end appends one address to x-forwarded-for. Raise this if another proxy sits in front of it. */
const TRUSTED_PROXY_HOPS = 1;

/**
 * The caller's address. Each trusted proxy appends the address it received, so the entry `trustedProxyHops` places from the
 * right is the one a trusted proxy wrote. Entries further left come from the caller and can be forged.
 */
const resolveClientIp = (headers: Record<string, string | undefined>, trustedProxyHops = TRUSTED_PROXY_HOPS): string => {
	const hops = (headers[FORWARDED_FOR_HEADER] ?? "")
		.split(",")
		.map((hop) => hop.trim())
		.filter((hop) => hop !== "");
	return hops.at(-trustedProxyHops) ?? UNKNOWN_CLIENT;
};

/**
 * Applies a procedure's `rateLimit` meta (rules `by: "ip"`) per client address, with the wait in `Retry-After` and a
 * `RATE_LIMIT_EXCEEDED` refusal. Put it before authentication so refused calls count.
 *
 * A rule with any other `by` throws, because nothing would enforce it. When a second limiter handles that dimension, such as one
 * per user after authentication, name it in `otherDimensions`.
 */
export const createClientIpRateLimitMiddleware = ({ otherDimensions = [] }: { otherDimensions?: readonly string[] } = {}) =>
	createRateLimitMiddleware<RequestContext>({
		// The wait goes in the Retry-After header (set by the middleware), so the error body only names the cause.
		createLimitExceededError: () => new AppError("RATE_LIMIT_EXCEEDED", { cause: "too_many_requests" }),
		resolveSubject: ({ context, dimension }) => {
			if (dimension !== "ip" && !otherDimensions.includes(dimension)) {
				throw new Error(
					`No limiter handles the rate limit rule by "${dimension}". Add one and name it in otherDimensions, or use by "ip".`
				);
			}
			return dimension === "ip" ? resolveClientIp(context.headers) : undefined;
		},
	});

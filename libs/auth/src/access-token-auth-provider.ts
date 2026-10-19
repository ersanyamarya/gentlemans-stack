import { AppError } from "@gentlemans-stack/app-errors";
import type { AuthProvider, Principal } from "./provider";

/** Methods, not properties, so a service's richer logger still fits this shape. */
export type AccessTokenLogger = {
	// biome-ignore lint/style/useConsistentMethodSignatures: method signatures keep the parameters bivariant, so a richer logger still fits
	error(message: string, meta?: Record<string, unknown>): void;
	// biome-ignore lint/style/useConsistentMethodSignatures: method signatures keep the parameters bivariant, so a richer logger still fits
	set(fields: Record<string, unknown>): void;
	// biome-ignore lint/style/useConsistentMethodSignatures: method signatures keep the parameters bivariant, so a richer logger still fits
	warn(message: string, meta?: Record<string, unknown>): void;
};

/** The one rate limiter call this provider makes. `@gentlemans-stack/rate-limit`'s `RateLimiter` fits it. */
export type AccessTokenRateLimiter = {
	check: (input: { key: string; limit: number; windowMs: number }) => Promise<{ allowed: boolean; retryAfterMs: number }>;
};

/** The request fields the access-token provider reads: its logger, the rate limiter, and the response headers for `Retry-After`. */
export type AccessTokenRequestContext<TLogger extends AccessTokenLogger = AccessTokenLogger> = {
	logger: TLogger;
	rateLimiter: AccessTokenRateLimiter;
	responseHeaders: Headers;
};

/** A stored access token, reduced to what this provider needs. IDs may be strings or database IDs (stringified on output). */
export type AccessTokenRecord<TId, TOwnerId, TScope> = {
	id: TId;
	ownerId: TOwnerId;
	scope: TScope;
};

/** The claims an access-token principal carries on top of its owner, so a handler can tell how the caller authenticated. */
export type AccessTokenClaims<TScope> = {
	accessTokenId: string;
	accessTokenScope: TScope;
};

export type RateLimitRule = { limit: number; windowMs: number };

export type AccessTokenAuthProviderConfig<TLogger, TId, TOwnerId, TScope, TIntent, TOwner> = {
	/** Looks up an active (not revoked, not expired) token by its hash. */
	findActiveByHash: (hash: string, logger: TLogger) => Promise<AccessTokenRecord<TId, TOwnerId, TScope> | null>;
	/** Hashes the raw token for lookup, so the raw token is never stored. */
	hashToken: (token: string) => string;
	/** Whether a token with this scope may perform this intent. */
	isIntentAllowed: (intent: TIntent, scope: TScope) => boolean;
	/** Prefix that marks an access token. Tokens without it are left to the next provider in the chain. */
	prefix: string;
	/** Every rule is checked; a request over any one of them is refused. The service chooses the limits. */
	rateLimitRules: readonly RateLimitRule[];
	/** Returns the intent the procedure needs (usually from its metadata). Throws when the procedure has none. */
	resolveIntent: (procedure: unknown, logger: TLogger) => TIntent;
	/**
	 * Loads the owner's claims. Return null to reject the token (the owner no longer exists), or `{}` to accept a token whose
	 * owner simply has nothing to add.
	 */
	resolveOwner: (ownerId: TOwnerId, logger: TLogger) => Promise<TOwner | null>;
	/** Records that the token was used. A failure here is logged and the request still succeeds. */
	touchLastUsed: (id: TId, logger: TLogger) => Promise<unknown>;
};

/** Counts the request against the token's limits. A limiter store failure lets the request through, as on public routes. */
const enforceRateLimit = async (
	tokenId: string,
	{ logger, rateLimiter, responseHeaders }: AccessTokenRequestContext,
	rules: readonly RateLimitRule[]
): Promise<void> => {
	for (const { limit, windowMs } of rules) {
		let result: { allowed: boolean; retryAfterMs: number };
		try {
			// biome-ignore lint/performance/noAwaitInLoops: rules run in order so a refused call is not counted against later rules
			result = await rateLimiter.check({ key: `accessToken:${tokenId}:${windowMs}`, limit, windowMs });
		} catch (error) {
			logger.error("Rate limit store failed; letting the access token request through", { error, windowMs });
			continue;
		}
		if (!result.allowed) {
			responseHeaders.set("retry-after", String(Math.max(1, Math.ceil(result.retryAfterMs / 1000))));
			throw new AppError("RATE_LIMIT_EXCEEDED", { cause: "too_many_requests" });
		}
	}
};

/**
 * Authenticates opaque access tokens (`<prefix>…`). The token is hashed and looked up, never sent to an identity provider.
 * In order: resolve the procedure's intent, look the token up, count it against its rate limits, check its scope allows the
 * intent, load the owner fresh, record the use. The cheap refusals come before the owner lookup. The principal's `id` is the
 * owner's ID, its roles are empty, and its claims are the owner plus the token's ID and scope.
 */
export const createAccessTokenAuthProvider = <
	TLogger extends AccessTokenLogger,
	TId,
	TOwnerId,
	TScope,
	TIntent,
	TOwner extends object,
>(
	config: AccessTokenAuthProviderConfig<TLogger, TId, TOwnerId, TScope, TIntent, TOwner>
): AuthProvider<AccessTokenRequestContext<TLogger>, TOwner & AccessTokenClaims<TScope>> => ({
	verifyToken: async (token, { context, procedure }): Promise<Principal<TOwner & AccessTokenClaims<TScope>> | undefined> => {
		if (!token.startsWith(config.prefix)) {
			return undefined;
		}

		const { logger } = context;
		const intent = config.resolveIntent(procedure, logger);
		const accessToken = await config.findActiveByHash(config.hashToken(token), logger);
		if (!accessToken) {
			throw new AppError("USER_UNAUTHENTICATED", { cause: "invalid_token" });
		}
		const tokenId = String(accessToken.id);
		logger.set({ accessTokenId: tokenId, accessTokenScope: accessToken.scope });
		await enforceRateLimit(tokenId, context, config.rateLimitRules);

		if (!config.isIntentAllowed(intent, accessToken.scope)) {
			logger.warn("Access token scope does not allow this intent", { intent, scope: accessToken.scope });
			throw new AppError("USER_UNAUTHORIZED", { cause: "insufficient_role" }, { intent });
		}
		const owner = await config.resolveOwner(accessToken.ownerId, logger);
		if (!owner) {
			throw new AppError("USER_UNAUTHENTICATED", { cause: "invalid_token" });
		}
		try {
			await config.touchLastUsed(accessToken.id, logger);
		} catch (error) {
			logger.warn("Could not record access token use", { error });
		}

		return {
			claims: { ...owner, accessTokenId: tokenId, accessTokenScope: accessToken.scope },
			id: String(accessToken.ownerId),
			roles: [],
		};
	},
});

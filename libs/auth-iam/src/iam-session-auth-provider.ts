import { createHash } from "node:crypto";
import { AppError } from "@gentlemans-stack/app-errors";
import type { AuthProvider, Principal } from "@gentlemans-stack/auth";

const BEARER_REGEX = /^Bearer\s+(?<token>\S+)\s*$/iu;
const MAX_CACHE_ENTRIES = 1000;
const MAX_CACHE_TTL_MS = 300_000;
const HTTP_TOO_MANY_REQUESTS = 429;

/** Methods, not properties, so a service's richer logger still fits this shape. */
export type IamSessionLogger = {
	// biome-ignore lint/style/useConsistentMethodSignatures: method signatures keep the parameters bivariant, so a richer logger still fits
	error(message: string, meta?: Record<string, unknown>): void;
	// biome-ignore lint/style/useConsistentMethodSignatures: method signatures keep the parameters bivariant, so a richer logger still fits
	warn(message: string, meta?: Record<string, unknown>): void;
};

/** The request fields this provider reads: the raw request headers (for the credential) and the request logger. */
export type IamSessionRequestContext = {
	headers: Record<string, string | undefined>;
	logger: IamSessionLogger;
};

/** The profile fields of the IAM user, carried on the principal. */
export type IamSessionClaims = {
	email: string | undefined;
	/** Whether IAM has verified the email address. Only a verified address may accept an invitation. */
	emailVerified: boolean;
	image: string | undefined;
	name: string | undefined;
};

/** The slice of a `fetch` response this provider reads, so the global `fetch` fits and a test can hand back a plain object. */
export type IamSessionResponse = {
	json: () => Promise<unknown>;
	ok: boolean;
	status: number;
};

export type IamSessionFetch = (
	url: string,
	init: { headers: Record<string, string>; method: "GET" }
) => Promise<IamSessionResponse>;

export type IamSessionAuthProviderConfig = {
	/** How long a verified session is trusted without asking IAM again. Capped at 5 minutes; 0 turns the cache off. */
	cacheTtlMs: number;
	/** Injected so tests need no IAM; pass the global `fetch` in a service. */
	fetch: IamSessionFetch;
	/** The URL of Better Auth's `GET /api/auth/get-session`, read per call so configuration can change it. */
	getSessionUrl: () => string;
	/** Clock for cache expiry, injectable for tests. */
	now?: () => number;
};

type ForwardedCredential = { headers: Record<string, string>; key: string };

type CacheEntry = { expiresAt: number; principal: Principal<IamSessionClaims> };

type IamUser = { email?: unknown; emailVerified?: unknown; id?: unknown; image?: unknown; name?: unknown; role?: unknown };

/** Better Auth answers a cookie request from its signed cache for minutes; a service must see a ban or revocation at once. */
const withoutCookieCache = (url: string): string => {
	const parsed = new URL(url);
	parsed.searchParams.set("disableCookieCache", "true");
	return parsed.toString();
};

const hashCredential = (value: string): string => createHash("sha256").update(value).digest("hex");

/**
 * The header to forward: `Authorization: Bearer <token>` when the request has a bearer token, otherwise `Cookie: <cookie
 * header>`, unchanged. The cache key is a SHA-256 of the forwarded header, so the raw credential is never kept in memory as
 * a key, and a cookie and a bearer token never share an entry.
 */
const toForwardedCredential = (headers: Record<string, string | undefined>): ForwardedCredential | undefined => {
	const bearer = headers.authorization?.match(BEARER_REGEX)?.[1];
	if (bearer) {
		return { headers: { authorization: `Bearer ${bearer}` }, key: hashCredential(`authorization:${bearer}`) };
	}
	if (headers.cookie) {
		return { headers: { cookie: headers.cookie }, key: hashCredential(`cookie:${headers.cookie}`) };
	}
	return undefined;
};

const optionalString = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);

const toRoles = (role: unknown): string[] =>
	typeof role === "string"
		? role
				.split(",")
				.map((part) => part.trim())
				.filter(Boolean)
		: [];

const toPrincipal = (user: IamUser & { id: string }): Principal<IamSessionClaims> => ({
	claims: {
		email: optionalString(user.email),
		emailVerified: user.emailVerified === true,
		image: optionalString(user.image),
		name: optionalString(user.name),
	},
	id: user.id,
	roles: toRoles(user.role),
});

/** The session's own expiry, when IAM sends one, so a cached principal never outlives its session. */
const sessionExpiresAt = (session: unknown): number | undefined => {
	const expiresAt = (session as { expiresAt?: unknown } | null | undefined)?.expiresAt;
	const time = typeof expiresAt === "string" || typeof expiresAt === "number" ? new Date(expiresAt).getTime() : Number.NaN;
	return Number.isNaN(time) ? undefined : time;
};

const unauthenticated = () => new AppError("USER_UNAUTHENTICATED", { cause: "invalid_token" });

/**
 * Resolves the caller by asking the IAM service (Better Auth's get-session) who the request's session cookie or bearer
 * token belongs to. It reads the credential from `context.headers`, not from the `token` argument, because it must know
 * whether to forward it as a cookie or as a bearer token.
 *
 * IAM is the identity authority, so this provider claims every credential it is given: a refused session (401/403, a
 * `null` body, a banned user) throws `USER_UNAUTHENTICATED`, and so does an unreachable IAM or a 5xx (logged as an error),
 * since an outage must never let a request through or on to another provider. A 429 throws `RATE_LIMIT_EXCEEDED`: the session
 * may be fine, so the caller must not be signed out. In a chain it therefore goes last, after any
 * provider that recognises its own tokens (the access-token provider's prefix, say). It returns `undefined` only when the
 * request carries neither a bearer token nor a cookie.
 *
 * Verified principals are cached by a SHA-256 of the credential for `min(cacheTtlMs, 5 min)`, never past the session's own
 * expiry, in a map of at most 1000 entries (the oldest goes first). Failures are never cached. A session revoked or a user
 * banned in IAM is still accepted here until its cache entry expires. Logs carry a fixed message and the status code,
 * never the credential.
 */
export const createIamSessionAuthProvider = <TContext extends IamSessionRequestContext>({
	cacheTtlMs,
	fetch,
	getSessionUrl,
	now = Date.now,
}: IamSessionAuthProviderConfig): AuthProvider<TContext, IamSessionClaims> => {
	const ttlMs = Math.max(0, Math.min(cacheTtlMs, MAX_CACHE_TTL_MS));
	const cache = new Map<string, CacheEntry>();

	const readCache = (key: string): Principal<IamSessionClaims> | undefined => {
		const entry = cache.get(key);
		if (entry && entry.expiresAt > now()) {
			return entry.principal;
		}
		cache.delete(key);
		return undefined;
	};

	const writeCache = (key: string, principal: Principal<IamSessionClaims>, session: unknown): void => {
		const expiresAt = Math.min(now() + ttlMs, sessionExpiresAt(session) ?? Number.POSITIVE_INFINITY);
		if (expiresAt <= now()) {
			return;
		}
		cache.delete(key);
		if (cache.size >= MAX_CACHE_ENTRIES) {
			const oldest = cache.keys().next().value;
			if (oldest !== undefined) {
				cache.delete(oldest);
			}
		}
		cache.set(key, { expiresAt, principal });
	};

	return {
		verifyToken: async (_token, { context }) => {
			const credential = toForwardedCredential(context.headers);
			if (!credential) {
				return;
			}
			const cached = readCache(credential.key);
			if (cached) {
				return cached;
			}

			let response: IamSessionResponse;
			let body: unknown;
			try {
				response = await fetch(withoutCookieCache(getSessionUrl()), { headers: credential.headers, method: "GET" });
				body = response.ok ? await response.json() : undefined;
			} catch (error) {
				context.logger.error("IAM get-session request failed", { errorName: (error as Error | undefined)?.name });
				throw unauthenticated();
			}

			if (response.status === HTTP_TOO_MANY_REQUESTS) {
				context.logger.warn("IAM limited the session check", { status: response.status });
				throw new AppError("RATE_LIMIT_EXCEEDED", { cause: "too_many_requests" });
			}
			if (!response.ok) {
				if (response.status >= 500) {
					context.logger.error("IAM get-session answered with a server error", { status: response.status });
				} else {
					context.logger.warn("IAM refused the session", { status: response.status });
				}
				throw unauthenticated();
			}

			const { session, user } = (body ?? {}) as { session?: unknown; user?: (IamUser & { banned?: unknown }) | null };
			if (!(user && typeof user.id === "string" && user.id)) {
				context.logger.warn("IAM returned no session", { status: response.status });
				throw unauthenticated();
			}
			if (user.banned === true) {
				context.logger.warn("IAM returned a banned user", { status: response.status });
				throw unauthenticated();
			}

			const principal = toPrincipal({ ...user, id: user.id });
			writeCache(credential.key, principal, session);
			return principal;
		},
	};
};

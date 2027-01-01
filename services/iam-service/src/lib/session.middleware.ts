import { AppError } from "@gentlemans-stack/app-errors";
import type { Principal } from "@gentlemans-stack/auth";
import type { IamSessionClaims } from "@gentlemans-stack/auth-iam";
import { createMetrics } from "@gentlemans-stack/observability";
import { os } from "@orpc/server";
import type { IamAuth } from "./auth";

/** The context this middleware reads: the raw request headers and the request logger. Generic so tests need no full `RequestContext`. */
export type SessionMiddlewareContext = {
	headers: Record<string, string | undefined>;
	logger: {
		// biome-ignore lint/style/useConsistentMethodSignatures: method signatures keep the parameters bivariant, so a richer logger still fits
		error(message: string, meta?: Record<string, unknown>): void;
		// biome-ignore lint/style/useConsistentMethodSignatures: method signatures keep the parameters bivariant, so a richer logger still fits
		setUser(userId: string, userName?: string): void;
	};
	principal?: Principal<unknown>;
};

const REJECTION_CAUSES = ["invalid_token", "missing_token"] as const;

export type CreateSessionMiddlewareParams = {
	/** Only `getSession` is used, so a test can pass a stub as well as the real Better Auth instance. */
	auth: { api: Pick<IamAuth["api"], "getSession"> };
};

const toRoles = (role: string | null | undefined): string[] =>
	(role ?? "")
		.split(",")
		.map((part) => part.trim())
		.filter(Boolean);

/** Only the two headers that carry a credential reach Better Auth; the bearer plugin turns `Authorization` into a session. */
const toCredentialHeaders = (headers: Record<string, string | undefined>): Headers | undefined => {
	const credential = new Headers();
	if (headers.authorization) {
		credential.set("authorization", headers.authorization);
	}
	if (headers.cookie) {
		credential.set("cookie", headers.cookie);
	}
	return credential.has("authorization") || credential.has("cookie") ? credential : undefined;
};

/**
 * Resolves the caller of iam-service's own oRPC procedures by asking Better Auth in process who the session cookie or bearer
 * token belongs to, and attaches the `Principal` to context. Other services use `createIamSessionAuthProvider` over HTTP;
 * iam-service owns the sessions, so it skips the round trip.
 *
 * The signed cookie cache is bypassed: the session and user are read from the database on every call, so a revoked
 * session, a ban or a role change takes effect on the next request. No credentials: `missing_token`. No session, an
 * expired one, a banned user or a Better Auth failure: `invalid_token`. Logs never carry the headers or the error object.
 */
export const createSessionMiddleware = <TContext extends SessionMiddlewareContext>({ auth }: CreateSessionMiddlewareParams) => {
	const { authFailures } = createMetrics();
	// Prometheus cannot see a series' first value as an increase, so start at zero and the first event counts.
	for (const cause of REJECTION_CAUSES) {
		authFailures.add(0, { cause });
	}
	/** The error to throw for a rejected request; counts it first. */
	const reject = (cause: (typeof REJECTION_CAUSES)[number]) => {
		authFailures.add(1, { cause });
		return new AppError("USER_UNAUTHENTICATED", { cause });
	};
	return os.$context<TContext>().middleware(async ({ context, next }) => {
		const headers = toCredentialHeaders(context.headers);
		if (!headers) {
			throw reject("missing_token");
		}

		let result: Awaited<ReturnType<typeof auth.api.getSession>>;
		try {
			result = await auth.api.getSession({ headers, query: { disableCookieCache: true } });
		} catch (error) {
			context.logger.error("Better Auth getSession failed", { errorName: (error as Error | undefined)?.name });
			throw reject("invalid_token");
		}

		if (!result?.user || result.user.banned === true) {
			throw reject("invalid_token");
		}
		const { user } = result;

		const principal: Principal<IamSessionClaims> = {
			claims: {
				email: user.email,
				emailVerified: user.emailVerified === true,
				image: user.image ?? undefined,
				name: user.name ?? undefined,
			},
			id: user.id,
			roles: toRoles(user.role),
		};
		context.logger.setUser(user.id);
		const { createdAt, impersonatedBy } = result.session as { createdAt: Date; impersonatedBy?: string | null };

		return next({ context: { ...context, principal, signIn: { at: createdAt, impersonated: Boolean(impersonatedBy) } } });
	});
};

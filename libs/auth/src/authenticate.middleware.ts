import { AppError, isAppError } from "@gentlemans-stack/app-errors";
import { createMetrics } from "@gentlemans-stack/observability";
import { os } from "@orpc/server";
import type { AuthProvider, Principal } from "./provider";

const BEARER_PREFIX_REGEX = /Bearer\s+/giu;

/**
 * The credential a request carries: the bearer token when there is one, otherwise the whole `cookie` header (a browser
 * sends its session cookie, never an `Authorization` header). A provider that handles cookies reads the header from the
 * request context; every other provider sees a value it does not recognise and passes or rejects it as usual.
 */
const extractCredential = (headers: Record<string, string | undefined>): string => {
	const credential = headers.authorization?.replace(BEARER_PREFIX_REGEX, "") || headers.cookie;
	if (!credential) {
		throw new AppError("USER_UNAUTHENTICATED", { cause: "missing_token" });
	}
	return credential;
};

/**
 * Context shape `authenticateRequest` needs. Generic over the caller's full context type so this package never has to
 * import — and can never cyclically depend on — the composition root's concrete `RequestContext`.
 */
export type AuthenticateRequestContext = {
	headers: Record<string, string | undefined>;
	logger: {
		error: (message: string, meta?: Record<string, unknown>) => void;
	};
};

/** Context shape `createAuthenticateMiddleware` needs: `authenticateRequest`'s, plus `setUser` to name the caller in the log. */
export type AuthenticateContext = AuthenticateRequestContext & {
	logger: {
		setUser: (userId: string, userName?: string) => void;
	};
	principal?: Principal<unknown>;
};

export type AuthenticateRequestParams<TContext extends AuthenticateRequestContext, TClaims> = {
	authProvider: AuthProvider<TContext, TClaims>;
	context: TContext;
	procedure: unknown;
};

/**
 * Verifies the request's credential (bearer token, else session cookie) with `authProvider` and returns the caller's `Principal`. A service whose middleware
 * needs more than this step (an intent-based RBAC check after authentication, say) calls it from its own middleware.
 *
 * An `AppError` a provider throws passes through unchanged, since the provider chose it (a refused scope, a rate limit).
 * Any other failure, or a token no provider claims, is an invalid token.
 */
export const authenticateRequest = async <TContext extends AuthenticateRequestContext, TClaims>({
	authProvider,
	context,
	procedure,
}: AuthenticateRequestParams<TContext, TClaims>): Promise<Principal<TClaims>> => {
	const token = extractCredential(context.headers);

	let principal: Principal<TClaims> | undefined;
	try {
		principal = await authProvider.verifyToken(token, { context, procedure });
	} catch (error) {
		if (isAppError(error)) {
			throw error;
		}
		context.logger.error("Error verifying auth token", { error });
		// biome-ignore lint/style/useErrorCause: cause is constrained to a typed enum by AppError's metadata schema
		throw new AppError("USER_UNAUTHENTICATED", { cause: "invalid_token" });
	}
	if (!principal) {
		throw new AppError("USER_UNAUTHENTICATED", { cause: "invalid_token" });
	}

	return principal;
};

/**
 * Runs `authenticateRequest`, names the caller in the request log, and attaches the `Principal` to context. Pair with
 * `requireRole(...)` on individual procedures to enforce access; this middleware only authenticates, it never authorizes.
 */
export const createAuthenticateMiddleware = <TContext extends AuthenticateContext, TClaims = Record<string, unknown>>(
	authProvider: AuthProvider<TContext, TClaims>
) => {
	const { authFailures } = createMetrics();
	// Prometheus cannot see a series' first value as an increase, so start at zero and the first event counts.
	authFailures.add(0);
	return os.$context<TContext>().middleware(async ({ context, next, procedure }) => {
		const principal = await authenticateRequest({ authProvider, context, procedure }).catch((error: unknown) => {
			authFailures.add(1);
			throw error;
		});
		context.logger.setUser(principal.id);

		return next({
			context: {
				...context,
				principal,
			},
		});
	});
};

export type AuthenticateMiddleware = ReturnType<typeof createAuthenticateMiddleware>;

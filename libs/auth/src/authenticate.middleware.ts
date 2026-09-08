import { AppError } from "@gentlemans-stack/app-errors";
import { os } from "@orpc/server";
import type { AuthProvider, Principal } from "./provider";

const BEARER_PREFIX_REGEX = /Bearer\s+/gi;

const extractBearerToken = (authHeader: string | undefined): string => {
	const token = authHeader?.replace(BEARER_PREFIX_REGEX, "");
	if (!token) {
		throw new AppError("USER_UNAUTHENTICATED", { cause: "missing_token" });
	}
	return token;
};

/**
 * Context shape `createAuthenticateMiddleware` needs. Generic over the caller's full context type
 * (via `<TContext>` below) so this middleware never has to import — and can never cyclically
 * depend on — the composition root's concrete `RequestContext`.
 */
export type AuthenticateContext = {
	headers: Record<string, string | undefined>;
	logger: {
		error: (message: string, meta?: Record<string, unknown>) => void;
		setUser: (userId: string, userName?: string) => void;
	};
	principal?: Principal;
};

/**
 * Verifies the request's bearer token via the injected `AuthProvider` and attaches the resulting
 * `Principal` to context. Pair with `requireRole(...)` on individual procedures to enforce access;
 * this middleware only authenticates, it never authorizes.
 */
export const createAuthenticateMiddleware = <TContext extends AuthenticateContext>(authProvider: AuthProvider) =>
	os.$context<TContext>().middleware(async ({ context, next }) => {
		const token = extractBearerToken(context.headers.authorization);

		let principal: Principal;
		try {
			principal = await authProvider.verifyToken(token);
		} catch (error) {
			context.logger.error("Error verifying auth token", { error });
			// biome-ignore lint/style/useErrorCause: cause is constrained to a typed enum by AppError's metadata schema
			throw new AppError("USER_UNAUTHENTICATED", { cause: "invalid_token" });
		}

		context.logger.setUser(principal.id);

		return next({
			context: {
				...context,
				principal,
			},
		});
	});

export type AuthenticateMiddleware = ReturnType<typeof createAuthenticateMiddleware>;

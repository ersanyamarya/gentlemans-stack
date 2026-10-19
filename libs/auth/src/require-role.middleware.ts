import { AppError } from "@gentlemans-stack/app-errors";
import { os } from "@orpc/server";
import type { Principal } from "./provider";

/**
 * Context shape `requireRole` needs. Generic over the caller's full context type so this
 * middleware never has to import the composition root's concrete `RequestContext`.
 */
export type RequireRoleContext = {
	logger: {
		warn: (message: string, meta?: Record<string, unknown>) => void;
	};
	principal?: Principal<unknown>;
};

/**
 * Authorizes a procedure to callers whose `Principal` (attached earlier by
 * `createAuthenticateMiddleware`) carries at least one of the given roles. Call with no roles to
 * require authentication only, with no role check.
 */
export const requireRole = <TContext extends RequireRoleContext>(...roles: string[]) =>
	os.$context<TContext>().middleware(({ context, next }) => {
		const { logger, principal } = context;

		if (!principal) {
			throw new AppError("USER_UNAUTHENTICATED", { cause: "missing_token" });
		}

		if (roles.length > 0 && !roles.some((role) => principal.roles.includes(role))) {
			logger.warn("Forbidden access attempt", { requiredRoles: roles, userId: principal.id });
			throw new AppError("USER_UNAUTHORIZED", { cause: "insufficient_role" }, { requiredRoles: roles });
		}

		return next({ context });
	});

export type RequireRoleMiddleware = ReturnType<typeof requireRole>;

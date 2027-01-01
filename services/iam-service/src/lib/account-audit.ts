import { randomUUID } from "node:crypto";
import { resolveAuditClientIp } from "@gentlemans-stack/audit-domain";
import type { AuditAction, AuditEventInput } from "@gentlemans-stack/audit-model";
import { getTraceContext } from "@gentlemans-stack/observability";
import { createAuthMiddleware, isAPIError } from "better-auth/api";

const SESSION_REVOKE_PATHS = new Set(["/revoke-other-sessions", "/revoke-session", "/revoke-sessions"]);
const SERVICE = "iam-service";
const MAX_USER_AGENT_LENGTH = 200;

export type AccountAuditState = {
	/** The request failed: Better Auth returned an error. Nothing is recorded for a failure. */
	failed: boolean;
	/** A session was created by this request. */
	hasNewSession: boolean;
	path: string;
	/** The sign-in method's endpoints that end in a new session. */
	signInPaths: readonly string[];
	/** The signed-in user's two-factor flag as it was when the request arrived. */
	twoFactorWasEnabled: boolean;
};

/**
 * Which account event a finished Better Auth request is, if any. Two-factor counts as enabled when a signed-in user without it
 * verifies a code (that completes the setup); a sign-in verification has no session yet, so it is a sign-in instead.
 */
export const resolveAccountAction = ({
	failed,
	hasNewSession,
	path,
	signInPaths,
	twoFactorWasEnabled,
}: AccountAuditState): AuditAction | undefined => {
	if (failed) {
		return undefined;
	}
	// Both change the session, so they come before the sign-in check.
	if (path === "/admin/impersonate-user") {
		return "impersonation_started";
	}
	if (path === "/admin/stop-impersonating") {
		return "impersonation_stopped";
	}
	if (path === "/two-factor/verify-totp" && !twoFactorWasEnabled && !hasNewSession) {
		return "two_factor_enabled";
	}
	if (hasNewSession && signInPaths.includes(path)) {
		return "signed_in";
	}
	if (path === "/change-password") {
		return "password_changed";
	}
	if (path === "/passkey/verify-registration") {
		return "passkey_added";
	}
	if (SESSION_REVOKE_PATHS.has(path)) {
		return "session_revoked";
	}
	if (path === "/delete-user") {
		return "account_deleted";
	}
	return undefined;
};

/**
 * Who acted and on whom. Starting an impersonation swaps the admin's session for the user's and stopping swaps it back, so each
 * reads the admin from the other side.
 */
const resolveParties = <User>(action: AuditAction | undefined, sessionUser: User | undefined, newUser: User | undefined) => {
	if (action === "impersonation_started") {
		return { target: newUser, user: sessionUser };
	}
	if (action === "impersonation_stopped") {
		return { target: sessionUser, user: newUser };
	}
	return { target: undefined, user: newUser ?? sessionUser };
};

/** Who and where, for the row. Not for a deleted account: it may be erased already, and nothing would take them out again. */
const personalDetails = (
	action: AuditAction,
	{ email, name }: { email: string; name: string },
	headers: Record<string, string | undefined>
) => {
	if (action === "account_deleted") {
		return { actor: {}, context: {} };
	}
	const ip = resolveAuditClientIp(headers);
	const userAgent = headers["user-agent"]?.slice(0, MAX_USER_AGENT_LENGTH);
	return { actor: { email, name }, context: { ...(ip ? { ip } : {}), ...(userAgent ? { userAgent } : {}) } };
};

/** Better Auth throws its redirects too, and a sign-in through a provider ends in one. */
const isFailure = (returned: unknown) => returned instanceof Error && !(isAPIError(returned) && returned.statusCode < 400);

export type AccountAuditDeps = {
	auditRepository: { record: (event: AuditEventInput) => Promise<unknown> };
	logger: { error: (event: { message: string; [key: string]: unknown }) => void };
	signInPaths: readonly string[];
};

/**
 * Better Auth `hooks.after`: records sign-in, password, two-factor, passkey, session, account-deletion and impersonation events.
 * They belong to the user, not to a workspace, so there is no `workspaceId`. Best effort: a failed write is logged and the
 * request is unaffected. For impersonation the actor is the admin and the target is the impersonated user.
 */
export const createAccountAuditHook = ({ auditRepository, logger, signInPaths }: AccountAuditDeps) =>
	createAuthMiddleware(async (ctx) => {
		const sessionUser = ctx.context.session?.user;
		const action = resolveAccountAction({
			failed: isFailure(ctx.context.returned),
			hasNewSession: Boolean(ctx.context.newSession),
			path: ctx.path,
			signInPaths,
			twoFactorWasEnabled: Boolean((sessionUser as { twoFactorEnabled?: boolean } | undefined)?.twoFactorEnabled),
		});
		const { target, user } = resolveParties(action, sessionUser, ctx.context.newSession?.user);
		if (!(action && user)) {
			return;
		}
		const headers = Object.fromEntries(ctx.request?.headers.entries() ?? []);
		const details = personalDetails(action, user, headers);
		try {
			await auditRepository.record({
				action,
				actor: { id: user.id, ...details.actor, type: "user" },
				context: {
					...details.context,
					requestId: headers["x-request-id"] ?? randomUUID(),
					service: SERVICE,
					...(getTraceContext() ?? {}),
				},
				outcome: "success",
				...(target ? { target: { id: target.id, type: "user" } } : {}),
			});
		} catch (error) {
			logger.error({ action, error: error instanceof Error ? error.message : String(error), message: "Audit write failed" });
		}
	});

import { AppError } from "@gentlemans-stack/app-errors";
import type { Principal } from "@gentlemans-stack/auth";
import { os } from "@orpc/server";

/** Procedure metadata `createRequireIntent` reads: the intent a caller's workspace role must allow. */
export type IntentMeta<TIntent extends string = string> = Readonly<{
	intent?: TIntent;
}>;

/**
 * Context shape `createRequireIntent` needs. Generic over the caller's full context type so this
 * middleware never has to import the composition root's concrete `RequestContext`.
 */
export type RequireIntentContext = {
	logger: {
		warn: (message: string, meta?: Record<string, unknown>) => void;
	};
	principal?: Principal<unknown>;
};

/** What `createRequireIntent` adds to the context of a procedure it lets through. */
export type Membership<TRole extends string = string> = Readonly<{
	role: TRole;
	workspaceId: string;
}>;

export type RequireIntentDeps<TContext extends RequireIntentContext, TIntent extends string, TRole extends string> = {
	/** Reads the target workspace. Defaults to `input.workspaceId`. */
	getWorkspaceId?: (params: { context: TContext; input: unknown }) => unknown;
	isIntentAllowed: (intent: TIntent, role: TRole) => boolean;
	/** The caller's role in the workspace, or `undefined` when they are not a member. */
	resolveRole: (params: { context: TContext; userId: string; workspaceId: string }) => Promise<TRole | undefined>;
};

const readInputWorkspaceId = ({ input }: { input: unknown }): unknown =>
	typeof input === "object" && input !== null ? (input as { workspaceId?: unknown }).workspaceId : undefined;

/**
 * Authorizes a procedure by its `intent` meta against the caller's role in the workspace the
 * request targets, then adds `membership` to the context. Attach it after
 * `createAuthenticateMiddleware`; a procedure it guards must declare an `intent`.
 */
export const createRequireIntent = <TContext extends RequireIntentContext, TIntent extends string, TRole extends string>({
	getWorkspaceId = readInputWorkspaceId,
	isIntentAllowed,
	resolveRole,
}: RequireIntentDeps<TContext, TIntent, TRole>) =>
	os
		.$context<TContext>()
		.$meta<IntentMeta<TIntent>>({})
		.middleware(async ({ context, next, path, procedure }, input) => {
			const { intent } = procedure["~orpc"].meta;

			// A guarded procedure without an intent is a wiring mistake: fail loudly rather than let it through.
			if (!intent) {
				throw new Error(`Procedure "${path.join(".")}" is guarded by requireIntent but declares no intent meta`);
			}

			const { logger, principal } = context;
			if (!principal) {
				throw new AppError("USER_UNAUTHENTICATED", { cause: "missing_token" });
			}

			const workspaceId = getWorkspaceId({ context, input });
			// The middleware can run before the contract validates input, so check the shape here. A missing
			// workspace is an input problem (400), reported the way the repo reports any other; it never passes.
			if (typeof workspaceId !== "string" || workspaceId === "") {
				throw new AppError("INPUT_VALIDATION_ERROR", {
					issues: [{ code: "invalid_type", message: "workspaceId must be a non-empty string", path: ["workspaceId"] }],
				});
			}

			const role = await resolveRole({ context, userId: principal.id, workspaceId });
			if (role === undefined) {
				logger.warn("Workspace access by a non-member", { intent, userId: principal.id, workspaceId });
				throw new AppError("USER_UNAUTHORIZED", { cause: "not_a_member" });
			}

			if (!isIntentAllowed(intent, role)) {
				logger.warn("Forbidden workspace intent", { intent, role, userId: principal.id, workspaceId });
				throw new AppError("USER_UNAUTHORIZED", { cause: "insufficient_role" }, { intent });
			}

			const membership: Membership<TRole> = { role, workspaceId };
			return next({ context: { ...context, membership } });
		});

export type RequireIntentMiddleware = ReturnType<typeof createRequireIntent>;

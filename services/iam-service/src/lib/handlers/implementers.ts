import { AppError } from "@gentlemans-stack/app-errors";
import type { AuditDomainRepository } from "@gentlemans-stack/audit-domain";
import { createAuditMiddleware } from "@gentlemans-stack/audit-domain";
import type { Principal } from "@gentlemans-stack/auth";
import type { IamSessionClaims } from "@gentlemans-stack/auth-iam";
import { createRequireIntent } from "@gentlemans-stack/auth-iam";
import { createIdempotencyMiddleware } from "@gentlemans-stack/idempotency/idempotency.middleware";
import type { IdempotencyStore } from "@gentlemans-stack/idempotency/idempotency-store";
import { createSpanMiddleware } from "@gentlemans-stack/observability/orpc-middleware";
import { createClientIpRateLimitMiddleware } from "@gentlemans-stack/server-setup/client-ip-rate-limit";
import type { RequestContext } from "@gentlemans-stack/server-setup/context";
import { workspaceContract } from "@gentlemans-stack/workspace-contracts";
import type { WorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import type { WorkspaceIntent, WorkspaceRole } from "@gentlemans-stack/workspace-model";
import { isRoleAllowed } from "@gentlemans-stack/workspace-model";
import { implement, os } from "@orpc/server";
import type { ClientSession } from "mongoose";
import type { IamAuth } from "../auth";
import type { DeletionReference } from "../restore-token";
import { readRestoreToken } from "../restore-token";
import { createSessionMiddleware } from "../session.middleware";

/** The context after the session middleware: `principal` is always set, so the intent guard can rely on it. */
type AuthenticatedContext = RequestContext & { principal: Principal<IamSessionClaims> };

/** How repeated `create` and `update` calls are recognized and answered. */
export type IdempotencyParams = {
	/** Commits a handler's writes together with its saved answer. A store that cannot join a transaction needs none. */
	runInTransaction?: <T>(work: (dbSession: ClientSession) => Promise<T>) => Promise<T>;
	store: IdempotencyStore;
	/** How long a finished answer is replayed. */
	ttlMs: number;
};

type CreateImplementersParams = {
	auditRepository: AuditDomainRepository;
	auth: IamAuth;
	idempotency: IdempotencyParams;
	/** Checks the restore tokens. */
	secret: string;
	serviceName: string;
	workspaceRepository: WorkspaceDomainRepository;
};

/** Stands in for a session, which a deleted account never gets: the input's `restoreToken` names the account and the deletion. */
const createRestoreTokenMiddleware = (secret: string) =>
	os.$context<RequestContext>().middleware(({ context, next }, input: unknown) => {
		const deletion = readRestoreToken((input as { restoreToken?: unknown } | undefined)?.restoreToken, secret);
		if (deletion === "expired" || deletion === "invalid") {
			throw new AppError("USER_UNAUTHENTICATED", { cause: `${deletion}_token` });
		}
		const principal: Principal<IamSessionClaims> = { claims: {} as IamSessionClaims, id: deletion.userId, roles: [] };
		return next({ context: { ...context, deletion: deletion satisfies DeletionReference, principal } });
	});

/**
 * The ways a procedure is reached. `deleted` takes a restore token in place of a session. `open` only needs a signed-in user (create, list mine). `guarded` also
 * checks the procedure's declared intent against the caller's role in `input.workspaceId` and adds `membership` to context.
 */
export const createImplementers = ({
	auditRepository,
	auth,
	idempotency,
	secret,
	serviceName,
	workspaceRepository,
}: CreateImplementersParams) => {
	const authenticate = createSessionMiddleware<RequestContext>({ auth });
	const requireIntent = createRequireIntent<AuthenticatedContext, WorkspaceIntent, WorkspaceRole>({
		isIntentAllowed: isRoleAllowed,
		resolveRole: ({ userId, workspaceId }) => workspaceRepository.findMemberRole({ userId, workspaceId }),
	});
	// Before the intent guard, so a denied attempt is recorded too; it reads `workspaceId` from the input itself.
	const audited = createAuditMiddleware<AuthenticatedContext>({ auditRepository, service: serviceName });
	// Last, so the span knows the caller and (for a guarded procedure) the workspace.
	const traced = createSpanMiddleware();
	// Innermost, so a replay has passed every check above and only the handler's answer is saved.
	const replayed = createIdempotencyMiddleware<AuthenticatedContext, ClientSession>({
		createError: (refusal) => new AppError("RESOURCE_CONFLICT", { cause: refusal, resource: "request" }),
		resolveSubject: (context) => context.principal.id,
		resultTtlMs: idempotency.ttlMs,
		runInTransaction: idempotency.runInTransaction,
		store: idempotency.store,
	});
	// `dbSession` is set for a call with a key: handlers pass it to every read and write.
	const base = implement(workspaceContract).$context<RequestContext & { dbSession?: ClientSession }>();
	// First, so a refused call still counts; it applies the `rateLimit` meta of `workspaces.create` and the invitation procedures.
	const limited = base.use(createClientIpRateLimitMiddleware());
	const authenticated = limited.use(authenticate);

	return {
		deleted: limited.use(createRestoreTokenMiddleware(secret)).use(audited).use(traced),
		guarded: authenticated.use(audited).use(requireIntent).use(traced).use(replayed),
		open: authenticated.use(audited).use(traced).use(replayed),
		// No middleware: every procedure is built from `open` or `guarded`. Routing through either would apply its chain
		// a second time to every guarded procedure (a second session lookup, audit pass and span).
		router: base.router,
	};
};

export type Implementers = ReturnType<typeof createImplementers>;

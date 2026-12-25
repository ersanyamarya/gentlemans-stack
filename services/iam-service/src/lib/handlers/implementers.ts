import type { AuditDomainRepository } from "@gentlemans-stack/audit-domain";
import { createAuditMiddleware } from "@gentlemans-stack/audit-domain";
import type { Principal } from "@gentlemans-stack/auth";
import type { IamSessionClaims } from "@gentlemans-stack/auth-iam";
import { createRequireIntent } from "@gentlemans-stack/auth-iam";
import { createSpanMiddleware } from "@gentlemans-stack/observability/orpc-middleware";
import { createClientIpRateLimitMiddleware } from "@gentlemans-stack/server-setup/client-ip-rate-limit";
import type { RequestContext } from "@gentlemans-stack/server-setup/context";
import { workspaceContract } from "@gentlemans-stack/workspace-contracts";
import type { WorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import type { WorkspaceIntent, WorkspaceRole } from "@gentlemans-stack/workspace-model";
import { isRoleAllowed } from "@gentlemans-stack/workspace-model";
import { implement } from "@orpc/server";
import type { IamAuth } from "../auth";
import { createSessionMiddleware } from "../session.middleware";

/** The context after the session middleware: `principal` is always set, so the intent guard can rely on it. */
type AuthenticatedContext = RequestContext & { principal: Principal<IamSessionClaims> };

type CreateImplementersParams = {
	auditRepository: AuditDomainRepository;
	auth: IamAuth;
	serviceName: string;
	workspaceRepository: WorkspaceDomainRepository;
};

/**
 * The two ways a workspace procedure is reached. `open` only needs a signed-in user (create, list mine). `guarded` also
 * checks the procedure's declared intent against the caller's role in `input.workspaceId` and adds `membership` to context.
 */
export const createImplementers = ({ auditRepository, auth, serviceName, workspaceRepository }: CreateImplementersParams) => {
	const authenticate = createSessionMiddleware<RequestContext>({ auth });
	const requireIntent = createRequireIntent<AuthenticatedContext, WorkspaceIntent, WorkspaceRole>({
		isIntentAllowed: isRoleAllowed,
		resolveRole: ({ userId, workspaceId }) => workspaceRepository.findMemberRole({ userId, workspaceId }),
	});
	// Before the intent guard, so a denied attempt is recorded too; it reads `workspaceId` from the input itself.
	const audited = createAuditMiddleware<AuthenticatedContext>({ auditRepository, service: serviceName });
	// Last, so the span knows the caller and (for a guarded procedure) the workspace.
	const traced = createSpanMiddleware();
	const base = implement(workspaceContract).$context<RequestContext>();
	// First, so a refused call still counts; it applies the `rateLimit` meta of `workspaces.create` and the invitation procedures.
	const authenticated = base.use(createClientIpRateLimitMiddleware()).use(authenticate);

	return {
		guarded: authenticated.use(audited).use(requireIntent).use(traced),
		open: authenticated.use(audited).use(traced),
		// No middleware: every procedure is built from `open` or `guarded`. Routing through either would apply its chain
		// a second time to every guarded procedure (a second session lookup, audit pass and span).
		router: base.router,
	};
};

export type Implementers = ReturnType<typeof createImplementers>;

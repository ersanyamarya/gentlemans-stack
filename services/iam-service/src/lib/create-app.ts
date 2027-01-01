import type { AuditDomainRepository } from "@gentlemans-stack/audit-domain";
import type { CacheStore } from "@gentlemans-stack/cache/cache-store";
import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import type { GetHealthData } from "@gentlemans-stack/server-setup/service-server";
import { serviceServerApp } from "@gentlemans-stack/server-setup/service-server";
import type { InvitationDomainRepository, WorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import type { AccountDeletionFlow } from "./account-deletion";
import type { IamAuth } from "./auth";
import { createWorkspaceRouter } from "./handlers";
import type { IdempotencyParams } from "./handlers/implementers";
import { serviceOpenApiSchemas } from "./openapi-schemas";
import { limitSessionChecks } from "./session-check-limit";
import type { SendInvitation } from "./sign-in/types";

type IamServiceDomains = {
	audit: AuditDomainRepository;
	invitation: InvitationDomainRepository;
	workspace: WorkspaceDomainRepository;
};

type CreateIamServiceAppParams = {
	accountDeletion: AccountDeletionFlow;
	auth: IamAuth;
	cache: CacheStore;
	/** Browser origins allowed to call the auth endpoints with cookies. */
	corsOrigins: string[];
	domains: IamServiceDomains;
	getHealthData: GetHealthData | undefined;
	idempotency: IdempotencyParams;
	rateLimiter: RateLimiter;
	/** The secret the restore tokens were signed with. */
	secret: string;
	/** Mails an invitation's link. Without it the link is only returned to the inviter. */
	sendInvitation?: SendInvitation;
	serviceName: string;
	serviceVersion: string;
};

export const createIamServiceApp = ({
	accountDeletion,
	auth,
	cache,
	corsOrigins,
	domains,
	getHealthData,
	idempotency,
	rateLimiter,
	secret,
	sendInvitation,
	serviceName,
	serviceVersion,
}: CreateIamServiceAppParams) => {
	// Each workspace procedure is authenticated against Better Auth in process; most also check an intent (see handlers).
	const router = createWorkspaceRouter({
		accountDeletion,
		auditRepository: domains.audit,
		auth,
		idempotency,
		invitationRepository: domains.invitation,
		secret,
		sendInvitation,
		serviceName,
		workspaceRepository: domains.workspace,
	});

	return {
		...serviceServerApp(router, {
			cache,
			commonSchemas: serviceOpenApiSchemas,
			// Credentialed CORS for /rpc and /api too: a browser sends the session cookie to them from these origins only.
			corsOrigins,
			getHealthData,
			includeBearerAuth: true,
			// Better Auth's reset link carries its token in the path and its verify request in the query; keep both out of the log.
			logExclude: ["/api/auth/reset-password/**", "/api/auth/verify-email"],
			mounts: [
				{
					corsOrigins,
					handler: limitSessionChecks({ cookiePrefix: auth.options.advanced?.cookiePrefix, handler: auth.handler, rateLimiter }),
					openApi: { document: () => auth.api.generateOpenAPISchema(), namespace: "Auth" },
					path: "/api/auth",
				},
			],
			rateLimiter,
			serviceName,
			serviceVersion,
		}),
		domains,
	};
};

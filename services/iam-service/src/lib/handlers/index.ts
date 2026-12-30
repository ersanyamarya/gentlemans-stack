import type { AuditDomainRepository } from "@gentlemans-stack/audit-domain";
import type { InvitationDomainRepository, WorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import type { IamAuth } from "../auth";
import type { SendInvitation } from "../sign-in/types";
import { createAuditHandlers } from "./audit";
import type { IdempotencyParams } from "./implementers";
import { createImplementers } from "./implementers";
import { createInvitationHandlers } from "./invitations";
import { createMemberHandlers } from "./members";
import { createWorkspaceHandlers } from "./workspaces";

type CreateWorkspaceRouterParams = {
	auditRepository: AuditDomainRepository;
	auth: IamAuth;
	idempotency: IdempotencyParams;
	invitationRepository: InvitationDomainRepository;
	sendInvitation?: SendInvitation;
	serviceName: string;
	workspaceRepository: WorkspaceDomainRepository;
};

/** The workspace contract's router. Authentication and the intent guard are applied inside, per procedure. */
export const createWorkspaceRouter = ({
	auditRepository,
	auth,
	idempotency,
	invitationRepository,
	sendInvitation,
	serviceName,
	workspaceRepository,
}: CreateWorkspaceRouterParams) => {
	const implementers = createImplementers({ auditRepository, auth, idempotency, serviceName, workspaceRepository });

	return implementers.router({
		audit: createAuditHandlers({ auditRepository, implementers }),
		invitations: createInvitationHandlers({ implementers, invitationRepository, sendInvitation, workspaceRepository }),
		members: createMemberHandlers({ auth, implementers, workspaceRepository }),
		workspaces: createWorkspaceHandlers({ implementers, invitationRepository, workspaceRepository }),
	});
};

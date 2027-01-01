import type { AuditDomainRepository } from "@gentlemans-stack/audit-domain";
import type { InvitationDomainRepository, WorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import type { AccountDeletionFlow } from "../account-deletion";
import type { IamAuth } from "../auth";
import type { SendInvitation } from "../sign-in/types";
import { createAccountHandlers } from "./account";
import { createAuditHandlers } from "./audit";
import type { IdempotencyParams } from "./implementers";
import { createImplementers } from "./implementers";
import { createInvitationHandlers } from "./invitations";
import { createMemberHandlers } from "./members";
import { createWorkspaceHandlers } from "./workspaces";

type CreateWorkspaceRouterParams = {
	accountDeletion: AccountDeletionFlow;
	auditRepository: AuditDomainRepository;
	auth: IamAuth;
	idempotency: IdempotencyParams;
	invitationRepository: InvitationDomainRepository;
	/** Checks the restore tokens. */
	secret: string;
	sendInvitation?: SendInvitation;
	serviceName: string;
	workspaceRepository: WorkspaceDomainRepository;
};

/** The workspace contract's router. Authentication and the intent guard are applied inside, per procedure. */
export const createWorkspaceRouter = ({
	accountDeletion,
	auditRepository,
	auth,
	idempotency,
	invitationRepository,
	secret,
	sendInvitation,
	serviceName,
	workspaceRepository,
}: CreateWorkspaceRouterParams) => {
	const implementers = createImplementers({ auditRepository, auth, idempotency, secret, serviceName, workspaceRepository });

	return implementers.router({
		account: createAccountHandlers({ accountDeletion, implementers }),
		audit: createAuditHandlers({ auditRepository, implementers }),
		invitations: createInvitationHandlers({ implementers, invitationRepository, sendInvitation, workspaceRepository }),
		members: createMemberHandlers({ auth, implementers, workspaceRepository }),
		workspaces: createWorkspaceHandlers({ implementers, invitationRepository, workspaceRepository }),
	});
};

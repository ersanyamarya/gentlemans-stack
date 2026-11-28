import type { InvitationDomainRepository, WorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import type { IamAuth } from "../auth";
import { createImplementers } from "./implementers";
import { createInvitationHandlers } from "./invitations";
import { createMemberHandlers } from "./members";
import { createWorkspaceHandlers } from "./workspaces";

type CreateWorkspaceRouterParams = {
	auth: IamAuth;
	invitationRepository: InvitationDomainRepository;
	workspaceRepository: WorkspaceDomainRepository;
};

/** The workspace contract's router. Authentication and the intent guard are applied inside, per procedure. */
export const createWorkspaceRouter = ({ auth, invitationRepository, workspaceRepository }: CreateWorkspaceRouterParams) => {
	const implementers = createImplementers({ auth, workspaceRepository });
	const { open } = implementers;

	return open.router({
		invitations: createInvitationHandlers({ implementers, invitationRepository, workspaceRepository }),
		members: createMemberHandlers({ auth, implementers, workspaceRepository }),
		workspaces: createWorkspaceHandlers({ implementers, workspaceRepository }),
	});
};

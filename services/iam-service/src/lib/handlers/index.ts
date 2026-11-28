import type { WorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import type { IamAuth } from "../auth";
import { createImplementers } from "./implementers";
import { createMemberHandlers } from "./members";
import { createWorkspaceHandlers } from "./workspaces";

type CreateWorkspaceRouterParams = {
	auth: IamAuth;
	workspaceRepository: WorkspaceDomainRepository;
};

/** The workspace contract's router. Authentication and the intent guard are applied inside, per procedure. */
export const createWorkspaceRouter = ({ auth, workspaceRepository }: CreateWorkspaceRouterParams) => {
	const implementers = createImplementers({ auth, workspaceRepository });
	const { open } = implementers;

	return open.router({
		members: createMemberHandlers({ implementers, workspaceRepository }),
		workspaces: createWorkspaceHandlers({ implementers, workspaceRepository }),
	});
};

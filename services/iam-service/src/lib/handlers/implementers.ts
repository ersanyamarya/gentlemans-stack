import { createRequireIntent, type IamSessionClaims, type Principal } from "@gentlemans-stack/auth";
import type { RequestContext } from "@gentlemans-stack/server-setup/context";
import { workspaceContract } from "@gentlemans-stack/workspace-contracts";
import type { WorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import { isRoleAllowed, type WorkspaceIntent, type WorkspaceRole } from "@gentlemans-stack/workspace-model";
import { implement } from "@orpc/server";
import type { IamAuth } from "../auth";
import { createSessionMiddleware } from "../session.middleware";

/** The context after the session middleware: `principal` is always set, so the intent guard can rely on it. */
type AuthenticatedContext = RequestContext & { principal: Principal<IamSessionClaims> };

type CreateImplementersParams = {
	auth: IamAuth;
	workspaceRepository: WorkspaceDomainRepository;
};

/**
 * The two ways a workspace procedure is reached. `open` only needs a signed-in user (create, list mine). `guarded` also
 * checks the procedure's declared intent against the caller's role in `input.workspaceId` and adds `membership` to context.
 */
export const createImplementers = ({ auth, workspaceRepository }: CreateImplementersParams) => {
	const authenticate = createSessionMiddleware<RequestContext>({ auth });
	const requireIntent = createRequireIntent<AuthenticatedContext, WorkspaceIntent, WorkspaceRole>({
		isIntentAllowed: isRoleAllowed,
		resolveRole: ({ userId, workspaceId }) => workspaceRepository.findMemberRole({ userId, workspaceId }),
	});
	const open = implement(workspaceContract).$context<RequestContext>().use(authenticate);

	return { guarded: open.use(requireIntent), open };
};

export type Implementers = ReturnType<typeof createImplementers>;

import { AppError } from "@gentlemans-stack/app-errors";
import type { InvitationDomainRepository, WorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import { callerId } from "./caller";
import type { Implementers } from "./implementers";

type WorkspaceHandlersParams = {
	implementers: Implementers;
	invitationRepository: InvitationDomainRepository;
	workspaceRepository: WorkspaceDomainRepository;
};

const notFound = (resource: string) => new AppError("RESOURCE_NOT_FOUND", { resource });

export const createWorkspaceHandlers = ({
	implementers: { guarded, open },
	invitationRepository,
	workspaceRepository,
}: WorkspaceHandlersParams) => ({
	create: open.workspaces.create.handler(({ context, input }) =>
		workspaceRepository.create({ name: input.name, ownerId: callerId(context), session: context.dbSession })
	),

	delete: guarded.workspaces.delete.handler(async ({ input }) => {
		const { id } = await workspaceRepository.delete(input.workspaceId, { version: input.version });
		// Its invites can never be accepted again; remove them rather than leave tokens that point at nothing.
		await invitationRepository.deleteForWorkspace(id);
		return { id };
	}),

	get: guarded.workspaces.get.handler(async ({ input }) => {
		const workspace = await workspaceRepository.findById(input.workspaceId);
		if (!workspace) {
			throw notFound("workspace");
		}
		return workspace;
	}),

	listMine: open.workspaces.listMine.handler(({ context }) => workspaceRepository.listForUser(callerId(context))),

	transferOwner: guarded.workspaces.transferOwner.handler(async ({ context, input }) => {
		const fromUserId = callerId(context);
		if (input.userId === fromUserId) {
			throw new AppError("RESOURCE_CONFLICT", { cause: "already_owner", resource: "workspace" });
		}
		const { status } = await workspaceRepository.transferOwnership({
			fromUserId,
			toUserId: input.userId,
			workspaceId: input.workspaceId,
		});
		if (status === "not_found") {
			throw notFound("workspace");
		}
		if (status === "member_not_found") {
			throw notFound("member");
		}
		if (status === "not_owner") {
			throw new AppError("USER_UNAUTHORIZED", { cause: "insufficient_role" });
		}
		const workspace = await workspaceRepository.findById(input.workspaceId);
		if (!workspace) {
			throw notFound("workspace");
		}
		return workspace;
	}),

	update: guarded.workspaces.update.handler(({ context, input }) =>
		workspaceRepository.rename({ id: input.workspaceId, name: input.name, session: context.dbSession, version: input.version })
	),
});

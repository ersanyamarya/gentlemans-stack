import { AppError } from "@gentlemans-stack/app-errors";
import type { WorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import { callerId } from "./caller";
import type { Implementers } from "./implementers";

type WorkspaceHandlersParams = {
	implementers: Implementers;
	workspaceRepository: WorkspaceDomainRepository;
};

const notFound = (resource: string) => new AppError("RESOURCE_NOT_FOUND", { resource });

export const createWorkspaceHandlers = ({ implementers: { guarded, open }, workspaceRepository }: WorkspaceHandlersParams) => ({
	create: open.workspaces.create.handler(({ context, input }) =>
		workspaceRepository.create({ name: input.name, ownerId: callerId(context) })
	),

	delete: guarded.workspaces.delete.handler(async ({ input }) => {
		const { id } = await workspaceRepository.delete(input.workspaceId);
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

	update: guarded.workspaces.update.handler(({ input }) => workspaceRepository.rename({ id: input.workspaceId, name: input.name })),
});

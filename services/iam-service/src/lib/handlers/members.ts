import { AppError } from "@gentlemans-stack/app-errors";
import type { MemberChangeResult, WorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import type { IamAuth } from "../auth";
import type { Implementers } from "./implementers";

type MemberHandlersParams = {
	auth: IamAuth;
	implementers: Implementers;
	workspaceRepository: WorkspaceDomainRepository;
};

const notFound = (resource: string) => new AppError("RESOURCE_NOT_FOUND", { resource });

const assertUpdated = ({ status }: MemberChangeResult) => {
	if (status === "not_found") {
		throw notFound("workspace");
	}
	if (status === "member_not_found") {
		throw notFound("member");
	}
	if (status === "last_owner") {
		throw new AppError("RESOURCE_CONFLICT", { cause: "last_owner", resource: "workspace" });
	}
};

/**
 * Only an owner may change or remove an owner. An admin has `member:setRole` and `member:remove`, but the target being an
 * owner makes it an escalation, so it is refused here, where the target's current role is known.
 */
const assertMayChange = async (
	workspaceRepository: WorkspaceDomainRepository,
	{ callerRole, userId, workspaceId }: { callerRole: string; userId: string; workspaceId: string }
) => {
	const targetRole = await workspaceRepository.findMemberRole({ userId, workspaceId });
	if (targetRole === "owner" && callerRole !== "owner") {
		throw new AppError("USER_UNAUTHORIZED", { cause: "insufficient_role" });
	}
};

export const createMemberHandlers = ({ auth, implementers: { guarded }, workspaceRepository }: MemberHandlersParams) => {
	const reload = async (workspaceId: string) => {
		const workspace = await workspaceRepository.findById(workspaceId);
		if (!workspace) {
			throw notFound("workspace");
		}
		return workspace;
	};

	return {
		list: guarded.members.list.handler(async ({ input }) => {
			const { members } = await reload(input.workspaceId);
			// Better Auth's own lookup, not its collection (see the backlog rule about reading it directly).
			const { internalAdapter } = await auth.$context;
			return Promise.all(
				members.map(async (member) => {
					const user = await internalAdapter.findUserById(member.userId);
					return { ...member, email: user?.email ?? "", name: user?.name ?? "" };
				})
			);
		}),

		remove: guarded.members.remove.handler(async ({ context, input }) => {
			await assertMayChange(workspaceRepository, {
				callerRole: context.membership.role,
				userId: input.userId,
				workspaceId: input.workspaceId,
			});
			assertUpdated(
				await workspaceRepository.removeMember({
					audit: ({ before, session }) =>
						context.audit.record({ changes: { before }, session, target: { id: input.userId, type: "user" } }),
					userId: input.userId,
					workspaceId: input.workspaceId,
				})
			);
			return reload(input.workspaceId);
		}),

		setRole: guarded.members.setRole.handler(async ({ context, input }) => {
			await assertMayChange(workspaceRepository, {
				callerRole: context.membership.role,
				userId: input.userId,
				workspaceId: input.workspaceId,
			});
			assertUpdated(
				await workspaceRepository.setMemberRole({
					audit: ({ after, before, session }) =>
						context.audit.record({ changes: { after, before }, session, target: { id: input.userId, type: "user" } }),
					role: input.role,
					userId: input.userId,
					workspaceId: input.workspaceId,
				})
			);
			return reload(input.workspaceId);
		}),
	};
};

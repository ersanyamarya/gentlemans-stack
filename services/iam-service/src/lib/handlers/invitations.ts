import { createHash, randomBytes } from "node:crypto";
import { AppError } from "@gentlemans-stack/app-errors";
import type { InvitationDomainRepository, WorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import { callerId } from "./caller";
import type { Implementers } from "./implementers";

type InvitationHandlersParams = {
	implementers: Implementers;
	invitationRepository: InvitationDomainRepository;
	workspaceRepository: WorkspaceDomainRepository;
};

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Only this hash is stored; the token itself is returned once by `create` and never logged. */
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const notFound = (resource: string) => new AppError("RESOURCE_NOT_FOUND", { resource });

export const createInvitationHandlers = ({
	implementers: { guarded, open },
	invitationRepository,
	workspaceRepository,
}: InvitationHandlersParams) => ({
	accept: open.invitations.accept.handler(async ({ context, input }) => {
		const result = await invitationRepository.acceptInvitation({
			email: context.principal.claims.email,
			now: new Date(),
			tokenHash: hashToken(input.token),
			userId: callerId(context),
		});
		switch (result.status) {
			case "accepted": {
				const workspace = await workspaceRepository.findById(result.workspaceId);
				if (!workspace) {
					throw notFound("workspace");
				}
				return workspace;
			}
			case "already_member":
				throw new AppError("RESOURCE_CONFLICT", { cause: "already_member", resource: "workspace" });
			case "email_mismatch":
				throw new AppError("USER_UNAUTHORIZED", { cause: "email_mismatch" });
			case "invite_expired":
			case "invite_used":
				throw new AppError("RESOURCE_CONFLICT", { cause: result.status, resource: "invitation" });
			case "not_found":
				throw notFound("invitation");
			case "workspace_not_found":
				throw notFound("workspace");
			default:
				throw new AppError("INTERNAL_SERVICE_ERROR", {}, { cause: "unknown_accept_status" });
		}
	}),

	create: guarded.invitations.create.handler(async ({ context, input }) => {
		const token = randomBytes(32).toString("base64url");
		const invitation = await invitationRepository.create({
			email: input.email,
			expiresAt: new Date(Date.now() + INVITE_TTL_MS),
			invitedBy: callerId(context),
			role: input.role,
			tokenHash: hashToken(token),
			workspaceId: input.workspaceId,
		});
		return { ...invitation, token };
	}),

	list: guarded.invitations.list.handler(({ input }) =>
		invitationRepository.listPending({ now: new Date(), workspaceId: input.workspaceId })
	),

	revoke: guarded.invitations.revoke.handler(async ({ input }) => {
		const invitation = await invitationRepository.revoke({
			id: input.invitationId,
			now: new Date(),
			workspaceId: input.workspaceId,
		});
		if (!invitation) {
			throw notFound("invitation");
		}
		return invitation;
	}),
});

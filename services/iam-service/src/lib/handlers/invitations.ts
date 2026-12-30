import { createHash, randomBytes } from "node:crypto";
import { AppError } from "@gentlemans-stack/app-errors";
import type { AuditRecordOptions } from "@gentlemans-stack/audit-domain";
import { createMetrics } from "@gentlemans-stack/observability";
import type { InvitationDomainRepository, MemberAuditHook, WorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import type { SendInvitation } from "../sign-in/types";
import { callerId } from "./caller";
import type { Implementers } from "./implementers";

type InvitationHandlersParams = {
	implementers: Implementers;
	invitationRepository: InvitationDomainRepository;
	sendInvitation?: SendInvitation;
	workspaceRepository: WorkspaceDomainRepository;
};

const INVITE_TTL_DAYS = 7;
const INVITE_TTL_MS = INVITE_TTL_DAYS * 24 * 60 * 60 * 1000;

/** Only this hash is stored; the token itself is returned once by `create`, may be mailed to the invitee, and is never logged. */
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const notFound = (resource: string) => new AppError("RESOURCE_NOT_FOUND", { resource });

/** An unverified address can be typed by anyone, so it may not accept an invite that names it. */
const isVerified = (context: { principal: { claims: { emailVerified: boolean } } }) => context.principal.claims.emailVerified;

const unverified = () => new AppError("USER_UNAUTHORIZED", { cause: "email_unverified" });

/** The audit hook for an accepted invite: the row joins the accept transaction, so it exists exactly when the member joined. */
const recordAccepted =
	(context: { audit: { record: (options: AuditRecordOptions) => Promise<unknown> } }): MemberAuditHook =>
	({ after, invitationId, session, workspaceId }) =>
		context.audit.record({
			changes: { after },
			session,
			target: invitationId ? { id: invitationId, type: "invitation" } : undefined,
			workspaceId,
		});

type AcceptResult = Awaited<ReturnType<InvitationDomainRepository["acceptInvitation"]>>;

export const createInvitationHandlers = ({
	implementers: { guarded, open },
	invitationRepository,
	sendInvitation,
	workspaceRepository,
}: InvitationHandlersParams) => {
	const { invitesAccepted } = createMetrics();
	// Prometheus cannot see a series' first value as an increase, so start at zero and the first event counts.
	invitesAccepted.add(0);
	/** Turns the repository's accept result into the joined workspace, or the error the contract declares. */
	const joinedWorkspace = async (result: AcceptResult) => {
		switch (result.status) {
			case "accepted": {
				const workspace = await workspaceRepository.findById(result.workspaceId);
				if (!workspace) {
					throw notFound("workspace");
				}
				invitesAccepted.add(1);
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
	};

	return {
		accept: open.invitations.accept.handler(async ({ context, input }) => {
			if (!isVerified(context)) {
				throw unverified();
			}
			return joinedWorkspace(
				await invitationRepository.acceptInvitation({
					audit: recordAccepted(context),
					email: context.principal.claims.email,
					now: new Date(),
					tokenHash: hashToken(input.token),
					userId: callerId(context),
				})
			);
		}),

		acceptMine: open.invitations.acceptMine.handler(async ({ context, input }) => {
			if (!isVerified(context)) {
				throw unverified();
			}
			return joinedWorkspace(
				await invitationRepository.acceptInvitation({
					audit: recordAccepted(context),
					email: context.principal.claims.email,
					invitationId: input.invitationId,
					now: new Date(),
					userId: callerId(context),
				})
			);
		}),

		create: guarded.invitations.create.handler(async ({ context, input }) => {
			const token = randomBytes(32).toString("base64url");
			// Read first: a failure after the invitation exists would lose its only token.
			// Mail goes out in the inviter's name, so an address they have not proven sends none. The link still works.
			const mail =
				sendInvitation && isVerified(context)
					? { send: sendInvitation, workspace: await workspaceRepository.findById(input.workspaceId) }
					: undefined;
			const invitation = await invitationRepository.create({
				email: input.email,
				expiresAt: new Date(Date.now() + INVITE_TTL_MS),
				invitedBy: callerId(context),
				role: input.role,
				tokenHash: hashToken(token),
				workspaceId: input.workspaceId,
			});
			if (mail?.workspace) {
				const { name } = context.principal.claims;
				mail.send({
					expiresInDays: INVITE_TTL_DAYS,
					inviterName: name || "Someone",
					to: invitation.email,
					token,
					userId: callerId(context),
					workspaceName: mail.workspace.name,
				});
			}
			return { ...invitation, mailed: Boolean(mail?.workspace), token };
		}),

		list: guarded.invitations.list.handler(({ input }) =>
			invitationRepository.listPending({ now: new Date(), workspaceId: input.workspaceId })
		),

		listMine: open.invitations.listMine.handler(async ({ context }) => {
			// Nothing is listed until the address is verified: an unverified person sees no invite, and so cannot learn one exists.
			if (!isVerified(context)) {
				return [];
			}
			const invitations = await invitationRepository.listForEmail({
				email: context.principal.claims.email,
				now: new Date(),
			});
			const named = await Promise.all(
				invitations.map(async (invitation) => ({
					...invitation,
					workspaceName: (await workspaceRepository.findById(invitation.workspaceId))?.name ?? "",
				}))
			);
			// A workspace deleted after the invite was sent has no name; there is nothing to join.
			return named.filter((invitation) => invitation.workspaceName !== "");
		}),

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
	};
};

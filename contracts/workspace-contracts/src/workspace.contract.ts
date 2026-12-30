import type { AuditProcedureMeta } from "@gentlemans-stack/audit-model";
import {
	AUDIT_LIST_DEFAULT_LIMIT,
	AUDIT_LIST_MAX_LIMIT,
	auditListQuerySchema,
	auditPageViewSchema,
} from "@gentlemans-stack/audit-model";
import {
	commonContractErrors,
	rateLimitContractError,
	resourceConflictContractError,
	resourceNotFoundContractError,
} from "@gentlemans-stack/contract-kit/errors";
import type { WorkspaceIntent } from "@gentlemans-stack/workspace-model";
import {
	INVITE_EMAIL_MAX_LENGTH,
	invitableRoleSchema,
	invitationIdSchema,
	invitationSchema,
	WORKSPACE_NAME_MAX_LENGTH,
	workspaceIdSchema,
	workspaceMemberSchema,
	workspaceRoleSchema,
	workspaceSchema,
} from "@gentlemans-stack/workspace-model";
import { oc } from "@orpc/contract";
import { z } from "zod";

export type WorkspaceContractMeta = Readonly<{
	/** What the audit middleware records for this procedure: the action, and how to name its target and changes. */
	audit?: AuditProcedureMeta;
	/** The procedure replays its first response when a call repeats an `Idempotency-Key` (`createIdempotencyMiddleware`). */
	idempotent?: boolean;
	/** What the caller must be allowed to do in the workspace named by `input.workspaceId`; read by `createRequireIntent`. */
	intent?: WorkspaceIntent;
	/** Same shape `createRateLimitMiddleware` reads from `@gentlemans-stack/rate-limit`. Every rule is checked. */
	rateLimit?: Readonly<{
		onStoreFailure?: "closed" | "open";
		rules: readonly { by: string; limit: number; windowMs: number }[];
	}>;
}>;

const base = oc.$meta<WorkspaceContractMeta>({}).errors(commonContractErrors);
const withNotFound = base.errors(resourceNotFoundContractError);
const withMemberErrors = withNotFound.errors(resourceConflictContractError);
const withRateLimit = base.errors(rateLimitContractError);
const withAcceptErrors = withMemberErrors.errors(rateLimitContractError);

/** Roles that can be assigned to someone else. Ownership moves only through `workspaces.transferOwner`. */
export const assignableRoleSchema = workspaceRoleSchema.exclude(["owner"]).meta({ id: "AssignableWorkspaceRole" });

const workspaceInput = z.object({ workspaceId: workspaceIdSchema });

/** A member with the profile fields a members screen shows. Empty strings when the user no longer exists. */
export const workspaceMemberProfileSchema = workspaceMemberSchema
	.extend({ email: z.string(), name: z.string() })
	.meta({ id: "WorkspaceMemberProfile" });

export const createWorkspaceInputSchema = z
	.object({ name: z.string().trim().min(1).max(WORKSPACE_NAME_MAX_LENGTH) })
	.meta({ id: "CreateWorkspaceInput" });
export const updateWorkspaceInputSchema = workspaceInput
	.extend({ name: z.string().trim().min(1).max(WORKSPACE_NAME_MAX_LENGTH), version: workspaceSchema.shape.version })
	.meta({ id: "UpdateWorkspaceInput" });
/** With `version`, the workspace is deleted only if nobody changed it since it was read. */
export const deleteWorkspaceInputSchema = workspaceInput
	.extend({ version: workspaceSchema.shape.version.optional() })
	.meta({ id: "DeleteWorkspaceInput" });
export const deleteWorkspaceResultSchema = z.object({ id: workspaceIdSchema }).meta({ id: "DeleteWorkspaceResult" });
export const setMemberRoleInputSchema = workspaceInput
	.extend({ role: assignableRoleSchema, userId: z.string().min(1) })
	.meta({ id: "SetMemberRoleInput" });
export const removeMemberInputSchema = workspaceInput.extend({ userId: z.string().min(1) }).meta({ id: "RemoveMemberInput" });
export const transferOwnerInputSchema = workspaceInput.extend({ userId: z.string().min(1) }).meta({ id: "TransferOwnerInput" });

/** An invite token: 32 random bytes, base64url without padding. */
export const invitationTokenSchema = z
	.string()
	.regex(/^[A-Za-z0-9_-]{43}$/u)
	.meta({ id: "InvitationToken" });
export const createInvitationInputSchema = workspaceInput
	.extend({ email: z.email().max(INVITE_EMAIL_MAX_LENGTH), role: invitableRoleSchema })
	.meta({ id: "CreateInvitationInput" });
export const createdInvitationSchema = invitationSchema
	.extend({ mailed: z.boolean(), token: invitationTokenSchema })
	.meta({ id: "CreatedWorkspaceInvitation" });
export const revokeInvitationInputSchema = workspaceInput
	.extend({ invitationId: invitationIdSchema })
	.meta({ id: "RevokeInvitationInput" });
export const acceptMyInvitationInputSchema = z.object({ invitationId: invitationIdSchema }).meta({ id: "AcceptMyInvitationInput" });
/** An invitation addressed to the caller, with the workspace's name: the invitee is not a member yet, so cannot read it. */
export const myInvitationSchema = invitationSchema.extend({ workspaceName: z.string() }).meta({ id: "MyWorkspaceInvitation" });
export const acceptInvitationInputSchema = z.object({ token: invitationTokenSchema }).meta({ id: "AcceptInvitationInput" });

const create = withRateLimit
	.errors(resourceConflictContractError)
	.route({
		description: "Create a workspace. The caller becomes its only owner. Send an Idempotency-Key header to make retries safe.",
		method: "POST",
		path: "/workspaces",
		summary: "Create workspace",
	})
	.meta({ idempotent: true, rateLimit: { rules: [{ by: "ip", limit: 30, windowMs: 60_000 }] } })
	.input(createWorkspaceInputSchema)
	.output(workspaceSchema);

const listMine = base
	.route({
		description: "List the workspaces the caller belongs to.",
		method: "GET",
		path: "/workspaces",
		summary: "List my workspaces",
	})
	.output(z.array(workspaceSchema));

/** `limit` is coerced because the REST form of this GET arrives as a query string. */
export const listAuditInputSchema = auditListQuerySchema
	.extend({ limit: z.coerce.number().int().min(1).max(AUDIT_LIST_MAX_LIMIT).default(AUDIT_LIST_DEFAULT_LIMIT) })
	.meta({ id: "ListAuditInput" });

const listAudit = base
	.route({
		description: "A page of the workspace's audit trail, newest first. Owners and admins only; reads are not audited.",
		method: "GET",
		path: "/workspaces/{workspaceId}/audit",
		summary: "List audit events",
	})
	.meta({ intent: "audit:read" })
	.input(listAuditInputSchema)
	.output(auditPageViewSchema);

const get = withNotFound
	.route({
		description: "Get a workspace the caller belongs to.",
		method: "GET",
		path: "/workspaces/{workspaceId}",
		summary: "Get workspace",
	})
	.meta({ intent: "member:list" })
	.input(workspaceInput)
	.output(workspaceSchema);

const update = withMemberErrors
	.route({
		description: "Rename a workspace. Send the version that was read; an old one is refused.",
		method: "PATCH",
		path: "/workspaces/{workspaceId}",
		summary: "Update workspace",
	})
	.meta({
		audit: {
			action: "workspace.renamed",
			changes: ({ input }: { input: z.infer<typeof updateWorkspaceInputSchema> }) => ({ after: { name: input.name } }),
			target: ({ input }: { input: z.infer<typeof updateWorkspaceInputSchema> }) => ({ id: input.workspaceId, type: "workspace" }),
		},
		idempotent: true,
		intent: "workspace:update",
	})
	.input(updateWorkspaceInputSchema)
	.output(workspaceSchema);

const del = withMemberErrors
	.route({
		description: "Delete a workspace.",
		method: "DELETE",
		path: "/workspaces/{workspaceId}",
		summary: "Delete workspace",
	})
	.meta({ intent: "workspace:delete" })
	.input(deleteWorkspaceInputSchema)
	.output(deleteWorkspaceResultSchema);

const transferOwner = withMemberErrors
	.route({
		description: "Make another member the owner. The caller becomes an admin.",
		method: "POST",
		path: "/workspaces/{workspaceId}/transfer-owner",
		summary: "Transfer ownership",
	})
	.meta({ intent: "workspace:transferOwner" })
	.input(transferOwnerInputSchema)
	.output(workspaceSchema);

const listMembers = withNotFound
	.route({
		description: "List the members of a workspace with their roles.",
		method: "GET",
		path: "/workspaces/{workspaceId}/members",
		summary: "List members",
	})
	.meta({ intent: "member:list" })
	.input(workspaceInput)
	.output(z.array(workspaceMemberProfileSchema));

const setMemberRole = withMemberErrors
	.route({
		description: "Change a member's role. Never grants owner, and never changes an owner.",
		method: "PATCH",
		path: "/workspaces/{workspaceId}/members/{userId}",
		summary: "Set member role",
	})
	.meta({
		audit: {
			action: "member.role_changed",
			target: ({ input }: { input: z.infer<typeof setMemberRoleInputSchema> }) => ({ id: input.userId, type: "user" }),
		},
		intent: "member:setRole",
	})
	.input(setMemberRoleInputSchema)
	.output(workspaceSchema);

const removeMember = withMemberErrors
	.route({
		description: "Remove a member. The last owner cannot be removed.",
		method: "DELETE",
		path: "/workspaces/{workspaceId}/members/{userId}",
		summary: "Remove member",
	})
	.meta({
		audit: {
			action: "member.removed",
			target: ({ input }: { input: z.infer<typeof removeMemberInputSchema> }) => ({ id: input.userId, type: "user" }),
		},
		intent: "member:remove",
	})
	.input(removeMemberInputSchema)
	.output(workspaceSchema);

const createInvitation = withRateLimit
	.route({
		description:
			"Invite an email address to the workspace as admin, member or viewer. The token is returned only here, once; it expires after 7 days. `mailed` says whether a mail with the link was queued, which needs the caller's email to be verified.",
		method: "POST",
		path: "/workspaces/{workspaceId}/invitations",
		summary: "Create invitation",
	})
	.meta({
		audit: {
			action: "member.invited",
			changes: ({ input }: { input: z.infer<typeof createInvitationInputSchema> }) => ({ after: { role: input.role } }),
			target: ({ input, output }: { input: z.infer<typeof createInvitationInputSchema>; output?: { id: string } }) =>
				output ? { id: output.id, label: input.email, type: "invitation" } : undefined,
		},
		intent: "member:invite",
		rateLimit: { rules: [{ by: "ip", limit: 30, windowMs: 60_000 }] },
	})
	.input(createInvitationInputSchema)
	.output(createdInvitationSchema);

const listInvitations = base
	.route({
		description: "List the workspace's pending invitations: not used, not revoked, not expired.",
		method: "GET",
		path: "/workspaces/{workspaceId}/invitations",
		summary: "List invitations",
	})
	.meta({ intent: "member:invite" })
	.input(workspaceInput)
	.output(z.array(invitationSchema));

const revokeInvitation = withNotFound
	.route({
		description: "Revoke a pending invitation so its link no longer works.",
		method: "DELETE",
		path: "/workspaces/{workspaceId}/invitations/{invitationId}",
		summary: "Revoke invitation",
	})
	.meta({
		audit: {
			action: "invite.revoked",
			target: ({ input }: { input: z.infer<typeof revokeInvitationInputSchema> }) => ({
				id: input.invitationId,
				type: "invitation",
			}),
		},
		intent: "member:invite",
	})
	.input(revokeInvitationInputSchema)
	.output(invitationSchema);

const acceptInvitation = withAcceptErrors
	.route({
		description:
			"Join a workspace with an invite token. The signed-in user's email must match the invite's; each invite works once.",
		method: "POST",
		path: "/invitations/accept",
		summary: "Accept invitation",
	})
	.meta({ audit: { action: "invite.accepted" }, rateLimit: { rules: [{ by: "ip", limit: 30, windowMs: 60_000 }] } })
	.input(acceptInvitationInputSchema)
	.output(workspaceSchema);

const listMyInvitations = base
	.route({
		description: "List the pending invitations addressed to the caller's email, with the workspace names.",
		method: "GET",
		path: "/invitations/mine",
		summary: "List my invitations",
	})
	.output(z.array(myInvitationSchema));

const acceptMyInvitation = withAcceptErrors
	.route({
		description: "Join a workspace through an invitation addressed to the caller's email, without its link.",
		method: "POST",
		path: "/invitations/{invitationId}/accept",
		summary: "Accept my invitation",
	})
	.meta({ audit: { action: "invite.accepted" }, rateLimit: { rules: [{ by: "ip", limit: 30, windowMs: 60_000 }] } })
	.input(acceptMyInvitationInputSchema)
	.output(workspaceSchema);

export const workspaceContract = {
	audit: {
		list: listAudit,
	},
	invitations: {
		accept: acceptInvitation,
		acceptMine: acceptMyInvitation,
		create: createInvitation,
		list: listInvitations,
		listMine: listMyInvitations,
		revoke: revokeInvitation,
	},
	members: {
		list: listMembers,
		remove: removeMember,
		setRole: setMemberRole,
	},
	workspaces: {
		create,
		delete: del,
		get,
		listMine,
		transferOwner,
		update,
	},
};

import {
	commonContractErrors,
	rateLimitContractError,
	resourceConflictContractError,
	resourceNotFoundContractError,
} from "@gentlemans-stack/contract-kit/errors";
import {
	INVITE_EMAIL_MAX_LENGTH,
	invitableRoleSchema,
	invitationIdSchema,
	invitationSchema,
	WORKSPACE_NAME_MAX_LENGTH,
	type WorkspaceIntent,
	workspaceIdSchema,
	workspaceMemberSchema,
	workspaceRoleSchema,
	workspaceSchema,
} from "@gentlemans-stack/workspace-model";
import { oc } from "@orpc/contract";
import { z } from "zod";

export type WorkspaceContractMeta = Readonly<{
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
	.extend({ name: z.string().trim().min(1).max(WORKSPACE_NAME_MAX_LENGTH) })
	.meta({ id: "UpdateWorkspaceInput" });
export const deleteWorkspaceResultSchema = z.object({ id: workspaceIdSchema }).meta({ id: "DeleteWorkspaceResult" });
export const setMemberRoleInputSchema = workspaceInput
	.extend({ role: assignableRoleSchema, userId: z.string().min(1) })
	.meta({ id: "SetMemberRoleInput" });
export const removeMemberInputSchema = workspaceInput.extend({ userId: z.string().min(1) }).meta({ id: "RemoveMemberInput" });
export const transferOwnerInputSchema = workspaceInput.extend({ userId: z.string().min(1) }).meta({ id: "TransferOwnerInput" });

/** An invite token: 32 random bytes, base64url without padding. */
export const invitationTokenSchema = z
	.string()
	.regex(/^[A-Za-z0-9_-]{43}$/)
	.meta({ id: "InvitationToken" });
export const createInvitationInputSchema = workspaceInput
	.extend({ email: z.email().max(INVITE_EMAIL_MAX_LENGTH), role: invitableRoleSchema })
	.meta({ id: "CreateInvitationInput" });
export const createdInvitationSchema = invitationSchema
	.extend({ token: invitationTokenSchema })
	.meta({ id: "CreatedWorkspaceInvitation" });
export const revokeInvitationInputSchema = workspaceInput
	.extend({ invitationId: invitationIdSchema })
	.meta({ id: "RevokeInvitationInput" });
export const acceptMyInvitationInputSchema = z.object({ invitationId: invitationIdSchema }).meta({ id: "AcceptMyInvitationInput" });
/** An invitation addressed to the caller, with the workspace's name: the invitee is not a member yet, so cannot read it. */
export const myInvitationSchema = invitationSchema.extend({ workspaceName: z.string() }).meta({ id: "MyWorkspaceInvitation" });
export const acceptInvitationInputSchema = z.object({ token: invitationTokenSchema }).meta({ id: "AcceptInvitationInput" });

const create = withRateLimit
	.route({
		description: "Create a workspace. The caller becomes its only owner.",
		method: "POST",
		path: "/workspaces",
		summary: "Create workspace",
	})
	.meta({ rateLimit: { rules: [{ by: "ip", limit: 30, windowMs: 60_000 }] } })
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

const update = withNotFound
	.route({
		description: "Rename a workspace.",
		method: "PATCH",
		path: "/workspaces/{workspaceId}",
		summary: "Update workspace",
	})
	.meta({ intent: "workspace:update" })
	.input(updateWorkspaceInputSchema)
	.output(workspaceSchema);

const del = withNotFound
	.route({
		description: "Delete a workspace.",
		method: "DELETE",
		path: "/workspaces/{workspaceId}",
		summary: "Delete workspace",
	})
	.meta({ intent: "workspace:delete" })
	.input(workspaceInput)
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
	.meta({ intent: "member:setRole" })
	.input(setMemberRoleInputSchema)
	.output(workspaceSchema);

const removeMember = withMemberErrors
	.route({
		description: "Remove a member. The last owner cannot be removed.",
		method: "DELETE",
		path: "/workspaces/{workspaceId}/members/{userId}",
		summary: "Remove member",
	})
	.meta({ intent: "member:remove" })
	.input(removeMemberInputSchema)
	.output(workspaceSchema);

const createInvitation = withRateLimit
	.route({
		description:
			"Invite an email address to the workspace as admin, member or viewer. The token is returned only here, once; it expires after 7 days.",
		method: "POST",
		path: "/workspaces/{workspaceId}/invitations",
		summary: "Create invitation",
	})
	.meta({ intent: "member:invite", rateLimit: { rules: [{ by: "ip", limit: 30, windowMs: 60_000 }] } })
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
	.meta({ intent: "member:invite" })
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
	.meta({ rateLimit: { rules: [{ by: "ip", limit: 30, windowMs: 60_000 }] } })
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
	.meta({ rateLimit: { rules: [{ by: "ip", limit: 30, windowMs: 60_000 }] } })
	.input(acceptMyInvitationInputSchema)
	.output(workspaceSchema);

export const workspaceContract = {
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

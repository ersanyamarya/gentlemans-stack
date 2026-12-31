import { z } from "zod";

export const workspaceIdSchema = z
	.string()
	.regex(/^[0-9a-fA-F]{24}$/u)
	.meta({ id: "WorkspaceId" });

/** Longest user name, workspace name and invitation email the API accepts; the UI forms read the same numbers. */
export const USER_NAME_MAX_LENGTH = 100;
export const WORKSPACE_NAME_MAX_LENGTH = 100;
export const INVITE_EMAIL_MAX_LENGTH = 254;

export const WORKSPACE_ROLES = ["admin", "member", "owner", "viewer"] as const;

export const workspaceRoleSchema = z.enum(WORKSPACE_ROLES).meta({ id: "WorkspaceRole" });

export const workspaceIntentSchema = z
	.enum([
		"audit:read",
		"member:invite",
		"member:list",
		"member:remove",
		"member:setRole",
		"todo:complete",
		"todo:create",
		"todo:delete",
		"todo:read",
		"todo:update",
		"workspace:delete",
		"workspace:transferOwner",
		"workspace:update",
	])
	.meta({ id: "WorkspaceIntent" });

export const workspaceMemberSchema = z
	.object({
		role: workspaceRoleSchema,
		userId: z.string().min(1),
	})
	.meta({ id: "WorkspaceMember" });

export const workspaceSchema = z
	.object({
		createdAt: z.iso.datetime(),
		id: workspaceIdSchema,
		members: z.array(workspaceMemberSchema),
		name: z.string().min(1),
		/** Counts changes to what `update` edits, so an edit made on an old copy is refused. */
		version: z.number().int().min(0),
	})
	.meta({ id: "Workspace" });

export const invitationIdSchema = z
	.string()
	.regex(/^[0-9a-fA-F]{24}$/u)
	.meta({ id: "InvitationId" });

/** Roles an invite can grant. Never `owner`: ownership moves only through a transfer. */
export const INVITABLE_ROLES = ["admin", "member", "viewer"] as const satisfies readonly WorkspaceRole[];

export const invitableRoleSchema = z.enum(INVITABLE_ROLES).meta({ id: "InvitableWorkspaceRole" });

/** A workspace invitation as clients see it. The token is never part of it: only its hash is stored. */
export const invitationSchema = z
	.object({
		createdAt: z.iso.datetime(),
		email: z.email(),
		expiresAt: z.iso.datetime(),
		id: invitationIdSchema,
		invitedBy: z.string().min(1),
		role: invitableRoleSchema,
		workspaceId: workspaceIdSchema,
	})
	.meta({ id: "WorkspaceInvitation" });

export type InvitableRole = z.infer<typeof invitableRoleSchema>;
export type Invitation = z.infer<typeof invitationSchema>;
export type InvitationId = z.infer<typeof invitationIdSchema>;
export type Workspace = z.infer<typeof workspaceSchema>;
export type WorkspaceId = z.infer<typeof workspaceIdSchema>;
export type WorkspaceIntent = z.infer<typeof workspaceIntentSchema>;
export type WorkspaceMember = z.infer<typeof workspaceMemberSchema>;
export type WorkspaceRole = z.infer<typeof workspaceRoleSchema>;

/**
 * Which intents each role may perform. A role never inherits implicitly: every role lists its intents in full, so the
 * table reads as the policy. `todo:delete` is granted to members here; the handler narrows it to their own todos.
 */
const VIEWER_INTENTS = ["member:list", "todo:read"] as const satisfies readonly WorkspaceIntent[];
const MEMBER_INTENTS = [
	...VIEWER_INTENTS,
	"todo:complete",
	"todo:create",
	"todo:delete",
	"todo:update",
] as const satisfies readonly WorkspaceIntent[];
const ADMIN_INTENTS = [
	...MEMBER_INTENTS,
	"audit:read",
	"member:invite",
	"member:remove",
	"member:setRole",
	"workspace:update",
] as const satisfies readonly WorkspaceIntent[];
const OWNER_INTENTS = [
	...ADMIN_INTENTS,
	"workspace:delete",
	"workspace:transferOwner",
] as const satisfies readonly WorkspaceIntent[];

export const ROLE_INTENTS: Readonly<Record<WorkspaceRole, readonly WorkspaceIntent[]>> = Object.freeze({
	admin: ADMIN_INTENTS,
	member: MEMBER_INTENTS,
	owner: OWNER_INTENTS,
	viewer: VIEWER_INTENTS,
});

export const isRoleAllowed = (intent: WorkspaceIntent, role: WorkspaceRole): boolean => ROLE_INTENTS[role].includes(intent);

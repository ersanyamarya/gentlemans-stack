import { describe, expect, expectTypeOf, it } from "vitest";
import type { Workspace, WorkspaceIntent, WorkspaceRole } from "./workspace-model";
import {
	invitableRoleSchema,
	invitationSchema,
	isRoleAllowed,
	ROLE_INTENTS,
	workspaceIdSchema,
	workspaceIntentSchema,
	workspaceRoleSchema,
	workspaceSchema,
} from "./workspace-model";

const workspace = {
	createdAt: "2026-11-28T10:30:00.000Z",
	id: "507f1f77bcf86cd799439011",
	members: [{ role: "owner", userId: "user-1" }],
	name: "Home",
	version: 0,
};

describe("workspaceSchema", () => {
	it("parses the portable workspace representation", () => {
		const result = workspaceSchema.parse(workspace);

		expect(result).toEqual(workspace);
		expectTypeOf(result).toEqualTypeOf<Workspace>();
	});

	it("rejects an unknown role and an empty name", () => {
		expect(workspaceSchema.safeParse({ ...workspace, members: [{ role: "root", userId: "u" }] }).success).toBe(false);
		expect(workspaceSchema.safeParse({ ...workspace, name: "" }).success).toBe(false);
	});
});

describe("workspaceIdSchema", () => {
	it("accepts a serialized MongoDB ObjectId", () => {
		expect(workspaceIdSchema.parse(workspace.id)).toBe(workspace.id);
	});

	it.each(["short", "507f1f77bcf86cd79943901g", "507F1F77BCF86CD7994390110"])("rejects invalid id %s", (id) => {
		expect(workspaceIdSchema.safeParse(id).success).toBe(false);
	});
});

const ALL_INTENTS = workspaceIntentSchema.options;
const ALL_ROLES = workspaceRoleSchema.options;

// Written out literally on purpose: the table in `ROLE_INTENTS` is the policy, and this is the independent check of it.
const EXPECTED: Record<WorkspaceRole, readonly WorkspaceIntent[]> = {
	admin: [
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
		"workspace:update",
	],
	member: ["member:list", "todo:complete", "todo:create", "todo:delete", "todo:read", "todo:update"],
	owner: [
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
	],
	viewer: ["member:list", "todo:read"],
};

describe("isRoleAllowed", () => {
	const pairs = ALL_ROLES.flatMap((role) => ALL_INTENTS.map((intent) => ({ intent, role })));

	it.each(pairs)("$role / $intent", ({ intent, role }) => {
		expect(isRoleAllowed(intent, role)).toBe(EXPECTED[role].includes(intent));
	});

	it("lists exactly the expected intents for every role", () => {
		for (const role of ALL_ROLES) {
			expect([...ROLE_INTENTS[role]].sort()).toEqual([...EXPECTED[role]].sort());
		}
	});

	it("is frozen", () => {
		expect(Object.isFrozen(ROLE_INTENTS)).toBe(true);
	});
});

describe("invitationSchema", () => {
	const invitation = {
		createdAt: "2026-11-28T10:30:00.000Z",
		email: "invitee@example.com",
		expiresAt: "2026-12-05T10:30:00.000Z",
		id: "507f1f77bcf86cd799439012",
		invitedBy: "user-1",
		role: "member",
		workspaceId: "507f1f77bcf86cd799439011",
	};

	it("accepts a serialized invitation and strips a token or its hash", () => {
		expect(invitationSchema.parse({ ...invitation, token: "secret", tokenHash: "hash" })).toEqual(invitation);
	});

	it("rejects an owner role, a bad email and a non-hex id", () => {
		expect(invitationSchema.safeParse({ ...invitation, role: "owner" }).success).toBe(false);
		expect(invitationSchema.safeParse({ ...invitation, email: "not-an-email" }).success).toBe(false);
		expect(invitationSchema.safeParse({ ...invitation, id: "abc" }).success).toBe(false);
	});
});

describe("invitableRoleSchema", () => {
	it("offers every role except owner", () => {
		expect(invitableRoleSchema.options).toEqual(["admin", "member", "viewer"]);
	});
});

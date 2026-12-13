import { describe, expect, expectTypeOf, it } from "vitest";
import type { AuditEvent } from "./audit-model";
import {
	AUDIT_ACTIONS,
	AUDIT_CHANGE_FIELDS,
	AUDIT_LIST_DEFAULT_LIMIT,
	auditEventSchema,
	auditListQuerySchema,
	pickAllowedChanges,
} from "./audit-model";

const WORKSPACE_ID = "64b7f0f2a1b2c3d4e5f60718";

const event = {
	action: "member.role_changed",
	actor: { email: "ada@example.com", id: "user-1", name: "Ada", type: "user" },
	at: "2026-11-30T10:00:00.000Z",
	changes: { after: { role: "admin" }, before: { role: "member" } },
	context: { requestId: "req-1", service: "iam-service", traceId: "0af7651916cd43dd8448eb211c80319c" },
	id: "64b7f0f2a1b2c3d4e5f60719",
	outcome: "success",
	target: { id: "user-2", label: "Grace", type: "user" },
	workspaceId: WORKSPACE_ID,
} as const;

describe("auditEventSchema", () => {
	it("parses a full event and keeps its shape", () => {
		const parsed = auditEventSchema.parse(event);

		expect(parsed).toEqual(event);
		expectTypeOf(parsed).toEqualTypeOf<AuditEvent>();
	});

	it("accepts a system actor without a workspace, target or changes", () => {
		const parsed = auditEventSchema.parse({
			action: "signed_in",
			actor: { id: "user-1", type: "user" },
			at: event.at,
			context: { requestId: "req-2", service: "iam-service" },
			id: event.id,
			outcome: "success",
		});

		expect(parsed.workspaceId).toBeUndefined();
	});

	it("rejects an unknown action, outcome or malformed ids and dates", () => {
		expect(auditEventSchema.safeParse({ ...event, action: "member.exploded" }).success).toBe(false);
		expect(auditEventSchema.safeParse({ ...event, outcome: "maybe" }).success).toBe(false);
		expect(auditEventSchema.safeParse({ ...event, workspaceId: "nope" }).success).toBe(false);
		expect(auditEventSchema.safeParse({ ...event, at: "yesterday" }).success).toBe(false);
	});
});

describe("auditListQuerySchema", () => {
	it("defaults the limit and rejects an oversized one", () => {
		expect(auditListQuerySchema.parse({ workspaceId: WORKSPACE_ID }).limit).toBe(AUDIT_LIST_DEFAULT_LIMIT);
		expect(auditListQuerySchema.safeParse({ limit: 1000, workspaceId: WORKSPACE_ID }).success).toBe(false);
	});
});

describe("pickAllowedChanges", () => {
	it("keeps allow-listed fields and drops the rest", () => {
		const picked = pickAllowedChanges("member.role_changed", {
			after: { passwordHash: "x", role: "admin" },
			before: { role: "member", token: "secret" },
		});

		expect(picked).toEqual({ after: { role: "admin" }, before: { role: "member" } });
	});

	it("returns undefined when nothing is allowed, and for actions with no change fields", () => {
		expect(pickAllowedChanges("member.role_changed", { after: { token: "x" } })).toBeUndefined();
		expect(pickAllowedChanges("password_changed", { after: { role: "admin" } })).toBeUndefined();
		expect(pickAllowedChanges("member.role_changed", undefined)).toBeUndefined();
	});

	it("has an entry for every action", () => {
		expect(Object.keys(AUDIT_CHANGE_FIELDS).sort()).toEqual([...AUDIT_ACTIONS].sort());
	});
});

import type { Principal } from "@gentlemans-stack/auth";
import { call, os } from "@orpc/server";
import type { Mock } from "vitest";
import { describe, expect, it, vi } from "vitest";
import type { IntentMeta } from "./require-intent.middleware";
import { createRequireIntent } from "./require-intent.middleware";

type Intent = "workspace.delete" | "workspace.read";
type Role = "owner" | "viewer";

type TestContext = {
	logger: { warn: Mock<(message: string, meta?: Record<string, unknown>) => void> };
	principal?: Principal<unknown>;
};

const ALLOWED: Record<Role, readonly Intent[]> = { owner: ["workspace.delete", "workspace.read"], viewer: ["workspace.read"] };
const isIntentAllowed = (intent: Intent, role: Role) => ALLOWED[role].includes(intent);

const createContext = (principal?: Principal<unknown>): TestContext => ({ logger: { warn: vi.fn() }, principal });
const user = { claims: {}, id: "user-1", roles: [] } satisfies Principal<unknown>;

const buildProcedure = ({
	getWorkspaceId,
	intent,
	resolveRole,
}: {
	getWorkspaceId?: (params: { context: TestContext; input: unknown }) => unknown;
	intent?: Intent;
	resolveRole: (params: { context: TestContext; userId: string; workspaceId: string }) => Promise<Role | undefined>;
}) =>
	os
		.$context<TestContext>()
		.$meta<IntentMeta<Intent>>({})
		.meta(intent ? { intent } : {})
		.use(createRequireIntent<TestContext, Intent, Role>({ getWorkspaceId, isIntentAllowed, resolveRole }))
		.handler(({ context }) => context.membership);

describe("createRequireIntent", () => {
	it("refuses a request with no principal as unauthenticated, without resolving a role", async () => {
		const resolveRole = vi.fn(async () => "owner" as const);

		await expect(
			call(buildProcedure({ intent: "workspace.read", resolveRole }), { workspaceId: "ws-1" }, { context: createContext() })
		).rejects.toMatchObject({ code: "USER_UNAUTHENTICATED", metadata: { cause: "missing_token" } });
		expect(resolveRole).not.toHaveBeenCalled();
	});

	it("throws a plain error, never passes, for a procedure without intent meta", async () => {
		const resolveRole = vi.fn(async () => "owner" as const);
		const promise = call(buildProcedure({ resolveRole }), { workspaceId: "ws-1" }, { context: createContext(user) });

		await expect(promise).rejects.toThrow("declares no intent meta");
		await expect(promise).rejects.not.toHaveProperty("code");
		expect(resolveRole).not.toHaveBeenCalled();
	});

	it.each([
		["no input", undefined],
		["no workspaceId", {}],
		["a non-string workspaceId", { workspaceId: 42 }],
		["an empty workspaceId", { workspaceId: "" }],
	])("rejects %s as an input validation error, without resolving a role", async (_label, input) => {
		const resolveRole = vi.fn(async () => "owner" as const);

		await expect(
			call(buildProcedure({ intent: "workspace.read", resolveRole }), input, { context: createContext(user) })
		).rejects.toMatchObject({ code: "INPUT_VALIDATION_ERROR", metadata: { issues: [{ path: ["workspaceId"] }] } });
		expect(resolveRole).not.toHaveBeenCalled();
	});

	it("forbids a non-member as not_a_member and logs the attempt", async () => {
		const context = createContext(user);
		const procedure = buildProcedure({ intent: "workspace.read", resolveRole: async () => undefined });

		await expect(call(procedure, { workspaceId: "ws-1" }, { context })).rejects.toMatchObject({
			code: "USER_UNAUTHORIZED",
			metadata: { cause: "not_a_member" },
		});
		expect(context.logger.warn).toHaveBeenCalledWith("Workspace access by a non-member", {
			intent: "workspace.read",
			userId: "user-1",
			workspaceId: "ws-1",
		});
	});

	it("forbids a member whose role lacks the intent as insufficient_role and logs the attempt", async () => {
		const context = createContext(user);
		const procedure = buildProcedure({ intent: "workspace.delete", resolveRole: async () => "viewer" });

		await expect(call(procedure, { workspaceId: "ws-1" }, { context })).rejects.toMatchObject({
			code: "USER_UNAUTHORIZED",
			context: { intent: "workspace.delete" },
			metadata: { cause: "insufficient_role" },
		});
		expect(context.logger.warn).toHaveBeenCalledWith("Forbidden workspace intent", {
			intent: "workspace.delete",
			role: "viewer",
			userId: "user-1",
			workspaceId: "ws-1",
		});
	});

	it("lets an allowed member through with the membership on the handler's context", async () => {
		const procedure = buildProcedure({ intent: "workspace.read", resolveRole: async () => "viewer" });

		await expect(call(procedure, { workspaceId: "ws-1" }, { context: createContext(user) })).resolves.toEqual({
			role: "viewer",
			workspaceId: "ws-1",
		});
	});

	it("resolves the role with the principal's id and the input's workspaceId", async () => {
		const context = createContext(user);
		const resolveRole = vi.fn(async () => "owner" as const);

		await call(buildProcedure({ intent: "workspace.read", resolveRole }), { name: "x", workspaceId: "ws-9" }, { context });

		expect(resolveRole).toHaveBeenCalledWith({ context, userId: "user-1", workspaceId: "ws-9" });
	});

	it("uses a custom getWorkspaceId with the context and input", async () => {
		const context = createContext(user);
		const getWorkspaceId = vi.fn(({ input }: { input: unknown }) => (input as { ws: string }).ws);
		const resolveRole = vi.fn(async () => "owner" as const);

		await expect(
			call(buildProcedure({ getWorkspaceId, intent: "workspace.read", resolveRole }), { ws: "ws-3" }, { context })
		).resolves.toEqual({ role: "owner", workspaceId: "ws-3" });
		expect(getWorkspaceId).toHaveBeenCalledWith({ context, input: { ws: "ws-3" } });
	});

	it("does not swallow an error thrown by the role resolver", async () => {
		const failure = new Error("database down");
		const procedure = buildProcedure({
			intent: "workspace.read",
			resolveRole: () => Promise.reject(failure),
		});

		await expect(call(procedure, { workspaceId: "ws-1" }, { context: createContext(user) })).rejects.toBe(failure);
	});
});

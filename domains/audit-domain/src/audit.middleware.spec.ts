import { AppError } from "@gentlemans-stack/app-errors";
import type { AuditEventInput, AuditProcedureMeta } from "@gentlemans-stack/audit-model";
import { call, os } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";
import type { AuditMiddlewareContext } from "./audit.middleware";
import { createAuditMiddleware } from "./audit.middleware";

const WORKSPACE_ID = "64b7f0f2a1b2c3d4e5f60718";

type Meta = { audit?: AuditProcedureMeta };

const setup = (
	auditRecord = vi.fn((event: AuditEventInput, _options?: { session?: unknown }) =>
		Promise.resolve({ ...event, at: "2026-11-30T10:00:00.000Z", id: "x" })
	)
) => {
	const logger = { error: vi.fn() };
	const middleware = createAuditMiddleware<AuditMiddlewareContext>({
		auditRepository: { record: auditRecord as never },
		service: "iam-service",
	});
	const context: AuditMiddlewareContext = {
		headers: { "user-agent": "vitest", "x-forwarded-for": "1.1.1.1, 203.0.113.9", "x-request-id": "req-1" },
		logger,
		principal: { claims: { email: "ada@example.com", name: "Ada" }, id: "user-1" },
	};
	const procedure = (
		audit: unknown,
		handler: (params: { context: { audit: { record: (o?: object) => Promise<unknown> } } }) => unknown
	) =>
		os
			.$context<AuditMiddlewareContext>()
			.$meta<Meta>({})
			.meta({ audit } as never)
			.use(middleware)
			.handler(handler as never);
	return { auditRecord, context, logger, procedure };
};

describe("createAuditMiddleware", () => {
	it("records a success row with actor, workspace, target, changes and request context", async () => {
		const { auditRecord, context, procedure } = setup();
		const rename = procedure(
			{
				action: "workspace.renamed",
				changes: ({ input }: { input: { name: string } }) => ({ after: { name: input.name } }),
				target: ({ input }: { input: { workspaceId: string } }) => ({ id: input.workspaceId, type: "workspace" }),
			},
			() => ({ ok: true })
		);

		await call(rename, { name: "New", workspaceId: WORKSPACE_ID }, { context });

		expect(auditRecord).toHaveBeenCalledTimes(1);
		expect(auditRecord.mock.calls[0]?.[0]).toMatchObject({
			action: "workspace.renamed",
			actor: { email: "ada@example.com", id: "user-1", name: "Ada", type: "user" },
			changes: { after: { name: "New" } },
			context: { ip: "203.0.113.9", requestId: "req-1", service: "iam-service", userAgent: "vitest" },
			outcome: "success",
			target: { id: WORKSPACE_ID, type: "workspace" },
			workspaceId: WORKSPACE_ID,
		});
	});

	it("records denied for a 403 and failed for any other error, and rethrows", async () => {
		const { auditRecord, context, procedure } = setup();
		const denied = procedure({ action: "member.removed" }, () => {
			throw new AppError("USER_UNAUTHORIZED", { cause: "insufficient_role" });
		});
		const failed = procedure({ action: "member.removed" }, () => {
			throw new Error("boom");
		});

		await expect(call(denied, { workspaceId: WORKSPACE_ID }, { context })).rejects.toThrow();
		await expect(call(failed, { workspaceId: WORKSPACE_ID }, { context })).rejects.toThrow("boom");

		expect(auditRecord.mock.calls.map(([event]) => event.outcome)).toEqual(["denied", "failed"]);
	});

	it("skips its own success row when the handler recorded explicitly, and passes the session through", async () => {
		const { auditRecord, context, procedure } = setup();
		const session = { id: "session" };
		const setRole = procedure({ action: "member.role_changed" }, async ({ context: { audit } }) => {
			await audit.record({ changes: { after: { role: "admin" }, before: { role: "member" } }, session } as never);
			return { ok: true };
		});

		await call(setRole, { workspaceId: WORKSPACE_ID }, { context });

		expect(auditRecord).toHaveBeenCalledTimes(1);
		expect(auditRecord.mock.calls[0]?.[1]).toEqual({ session });
		expect(auditRecord.mock.calls[0]?.[0].changes).toEqual({ after: { role: "admin" }, before: { role: "member" } });
	});

	it("still records a failure after an explicit record that was rolled back", async () => {
		const { auditRecord, context, procedure } = setup();
		const handler = procedure({ action: "member.role_changed" }, async ({ context: { audit } }) => {
			await audit.record();
			throw new AppError("RESOURCE_CONFLICT", { cause: "last_owner", resource: "workspace" });
		});

		await expect(call(handler, { workspaceId: WORKSPACE_ID }, { context })).rejects.toThrow();

		expect(auditRecord.mock.calls.map(([event]) => event.outcome)).toEqual(["success", "failed"]);
	});

	it("passes through when an outer run already owns the recorder, so a nested use still writes one row", async () => {
		const { auditRecord, context } = setup();
		const nestedMiddleware = createAuditMiddleware<AuditMiddlewareContext>({
			auditRepository: { record: auditRecord as never },
			service: "iam-service",
		});
		const nested = os
			.$context<AuditMiddlewareContext>()
			.$meta<Meta>({})
			.meta({ audit: { action: "member.role_changed" } } as never)
			.use(nestedMiddleware)
			.use(nestedMiddleware)
			.handler((async ({ context: { audit } }: { context: { audit: { record: () => Promise<unknown> } } }) => {
				await audit.record();
				return { ok: true };
			}) as never);

		await call(nested, { workspaceId: WORKSPACE_ID }, { context });

		expect(auditRecord).toHaveBeenCalledTimes(1);
	});

	it("logs a failed audit write and lets the request succeed", async () => {
		const { context, logger, procedure } = setup(vi.fn(() => Promise.reject(new Error("mongo down"))));
		const handler = procedure({ action: "todo.deleted" }, () => ({ ok: true }));

		await expect(call(handler, { workspaceId: WORKSPACE_ID }, { context })).resolves.toEqual({ ok: true });

		expect(logger.error).toHaveBeenCalledWith("Audit write failed", { action: "todo.deleted", error: "mongo down" });
	});

	it("does nothing for a procedure without audit meta, and fails loudly if its handler records", async () => {
		const { auditRecord, context, procedure } = setup();
		const plain = procedure(undefined, () => ({ ok: true }));
		const recording = procedure(undefined, ({ context: { audit } }) => audit.record());

		await expect(call(plain, {}, { context })).resolves.toEqual({ ok: true });
		await expect(call(recording, {}, { context })).rejects.toThrow("declares no audit meta");
		expect(auditRecord).not.toHaveBeenCalled();
	});
});

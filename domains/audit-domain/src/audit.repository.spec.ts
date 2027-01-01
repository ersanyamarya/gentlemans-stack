import type { AuditEventInput } from "@gentlemans-stack/audit-model";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection } from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createAuditDomainRepository } from "./audit.repository";
import { getAuditEventModel } from "./audit.schema";

const WORKSPACE_ID = "64b7f0f2a1b2c3d4e5f60718";
const OTHER_WORKSPACE_ID = "64b7f0f2a1b2c3d4e5f60799";
const objectIdPattern = /^[0-9a-f]{24}$/u;

const event = (overrides: Partial<AuditEventInput> = {}): AuditEventInput => ({
	action: "member.role_changed",
	actor: { email: "ada@example.com", id: "user-1", name: "Ada", type: "user" },
	changes: { after: { role: "admin" }, before: { role: "member" } },
	context: { requestId: "req-1", service: "iam-service", traceId: "0af7651916cd43dd8448eb211c80319c" },
	outcome: "success",
	target: { id: "user-2", label: "Grace", type: "user" },
	workspaceId: WORKSPACE_ID,
	...overrides,
});

describe("createAuditDomainRepository", () => {
	let connection: Connection;
	let replSet: MongoMemoryReplSet;

	const initializationLogger = { info: vi.fn() } as unknown as Parameters<typeof createAuditDomainRepository>[1];

	beforeAll(async () => {
		replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
		connection = await createConnection(replSet.getUri(), { dbName: `audit-domain-${process.pid}` }).asPromise();
		await getAuditEventModel(connection).init();
	}, 60_000);

	afterEach(async () => {
		await Promise.all(Object.values(connection.collections).map((collection) => collection.deleteMany({})));
		vi.clearAllMocks();
	});

	afterAll(async () => {
		await connection?.close();
		await replSet?.stop();
	});

	const createRepository = () => createAuditDomainRepository(connection, initializationLogger);

	describe("record", () => {
		it("stores an event with a serialized id and time", async () => {
			const stored = await createRepository().record(event());

			expect(stored.id).toMatch(objectIdPattern);
			expect(new Date(stored.at).toISOString()).toBe(stored.at);
			expect(stored).toMatchObject({ action: "member.role_changed", actor: { id: "user-1" }, workspaceId: WORKSPACE_ID });
		});

		it("keeps only the changes the action allows", async () => {
			const stored = await createRepository().record(
				event({ changes: { after: { passwordHash: "x", role: "admin" }, before: { role: "member", token: "t" } } })
			);

			expect(stored.changes).toEqual({ after: { role: "admin" }, before: { role: "member" } });
		});

		it("stores no changes for an action without change fields", async () => {
			const stored = await createRepository().record(
				event({ action: "password_changed", changes: { after: { role: "admin" } }, target: undefined, workspaceId: undefined })
			);

			expect(stored.changes).toBeUndefined();
			expect(stored.workspaceId).toBeUndefined();
		});

		it("rejects an event that breaks the portable schema", async () => {
			await expect(createRepository().record(event({ workspaceId: "nope" }))).rejects.toThrow();
		});

		it("commits with the caller's transaction and disappears when it aborts", async () => {
			const repository = createRepository();
			const model = getAuditEventModel(connection);

			await connection.transaction(async (session) => {
				await repository.record(event(), { session });
			});
			expect(await model.countDocuments()).toBe(1);

			await expect(
				connection.transaction(async (session) => {
					await repository.record(event({ action: "member.removed" }), { session });
					throw new Error("the change failed");
				})
			).rejects.toThrow("the change failed");
			expect(await model.countDocuments()).toBe(1);
		});
	});

	describe("list", () => {
		it("returns a workspace's events newest first and nothing from another workspace", async () => {
			const repository = createRepository();
			await repository.record(event({ context: { requestId: "first", service: "iam-service" } }));
			await repository.record(event({ context: { requestId: "second", service: "iam-service" } }));
			await repository.record(event({ workspaceId: OTHER_WORKSPACE_ID }));

			const { items } = await repository.list({ workspaceId: WORKSPACE_ID });

			expect(items.map(({ context }) => context.requestId)).toEqual(["second", "first"]);
		});

		it("filters by action and by actor", async () => {
			const repository = createRepository();
			await repository.record(event());
			await repository.record(event({ action: "member.removed", actor: { id: "user-9", type: "user" } }));

			expect((await repository.list({ action: "member.removed", workspaceId: WORKSPACE_ID })).items).toHaveLength(1);
			const byActor = await repository.list({ actorId: "user-9", workspaceId: WORKSPACE_ID });
			expect(byActor.items.map(({ action }) => action)).toEqual(["member.removed"]);
		});

		it("pages with a cursor until the end", async () => {
			const repository = createRepository();
			for (const requestId of ["a", "b", "c", "d", "e"]) {
				// biome-ignore lint/performance/noAwaitInLoops: rows must be written in order so "newest first" is checkable
				await repository.record(event({ context: { requestId, service: "iam-service" } }));
			}

			const first = await repository.list({ limit: 2, workspaceId: WORKSPACE_ID });
			const second = await repository.list({ cursor: first.nextCursor, limit: 2, workspaceId: WORKSPACE_ID });
			const third = await repository.list({ cursor: second.nextCursor, limit: 2, workspaceId: WORKSPACE_ID });

			expect(first.items.map(({ context }) => context.requestId)).toEqual(["e", "d"]);
			expect(second.items.map(({ context }) => context.requestId)).toEqual(["c", "b"]);
			expect(third.items.map(({ context }) => context.requestId)).toEqual(["a"]);
			expect(third.nextCursor).toBeUndefined();
		});

		it("ignores a malformed cursor and returns the first page", async () => {
			const repository = createRepository();
			await repository.record(event());

			const { items } = await repository.list({ cursor: "not-a-cursor", workspaceId: WORKSPACE_ID });

			expect(items).toHaveLength(1);
		});
	});

	describe("append-only", () => {
		it("exposes record and list, and one way to take a person out", () => {
			expect(Object.keys(createRepository()).sort()).toEqual(["anonymizeUser", "list", "record"]);
		});

		it("creates the three list indexes", async () => {
			const indexes = await getAuditEventModel(connection).collection.indexes();
			const keys = indexes.map(({ key }) => Object.keys(key).join(","));

			expect(keys).toEqual(expect.arrayContaining(["workspaceId,at", "workspaceId,action,at", "actor.id,at"]));
		});
	});

	describe("anonymizeUser", () => {
		const rows = async () =>
			(await getAuditEventModel(connection).find().sort({ _id: 1 }).lean()).map(({ actor, changes, context, target }) => ({
				actor,
				changes,
				context,
				target,
			}));

		it("takes out the person's details and keeps the rows, and those of everyone else", async () => {
			const repository = createAuditDomainRepository(connection, initializationLogger);
			const context = { ip: "10.0.0.1", requestId: "req-1", service: "iam-service", userAgent: "A Browser" };
			const grace = { email: "grace@example.com", id: "user-2", name: "Grace", type: "user" } as const;
			await repository.record(event({ context }));
			await repository.record(event({ actor: grace, context, target: { id: "i", label: "ADA@example.com", type: "invitation" } }));
			await repository.record(event({ actor: grace, context, workspaceId: OTHER_WORKSPACE_ID }));
			const plain = { requestId: "req-1", service: "iam-service" };
			const changes = { after: { role: "admin" }, before: { role: "member" } };
			const user = { id: "user-1", email: "ada@example.com" };
			const anonymize = () => repository.anonymizeUser({ email: user.email, userId: user.id, workspaceIds: [OTHER_WORKSPACE_ID] });

			await anonymize();

			const expected = [
				{ actor: { id: "user-1", type: "user" }, changes, context: plain, target: { id: "user-2", label: "Grace", type: "user" } },
				{ actor: grace, changes, context, target: { id: "i", type: "invitation" } },
				{ actor: grace, changes: undefined, context, target: { id: "user-2", type: "user" } },
			];
			expect(await rows()).toEqual(expected);
			await anonymize();
			expect(await rows()).toEqual(expected);
			expect((await repository.list({ workspaceId: WORKSPACE_ID })).items).toHaveLength(2);
		});

		it("touches no label when the address is unknown", async () => {
			const repository = createAuditDomainRepository(connection, initializationLogger);
			await repository.record(event({ target: { id: "user-2", type: "user" } }));
			await repository.record(event());
			await repository.anonymizeUser({ email: undefined, userId: "nobody", workspaceIds: [] });

			expect((await rows()).map(({ target }) => target?.label)).toEqual([undefined, "Grace"]);
		});
	});
});

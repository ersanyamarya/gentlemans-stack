import { isAppError } from "@gentlemans-stack/app-errors";
import { todoSchema } from "@gentlemans-stack/todo-model";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection, Types } from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createTodoDomainRepository } from "./todo.repository";
import { getTodoModel } from "./todo.schema";

const objectIdPattern = /^[0-9a-f]{24}$/u;

describe("createTodoDomainRepository", () => {
	let connection: Connection;
	let mongoServer: MongoMemoryReplSet;

	const initializationLogger = { info: vi.fn() } as unknown as Parameters<typeof createTodoDomainRepository>[1];

	beforeAll(async () => {
		// A service saves a keyed write in a transaction, which a standalone mongod refuses.
		mongoServer = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
		connection = await createConnection(mongoServer.getUri(), { dbName: `todo-domain-${process.pid}` }).asPromise();
		await getTodoModel(connection).init();
	}, 60_000);

	afterEach(async () => {
		await Promise.all(Object.values(connection.collections).map((collection) => collection.deleteMany({})));
		vi.clearAllMocks();
	});

	afterAll(async () => {
		await connection?.close();
		await mongoServer?.stop();
	});

	it("initializes an idempotent model", () => {
		const model = getTodoModel(connection);
		createTodoDomainRepository(connection, initializationLogger);

		expect(getTodoModel(connection)).toBe(model);
		expect(initializationLogger.info).toHaveBeenCalledWith({ message: "Initializing Todo Domain Repository" });
	});

	const WORKSPACE_A = new Types.ObjectId().toHexString();
	const WORKSPACE_B = new Types.ObjectId().toHexString();
	const params = (title: string, workspaceId = WORKSPACE_A) => ({ ownerId: "user-1", title, workspaceId });

	const listOf = async (workspaceId: string) =>
		(await createTodoDomainRepository(connection, initializationLogger).list({ limit: 50, workspaceId })).items;

	it("creates todos and lists them newest first", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);

		const first = await repository.create(params("Write plan"));
		const second = await repository.create(params("Ship it"));

		expect(first).toMatchObject({ done: false, ownerId: "user-1", title: "Write plan", workspaceId: WORKSPACE_A });
		expect(first.id).toMatch(objectIdPattern);
		expect(first.createdAt).toBe(new Date(first.createdAt).toISOString());
		expect(todoSchema.safeParse(first).success).toBe(true);
		expect(await listOf(WORKSPACE_A)).toEqual([second, first]);
	});

	it("lists page after page, and a todo added meanwhile moves none of them", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const add = (title: string) => repository.create(params(title));
		const [a, b, c, d] = [await add("a"), await add("b"), await add("c"), await add("d")];
		await repository.create(params("elsewhere", WORKSPACE_B));

		const first = await repository.list({ limit: 2, workspaceId: WORKSPACE_A });
		expect(await repository.list({ limit: 1, workspaceId: WORKSPACE_A })).toEqual({ items: [d], nextCursor: d.id });
		await add("e");
		const second = await repository.list({ cursor: first.nextCursor, limit: 2, workspaceId: WORKSPACE_A });

		expect(first).toEqual({ items: [d, c], nextCursor: c.id });
		expect(second).toEqual({ items: [b, a] });
	});

	it("lists only the todos of the requested workspace", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const inA = await repository.create(params("In A"));
		const inB = await repository.create(params("In B", WORKSPACE_B));

		expect(await listOf(WORKSPACE_A)).toEqual([inA]);
		expect(await listOf(WORKSPACE_B)).toEqual([inB]);
		expect(await listOf(new Types.ObjectId().toHexString())).toEqual([]);
	});

	it("finds a todo by id inside its workspace only", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const created = await repository.create(params("Write plan"));

		expect(await repository.findById({ id: created.id, workspaceId: WORKSPACE_A })).toEqual(created);
		expect(await repository.findById({ id: created.id, workspaceId: WORKSPACE_B })).toBeUndefined();
		expect(await repository.findById({ id: new Types.ObjectId().toHexString(), workspaceId: WORKSPACE_A })).toBeUndefined();
	});

	it("completes a todo by id", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const created = await repository.create(params("Write plan"));

		const completed = await repository.complete({ id: created.id, workspaceId: WORKSPACE_A });

		expect(completed).toMatchObject({ done: true, id: created.id, title: "Write plan" });
	});

	it("throws RESOURCE_NOT_FOUND when completing a missing todo", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);

		const attempt = repository.complete({ id: new Types.ObjectId().toString(), workspaceId: WORKSPACE_A });

		await expect(attempt).rejects.toSatisfy((error: unknown) => isAppError(error) && error.code === "RESOURCE_NOT_FOUND");
	});

	it("does not complete or delete a todo of another workspace", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const created = await repository.create(params("Write plan"));

		const notFound = (error: unknown) => isAppError(error) && error.code === "RESOURCE_NOT_FOUND";

		await Promise.all([
			expect(repository.complete({ id: created.id, workspaceId: WORKSPACE_B })).rejects.toSatisfy(notFound),
			expect(repository.delete({ id: created.id, workspaceId: WORKSPACE_B })).rejects.toSatisfy(notFound),
		]);
		expect(await listOf(WORKSPACE_A)).toEqual([created]);
	});

	it("deletes a todo by id", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const created = await repository.create(params("Write plan"));

		const deleted = await repository.delete({ id: created.id, workspaceId: WORKSPACE_A });

		expect(deleted).toMatchObject({ id: created.id });
		expect(await listOf(WORKSPACE_A)).toEqual([]);
	});

	it("throws RESOURCE_NOT_FOUND when deleting a missing todo", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);

		const attempt = repository.delete({ id: new Types.ObjectId().toString(), workspaceId: WORKSPACE_A });

		await expect(attempt).rejects.toSatisfy((error: unknown) => isAppError(error) && error.code === "RESOURCE_NOT_FOUND");
	});

	const refused = (code: string, cause?: string) => (error: unknown) =>
		isAppError(error) && error.code === code && (cause === undefined || (error.metadata as { cause?: string }).cause === cause);
	const at = (id: string, version: number) => ({ id, version, workspaceId: WORKSPACE_A });

	it("updates only the sent fields and raises the version", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const created = await repository.create(params("Write plan"));

		expect(created.version).toBe(0);
		expect(await repository.update({ ...at(created.id, 0), title: "Ship it" })).toMatchObject({
			done: false,
			title: "Ship it",
			version: 1,
		});
		expect(await repository.update({ ...at(created.id, 1), done: true })).toMatchObject({
			done: true,
			title: "Ship it",
			version: 2,
		});
	});

	it.each([0, 2])("refuses version %i of a todo at version 1 and keeps its title", async (version) => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const { id } = await repository.create(params("Write plan"));
		await repository.update({ ...at(id, 0), title: "Saved" });

		await expect(repository.update({ ...at(id, version), title: "Lost" })).rejects.toSatisfy(
			refused("RESOURCE_CONFLICT", "version_outdated")
		);
		await expect(repository.delete(at(id, version))).rejects.toSatisfy(refused("RESOURCE_CONFLICT", "version_outdated"));
		expect(await repository.findById({ id, workspaceId: WORKSPACE_A })).toMatchObject({ title: "Saved", version: 1 });
		await expect(repository.delete(at(id, 1))).resolves.toMatchObject({ id });
	});

	it("answers RESOURCE_NOT_FOUND for another workspace's todo, whatever the version", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const { id } = await repository.create(params("Write plan"));

		await expect(repository.update({ id, title: "x", version: 0, workspaceId: WORKSPACE_B })).rejects.toSatisfy(
			refused("RESOURCE_NOT_FOUND")
		);
		await expect(repository.delete({ id, version: 0, workspaceId: WORKSPACE_B })).rejects.toSatisfy(refused("RESOURCE_NOT_FOUND"));
	});

	it("lets exactly one of two parallel updates through, also on a todo stored without a version", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const { id } = await repository.create(params("Write plan"));
		await getTodoModel(connection).collection.updateOne({ _id: new Types.ObjectId(id) }, { $unset: { version: 1 } });
		expect((await repository.findById({ id, workspaceId: WORKSPACE_A }))?.version).toBe(0);

		const results = await Promise.allSettled([
			repository.update({ ...at(id, 0), title: "first" }),
			repository.update({ ...at(id, 0), title: "second" }),
		]);

		expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
		expect((await repository.findById({ id, workspaceId: WORKSPACE_A }))?.version).toBe(1);
	});

	it("raises the version only when completing changes something", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const { id } = await repository.create(params("Write plan"));

		expect(await repository.complete({ id, workspaceId: WORKSPACE_A })).toMatchObject({ done: true, version: 1 });
		expect(await repository.complete({ id, workspaceId: WORKSPACE_A })).toMatchObject({ done: true, version: 1 });
	});

	it("keeps the field an update does not send", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const { id } = await repository.create(params("Write plan"));
		await repository.complete({ id, workspaceId: WORKSPACE_A });

		expect(await repository.update({ ...at(id, 1), title: "Renamed" })).toMatchObject({ done: true, title: "Renamed" });
		expect(await repository.update({ ...at(id, 2), done: false })).toMatchObject({ done: false, title: "Renamed" });
	});

	it("sees its own transaction's todo when it explains a refusal", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const session = await connection.startSession();
		await expect(
			session.withTransaction(async () => {
				const { id } = await repository.create({ ...params("Uncommitted"), session });
				await repository.update({ ...at(id, 5), session, title: "Changed" });
			})
		).rejects.toSatisfy(refused("RESOURCE_CONFLICT", "version_outdated"));
		await session.endSession();
	});

	it("creates and updates inside the caller's transaction", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const session = await connection.startSession();
		await expect(
			session.withTransaction(async () => {
				const { id } = await repository.create({ ...params("Rolled back"), session });
				await repository.update({ ...at(id, 0), session, title: "Changed" });
				throw new Error("abort");
			})
		).rejects.toThrow("abort");
		await session.endSession();

		expect(await listOf(WORKSPACE_A)).toEqual([]);
	});

	it("counts each workspace's todos and deletes one workspace's only", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		await repository.create(params("One"));
		await repository.create(params("Two"));
		const kept = await repository.create(params("In B", WORKSPACE_B));

		expect(await repository.countByWorkspace()).toEqual(
			[
				{ count: 2, workspaceId: WORKSPACE_A },
				{ count: 1, workspaceId: WORKSPACE_B },
			].sort((a, b) => a.workspaceId.localeCompare(b.workspaceId))
		);
		expect(await repository.deleteForWorkspace(WORKSPACE_A)).toBe(2);
		expect(await repository.deleteForWorkspace(WORKSPACE_A)).toBe(0);
		expect(await listOf(WORKSPACE_B)).toEqual([kept]);
	});
});

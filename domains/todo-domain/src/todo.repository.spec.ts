import { isAppError } from "@gentlemans-stack/app-errors";
import { todoSchema } from "@gentlemans-stack/todo-model";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection, Types } from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createTodoDomainRepository } from "./todo.repository";
import { getTodoModel } from "./todo.schema";

const objectIdPattern = /^[0-9a-f]{24}$/u;

describe("createTodoDomainRepository", () => {
	let connection: Connection;
	let mongoServer: MongoMemoryServer;

	const initializationLogger = { info: vi.fn() } as unknown as Parameters<typeof createTodoDomainRepository>[1];

	beforeAll(async () => {
		mongoServer = await MongoMemoryServer.create();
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

	it("creates and lists todos ordered by creation time", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);

		const first = await repository.create(params("Write plan"));
		const second = await repository.create(params("Ship it"));

		expect(first).toMatchObject({ done: false, ownerId: "user-1", title: "Write plan", workspaceId: WORKSPACE_A });
		expect(first.id).toMatch(objectIdPattern);
		expect(first.createdAt).toBe(new Date(first.createdAt).toISOString());
		expect(todoSchema.safeParse(first).success).toBe(true);
		expect(await repository.list(WORKSPACE_A)).toEqual([first, second]);
	});

	it("lists only the todos of the requested workspace", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const inA = await repository.create(params("In A"));
		const inB = await repository.create(params("In B", WORKSPACE_B));

		expect(await repository.list(WORKSPACE_A)).toEqual([inA]);
		expect(await repository.list(WORKSPACE_B)).toEqual([inB]);
		expect(await repository.list(new Types.ObjectId().toHexString())).toEqual([]);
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

		const complete = repository.complete({ id: created.id, workspaceId: WORKSPACE_B });
		const remove = repository.delete({ id: created.id, workspaceId: WORKSPACE_B });

		await expect(complete).rejects.toSatisfy((error: unknown) => isAppError(error) && error.code === "RESOURCE_NOT_FOUND");
		await expect(remove).rejects.toSatisfy((error: unknown) => isAppError(error) && error.code === "RESOURCE_NOT_FOUND");
		expect(await repository.list(WORKSPACE_A)).toEqual([created]);
	});

	it("deletes a todo by id", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const created = await repository.create(params("Write plan"));

		const deleted = await repository.delete({ id: created.id, workspaceId: WORKSPACE_A });

		expect(deleted).toMatchObject({ id: created.id });
		expect(await repository.list(WORKSPACE_A)).toEqual([]);
	});

	it("throws RESOURCE_NOT_FOUND when deleting a missing todo", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);

		const attempt = repository.delete({ id: new Types.ObjectId().toString(), workspaceId: WORKSPACE_A });

		await expect(attempt).rejects.toSatisfy((error: unknown) => isAppError(error) && error.code === "RESOURCE_NOT_FOUND");
	});
});

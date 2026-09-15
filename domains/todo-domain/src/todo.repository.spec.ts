import { isAppError } from "@gentlemans-stack/app-errors";
import { todoSchema } from "@gentlemans-stack/todo-model";
import { MongoMemoryServer } from "mongodb-memory-server";
import { type Connection, createConnection, Types } from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createTodoDomainRepository } from "./todo.repository";
import { getTodoModel } from "./todo.schema";

const objectIdPattern = /^[0-9a-f]{24}$/;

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

	it("creates and lists todos ordered by creation time", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);

		const first = await repository.create("Write plan");
		const second = await repository.create("Ship it");

		expect(first).toMatchObject({ done: false, title: "Write plan" });
		expect(first.id).toMatch(objectIdPattern);
		expect(first.createdAt).toBe(new Date(first.createdAt).toISOString());
		expect(todoSchema.safeParse(first).success).toBe(true);
		expect(await repository.list()).toEqual([first, second]);
	});

	it("completes a todo by id", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const created = await repository.create("Write plan");

		const completed = await repository.complete(created.id);

		expect(completed).toMatchObject({ done: true, id: created.id, title: "Write plan" });
	});

	it("throws RESOURCE_NOT_FOUND when completing a missing todo", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);

		const attempt = repository.complete(new Types.ObjectId().toString());

		await expect(attempt).rejects.toSatisfy((error: unknown) => isAppError(error) && error.code === "RESOURCE_NOT_FOUND");
	});

	it("deletes a todo by id", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);
		const created = await repository.create("Write plan");

		const deleted = await repository.delete(created.id);

		expect(deleted).toMatchObject({ id: created.id });
		expect(await repository.list()).toEqual([]);
	});

	it("throws RESOURCE_NOT_FOUND when deleting a missing todo", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);

		const attempt = repository.delete(new Types.ObjectId().toString());

		await expect(attempt).rejects.toSatisfy((error: unknown) => isAppError(error) && error.code === "RESOURCE_NOT_FOUND");
	});
});

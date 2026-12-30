import { runMigrations } from "@gentlemans-stack/mongodb-connector/migrations";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection } from "mongoose";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { todoMigrations } from "./todo.migrations";
import { getTodoModel } from "./todo.schema";

describe("todoMigrations", () => {
	let connection: Connection;
	let mongoServer: MongoMemoryServer;

	beforeAll(async () => {
		mongoServer = await MongoMemoryServer.create();
		connection = await createConnection(mongoServer.getUri(), { dbName: `todo-migrations-${process.pid}` }).asPromise();
	}, 60_000);

	afterAll(async () => {
		await connection?.close();
		await mongoServer?.stop();
	});

	it("gives a todo without a version the version 0 and leaves the others alone", async () => {
		// The model's own collection, so a renamed one fails here. The driver writes it, because Mongoose would add the default.
		const { collection } = getTodoModel(connection);
		await collection.insertMany([{ name: "old" }, { name: "null", version: null }, { name: "edited", version: 3 }]);
		const logger = { info: vi.fn() } as unknown as Parameters<typeof runMigrations>[0]["logger"];

		await runMigrations({ connection, logger, migrations: todoMigrations, scope: "spec" });

		const stored = await collection.find().sort({ _id: 1 }).toArray();
		expect(stored.map(({ name, version }) => ({ name, version }))).toEqual([
			{ name: "old", version: 0 },
			{ name: "null", version: 0 },
			{ name: "edited", version: 3 },
		]);
	});
});

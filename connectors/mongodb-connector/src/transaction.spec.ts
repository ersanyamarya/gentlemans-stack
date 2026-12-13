import { MongoMemoryReplSet, MongoMemoryServer } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection } from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRunInTransaction } from "./transaction.js";

const REPLICA_SET_MESSAGE = /replica set/u;

describe("createRunInTransaction on a replica set", () => {
	let connection: Connection;
	let replSet: MongoMemoryReplSet;

	beforeAll(async () => {
		replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
		connection = await createConnection(replSet.getUri(), { dbName: `transaction-${process.pid}` }).asPromise();
		// Transactions cannot create a collection on the fly in every server version, so create it first.
		await connection.createCollection("things");
	}, 60_000);

	afterAll(async () => {
		await connection?.close();
		await replSet?.stop();
	});

	it("commits every write together and returns the work's result", async () => {
		const run = createRunInTransaction(connection);
		const things = connection.collection("things");

		const result = await run(async (session) => {
			await things.insertOne({ name: "a" }, { session });
			await things.insertOne({ name: "b" }, { session });
			return "done";
		});

		expect(result).toBe("done");
		expect(await things.countDocuments({ name: { $in: ["a", "b"] } })).toBe(2);
	});

	it("rolls every write back when the work throws", async () => {
		const run = createRunInTransaction(connection);
		const things = connection.collection("things");

		await expect(
			run(async (session) => {
				await things.insertOne({ name: "rolled-back" }, { session });
				throw new Error("boom");
			})
		).rejects.toThrow("boom");

		expect(await things.countDocuments({ name: "rolled-back" })).toBe(0);
	});
});

describe("createRunInTransaction on a standalone database", () => {
	let connection: Connection;
	let server: MongoMemoryServer;

	beforeAll(async () => {
		server = await MongoMemoryServer.create();
		connection = await createConnection(server.getUri(), { dbName: `transaction-standalone-${process.pid}` }).asPromise();
		await connection.createCollection("things");
	}, 60_000);

	afterAll(async () => {
		await connection?.close();
		await server?.stop();
	});

	it("fails loudly and writes nothing", async () => {
		const run = createRunInTransaction(connection);
		const things = connection.collection("things");

		await expect(
			run(async (session) => {
				await things.insertOne({ name: "partial" }, { session });
			})
		).rejects.toThrow(REPLICA_SET_MESSAGE);

		expect(await things.countDocuments({})).toBe(0);
	});
});

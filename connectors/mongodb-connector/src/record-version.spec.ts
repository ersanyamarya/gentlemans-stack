import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { matchVersion } from "./record-version.js";
import { createRunInTransaction } from "./transaction.js";

type Thing = { _id: string; title: string; version?: number };

describe("matchVersion", () => {
	let connection: Connection;
	let replSet: MongoMemoryReplSet;

	const things = () => connection.collection<Thing>("things");
	const update = (
		version: number,
		title: string,
		session?: Parameters<Parameters<ReturnType<typeof createRunInTransaction>>[0]>[0]
	) =>
		things().findOneAndUpdate(
			{ _id: "a", ...matchVersion(version) },
			{ $inc: { version: 1 }, $set: { title } },
			{ returnDocument: "after", session }
		);

	beforeAll(async () => {
		replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
		connection = await createConnection(replSet.getUri(), { dbName: `record-version-${process.pid}` }).asPromise();
		await connection.createCollection("things");
	}, 60_000);

	beforeEach(async () => {
		await things().deleteMany({});
	});

	afterAll(async () => {
		await connection?.close();
		await replSet?.stop();
	});

	it("matches any version when the caller sends none", () => {
		expect(matchVersion(undefined)).toStrictEqual({});
	});

	it("matches the sent version exactly", () => {
		expect(matchVersion(3)).toEqual({ version: 3 });
	});

	it.each([
		["with version 0", { version: 0 }],
		["without a version", {}],
	])("lets exactly one of two parallel updates through on a record %s", async (_name, stored) => {
		await things().insertOne({ _id: "a", title: "start", ...stored });

		const results = await Promise.all([update(0, "first"), update(0, "second")]);

		expect(results.filter(Boolean)).toHaveLength(1);
		expect(await things().findOne({ _id: "a" })).toMatchObject({ version: 1 });
	});

	it("lets exactly one of two parallel transactions through", async () => {
		await things().insertOne({ _id: "a", title: "start" });
		const run = createRunInTransaction(connection);

		const results = await Promise.all([
			run((session) => update(0, "first", session)),
			run((session) => update(0, "second", session)),
		]);

		expect(results.filter(Boolean)).toHaveLength(1);
		expect(await things().findOne({ _id: "a" })).toMatchObject({ version: 1 });
	});

	it("does not take a missing version for 1", async () => {
		await things().insertOne({ _id: "a", title: "start" });

		await expect(update(1, "stale")).resolves.toBeNull();
	});
});

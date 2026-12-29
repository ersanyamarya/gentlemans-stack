import { call, os } from "@orpc/server";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { ClientSession, Connection } from "mongoose";
import { createConnection } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { IdempotencyContext, IdempotencyMeta } from "./idempotency.middleware.js";
import { createIdempotencyMiddleware } from "./idempotency.middleware.js";
import { createMemoryIdempotencyStore } from "./memory-idempotency-store.js";
import { createMongoIdempotencyStore } from "./mongo-idempotency-store.js";

let replSet: MongoMemoryReplSet;
let connection: Connection;

beforeAll(async () => {
	replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
	connection = await createConnection(replSet.getUri(), { dbName: `idempotency-${process.pid}` }).asPromise();
	await connection.createCollection("things");
}, 60_000);

beforeEach(async () => {
	await connection.collection("things").deleteMany({});
	await connection.collection("idempotency_keys").deleteMany({});
});

afterAll(async () => {
	await connection?.close();
	await replSet?.stop();
});

const pending = { done: false, fingerprint: "f", subject: "u1" };

describe("createMongoIdempotencyStore", () => {
	it("gives one of two simultaneous claims the key", async () => {
		const store = createMongoIdempotencyStore(connection);

		const claims = await Promise.all([store.claim("k", pending, 1000), store.claim("k", pending, 1000)]);

		expect(claims.filter((claim) => claim === undefined)).toHaveLength(1);
	});

	it("returns a saved response as JSON would, until it expires", async () => {
		let time = 1_000_000;
		const store = createMongoIdempotencyStore(connection, { now: () => time });
		await store.claim("k", pending, 1000);
		await store.save("k", { ...pending, done: true, output: { "a.b": 1, at: new Date(0), gone: undefined } }, 5000);

		await expect(store.claim("k", pending, 1000)).resolves.toStrictEqual({
			done: true,
			fingerprint: "f",
			output: { "a.b": 1, at: "1970-01-01T00:00:00.000Z" },
			subject: "u1",
		});
		time += 5000;
		await expect(store.claim("k", pending, 1000)).resolves.toBeUndefined();
	});

	it("saves in a transaction only over a pending claim", async () => {
		const store = createMongoIdempotencyStore(connection);
		const save = (key: string, output: string) =>
			runInTransaction((session) => store.save(key, { ...pending, done: true, output }, 1000, { session }));

		await expect(save("never-claimed", "lost")).rejects.toThrow("no longer claimed");
		await store.claim("k", pending, 1000);
		await save("k", "first");
		await expect(save("k", "second")).rejects.toThrow("no longer claimed");

		await expect(store.claim("k", pending, 1000)).resolves.toMatchObject({ output: "first" });
		await expect(connection.collection("idempotency_keys").countDocuments()).resolves.toBe(1);
	});

	it("keeps the claim pending when the transaction that saved over it aborts", async () => {
		const store = createMongoIdempotencyStore(connection);
		await store.claim("k", pending, 1000);

		await expect(
			runInTransaction(async (session) => {
				await store.save("k", { ...pending, done: true }, 1000, { session });
				throw new Error("abort");
			})
		).rejects.toThrow("abort");

		await expect(store.claim("k", pending, 1000)).resolves.toMatchObject({ done: false });
	});

	it("applies one write when two transactions hold the same key", async () => {
		const store = createMongoIdempotencyStore(connection);
		await store.claim("k", pending, 1000);
		const write = (name: string) =>
			runInTransaction(async (session) => {
				await connection.collection("things").insertOne({ name }, { session });
				await store.save("k", { ...pending, done: true, output: name }, 1000, { session });
			});

		const results = await Promise.allSettled([write("first"), write("second")]);

		expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
		await expect(connection.collection("things").countDocuments()).resolves.toBe(1);
	});

	it("releases a pending claim but never a finished record", async () => {
		const store = createMongoIdempotencyStore(connection);
		await store.claim("open", pending, 1000);
		await store.save("finished", { ...pending, done: true }, 1000);

		await store.release("open");
		await store.release("finished");

		await expect(store.claim("open", pending, 1000)).resolves.toBeUndefined();
		await expect(store.claim("finished", pending, 1000)).resolves.toMatchObject({ done: true });
	});

	it("deletes one subject's records only", async () => {
		const store = createMongoIdempotencyStore(connection);
		await store.claim("a", pending, 1000);
		await store.claim("b", { ...pending, subject: "u2" }, 1000);

		await store.deleteSubject("u1");

		await expect(store.claim("a", pending, 1000)).resolves.toBeUndefined();
		await expect(store.claim("b", pending, 1000)).resolves.toMatchObject({ subject: "u2" });
	});
});

/** A connection whose collection answers with `overrides`, for the failures a real server will not produce on demand. */
const failing = (overrides: Record<string, unknown>) => {
	const records = {
		createIndex: vi.fn(async () => "index"),
		findOne: vi.fn(async () => null),
		replaceOne: vi.fn(async () => ({})),
		...overrides,
	};
	return { connection: { collection: () => records } as unknown as Connection, records };
};

const duplicate = () => Promise.reject(Object.assign(new Error("duplicate"), { code: 11_000 }));

describe("createMongoIdempotencyStore indexes and failures", () => {
	it("creates its indexes once, so old records expire", async () => {
		const store = createMongoIdempotencyStore(connection, { collection: "indexed" });
		await store.claim("a", pending, 1000);
		await store.claim("b", pending, 1000);

		const indexes = await connection.collection("indexed").indexes();

		expect(indexes).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ expireAfterSeconds: 0, key: { expiresAt: 1 } }),
				expect.objectContaining({ key: { subject: 1 } }),
			])
		);
		const fake = failing({});
		const counted = createMongoIdempotencyStore(fake.connection);
		await counted.claim("a", pending, 1000);
		await counted.claim("b", pending, 1000);
		expect(fake.records.createIndex).toHaveBeenCalledTimes(2);
	});

	it("tries the indexes again after they failed", async () => {
		const createIndex = vi.fn(async () => "index").mockRejectedValueOnce(new Error("down"));
		const store = createMongoIdempotencyStore(failing({ createIndex }).connection);

		await expect(store.claim("a", pending, 1000)).rejects.toThrow("down");
		await expect(store.claim("a", pending, 1000)).resolves.toBeUndefined();
	});

	it("passes on an error that is not a duplicate key", async () => {
		const fake = failing({ replaceOne: () => Promise.reject(new Error("not primary")) });

		await expect(createMongoIdempotencyStore(fake.connection).claim("a", pending, 1000)).rejects.toThrow("not primary");
		expect(fake.records.findOne).not.toHaveBeenCalled();
	});

	it("gives up after three claims that lose to a record it then cannot find", async () => {
		const replaceOne = vi.fn(duplicate);

		await expect(createMongoIdempotencyStore(failing({ replaceOne }).connection).claim("a", pending, 1000)).rejects.toThrow(
			"Could not claim"
		);
		expect(replaceOne).toHaveBeenCalledTimes(3);
	});

	it("stores no empty output or subject", async () => {
		const store = createMongoIdempotencyStore(connection);
		await store.claim("k", { done: false, fingerprint: "f" }, 1000);

		const saved = await connection.collection("idempotency_keys").findOne({});

		expect(Object.keys(saved ?? {}).sort()).toEqual(["_id", "done", "expiresAt", "fingerprint"]);
	});

	it("deletes a subject's records as part of the caller's transaction", async () => {
		const store = createMongoIdempotencyStore(connection);
		await store.claim("a", pending, 1000);

		await expect(
			runInTransaction(async (session) => {
				await store.deleteSubject("u1", { session });
				throw new Error("abort");
			})
		).rejects.toThrow("abort");

		await expect(store.claim("a", pending, 1000)).resolves.toMatchObject({ subject: "u1" });
	});
});

type TestContext = IdempotencyContext & { dbSession?: ClientSession; userId: string };

const runInTransaction = async <T>(work: (dbSession: ClientSession) => Promise<T>): Promise<T> => {
	const session = await connection.startSession();
	try {
		let result: T | undefined;
		await session.withTransaction(async () => {
			result = await work(session);
		});
		return result as T;
	} finally {
		await session.endSession();
	}
};

const setup = ({ failSave = false } = {}) => {
	const mongo = createMongoIdempotencyStore(connection);
	const save = vi.fn(failSave ? () => Promise.reject(new Error("save failed")) : mongo.save);
	const store = { ...mongo, save };
	const handler = vi.fn(async (dbSession: ClientSession | undefined) => {
		await connection.collection("things").insertOne({ name: "thing" }, { session: dbSession });
		return { ok: true };
	});
	const procedure = os
		.$context<TestContext>()
		.$meta<IdempotencyMeta>({})
		.use(
			createIdempotencyMiddleware<TestContext, ClientSession>({
				createError: (refusal) => new Error(refusal),
				resolveSubject: (context) => context.userId,
				runInTransaction,
				store,
			})
		)
		.meta({ idempotent: true })
		.handler(({ context }) => handler(context.dbSession));
	const requestContext = { headers: { "idempotency-key": "k1" }, logger: { warn: vi.fn() }, userId: "u1" };
	const run = () => call(procedure, {}, { context: requestContext });
	const things = () => connection.collection("things").countDocuments();
	return { handler, run, save, things };
};

describe("createIdempotencyMiddleware with a transaction", () => {
	it("writes once and replays the response", async () => {
		const { handler, run, save, things } = setup();

		await run();
		await expect(run()).resolves.toEqual({ ok: true });

		await expect(things()).resolves.toBe(1);
		// The handler and the save share one session, and the response is saved only there.
		expect(handler).toHaveBeenCalledWith(expect.anything());
		expect(save).toHaveBeenCalledTimes(1);
		expect(save.mock.calls[0]?.[3]?.session).toBe(handler.mock.calls[0]?.[0]);
	});

	it("rolls the write back when the response cannot be saved", async () => {
		const { run, things } = setup({ failSave: true });

		await expect(run()).rejects.toThrow("save failed");

		await expect(things()).resolves.toBe(0);
	});

	it("runs the handler again when MongoDB retries the transaction", async () => {
		const { handler, run, things } = setup();
		const { MongoServerError } = (await import("mongoose")).default.mongo;
		handler.mockImplementationOnce(async (dbSession) => {
			await connection.collection("things").insertOne({ name: "lost" }, { session: dbSession });
			const error = new MongoServerError({ message: "write conflict" });
			error.addErrorLabel("TransientTransactionError");
			throw error;
		});

		await expect(run()).resolves.toEqual({ ok: true });

		expect(handler).toHaveBeenCalledTimes(2);
		await expect(things()).resolves.toBe(1);
	});

	it("refuses a store that cannot join a transaction", () => {
		expect(() =>
			createIdempotencyMiddleware<TestContext, ClientSession>({
				createError: (refusal) => new Error(refusal),
				resolveSubject: (context) => context.userId,
				runInTransaction,
				store: createMemoryIdempotencyStore(),
			})
		).toThrow("join a transaction");
	});
});

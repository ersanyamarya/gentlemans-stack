import { setTimeout as delay } from "node:timers/promises";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection } from "mongoose";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Migration, RunMigrationsParams } from "./migrations.js";
import { migrateDatabase, runMigrations } from "./migrations.js";

type StoredLock = { _id: string; expiresAt: Date; owner: string };

describe("runMigrations", () => {
	let connection: Connection;
	let server: MongoMemoryServer;
	const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
	const typedLogger = logger as unknown as RunMigrationsParams["logger"];

	const locks = () => connection.getClient().db(connection.name).collection<StoredLock>("migration_locks");
	const recordedIds = async () => (await connection.collection("migrations").find().toArray()).map(({ _id }) => String(_id));
	const run = (migrations: Migration[], options: Partial<RunMigrationsParams> = {}) =>
		runMigrations({ connection, logger: typedLogger, migrations, scope: "shop", ...options });

	beforeAll(async () => {
		server = await MongoMemoryServer.create();
	}, 60_000);

	beforeEach(async () => {
		connection = await createConnection(server.getUri(), { dbName: "migrations-spec" }).asPromise();
	});

	afterEach(async () => {
		vi.restoreAllMocks();
		vi.clearAllMocks();
		await connection.dropDatabase();
		await connection.close();
	});

	afterAll(async () => {
		await server?.stop();
	});

	it("runs the steps in the order of the list, records each, and has nothing to do the next time", async () => {
		const order: string[] = [];
		const first = {
			id: "b-first",
			up: vi.fn(async ({ db }) => {
				order.push("b-first");
				await db.collection("things").insertOne({ name: "made" });
			}),
		};
		const second = {
			id: "a-second",
			up: vi.fn(async () => {
				order.push("a-second");
				// The step before is on record already, so a crash here does not repeat it.
				expect(await recordedIds()).toEqual(["shop/b-first"]);
			}),
		};

		expect(await run([first, second])).toEqual({ applied: ["b-first", "a-second"], pending: [] });
		expect(order).toEqual(["b-first", "a-second"]);
		expect(await connection.collection("things").countDocuments({ name: "made" })).toBe(1);
		expect(await connection.collection("migrations").findOne({ id: "b-first" })).toEqual({
			_id: "shop/b-first",
			finishedAt: expect.any(Date),
			id: "b-first",
			scope: "shop",
		});

		expect(await run([first, second])).toEqual({ applied: [], pending: [] });
		expect(first.up).toHaveBeenCalledTimes(1);
		expect(second.up).toHaveBeenCalledTimes(1);
		expect(await locks().countDocuments()).toBe(0);
	});

	it("runs a step once when two runs start together, also when it outlasts the lock's time", async () => {
		const up = vi.fn(async () => {
			await delay(900);
		});
		const steps = [{ id: "slow", up }];

		const results = await Promise.all([run(steps, { lockTtlMs: 300 }), run(steps, { lockTtlMs: 300 })]);

		expect(up).toHaveBeenCalledTimes(1);
		expect(results.map(({ applied }) => applied).sort((a, b) => a.length - b.length)).toEqual([[], ["slow"]]);
		// Told once, however often it looked.
		expect(logger.info.mock.calls.filter(([entry]) => entry.message.startsWith("Waiting"))).toHaveLength(1);
	});

	it("continues with the step that failed, frees the lock and names the step", async () => {
		const done = { id: "done", up: vi.fn(async () => undefined) };
		const breaks = { id: "breaks", up: vi.fn().mockRejectedValueOnce(new Error("disk full")).mockResolvedValue(undefined) };
		const later = { id: "later", up: vi.fn(async () => undefined) };

		expect(await run([done, breaks, later]).catch((error: unknown) => error)).toMatchObject({
			cause: { message: "disk full" },
			message: 'Migration "breaks" of "shop" failed: disk full',
		});
		expect(later.up).not.toHaveBeenCalled();
		expect(await locks().countDocuments()).toBe(0);

		expect(await run([done, breaks, later])).toEqual({ applied: ["breaks", "later"], pending: [] });
		expect(done.up).toHaveBeenCalledTimes(1);
	});

	it("waits for the lock of a crashed run to expire, then takes it", async () => {
		const expiresAt = new Date(Date.now() + 600);
		await locks().insertOne({ _id: "shop", expiresAt, owner: "crashed" });
		let startedAt = 0;

		const result = await run(
			[
				{
					id: "one",
					up: async () => {
						startedAt = Date.now();
						const lock = await locks().findOne({ _id: "shop" });
						expect(lock?.owner).not.toBe("crashed");
						expect(lock?.expiresAt.getTime()).toBeGreaterThan(startedAt);
					},
				},
			],
			{ lockTtlMs: 400 }
		);

		expect(result.applied).toEqual(["one"]);
		expect(startedAt).toBeGreaterThanOrEqual(expiresAt.getTime());
	});

	it("gives up on a lock that stays held, and leaves it alone", async () => {
		await locks().insertOne({ _id: "shop", expiresAt: new Date(Date.now() + 60_000), owner: "other" });
		const up = vi.fn();

		await expect(run([{ id: "one", up }], { lockTtlMs: 40, waitMs: 100 })).rejects.toThrow("still holds the lock after 100 ms");
		expect(up).not.toHaveBeenCalled();
		expect((await locks().findOne({ _id: "shop" }))?.owner).toBe("other");
	});

	it("stops and records nothing when another run took the lock", async () => {
		const next = vi.fn();
		let reason: unknown;
		const stolen = run(
			[
				{
					id: "stolen",
					up: async ({ signal }) => {
						await locks().updateOne({ _id: "shop" }, { $set: { owner: "other" } });
						await new Promise((resolve) => signal.addEventListener("abort", resolve));
						({ reason } = signal);
						signal.throwIfAborted();
					},
				},
				{ id: "next", up: next },
			],
			{ lockTtlMs: 200 }
		);

		// The lost lock itself, not a failed step.
		expect(await stolen.catch((error: Error) => error.message)).toBe('The migration lock of "shop" was lost to another run.');
		expect(reason).toBeInstanceOf(Error);
		expect(next).not.toHaveBeenCalled();
		expect(await recordedIds()).toEqual([]);
		expect((await locks().findOne({ _id: "shop" }))?.owner).toBe("other");
	});

	it("does not record a step that ignored the lost lock", async () => {
		const ignored = run([
			{
				id: "ignored",
				up: async () => {
					await locks().updateOne({ _id: "shop" }, { $set: { owner: "other" } });
				},
			},
		]);

		await expect(ignored).rejects.toThrow("was lost to another run");
		expect(await recordedIds()).toEqual([]);
	});

	it("counts the lock as lost once it could not be renewed for as long as it lasts", async () => {
		const failing = run(
			[
				{
					id: "cut-off",
					up: async ({ signal }) => {
						vi.spyOn(Object.getPrototypeOf(locks()), "updateOne").mockRejectedValue(new Error("no connection"));
						await new Promise((resolve) => signal.addEventListener("abort", resolve));
					},
				},
			],
			{ lockTtlMs: 200 }
		);

		const error = await failing.catch((caught: Error) => caught);
		expect(error).toMatchObject({
			cause: { message: "no connection" },
			message: 'The migration lock of "shop" could not be renewed.',
		});
		expect(await recordedIds()).toEqual([]);
	});

	it("reports the run's own error when the lock cannot be released", async () => {
		const failing = run([
			{
				id: "breaks",
				up: () => {
					vi.spyOn(Object.getPrototypeOf(locks()), "deleteOne").mockRejectedValue(new Error("no connection"));
					return Promise.reject(new Error("disk full"));
				},
			},
		]);

		await expect(failing).rejects.toThrow("disk full");
		expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ error: "Error: no connection" }));
	});

	it("only lists the open steps in a dry run, and writes nothing", async () => {
		const done = { id: "done", up: vi.fn(async () => undefined) };
		const open = { id: "open", up: vi.fn() };

		expect(await run([done, open], { dryRun: true })).toEqual({ applied: [], pending: ["done", "open"] });
		expect(await connection.listCollections()).toEqual([]);
		expect(logger.info).toHaveBeenLastCalledWith({
			dryRun: true,
			message: "Migrations that would run",
			pending: ["done", "open"],
			scope: "shop",
		});

		await run([done]);
		// A held lock does not stop it either.
		await locks().insertOne({ _id: "shop", expiresAt: new Date(Date.now() + 60_000), owner: "other" });
		expect(await run([done, open], { dryRun: true })).toEqual({ applied: [], pending: ["open"] });
		expect(open.up).not.toHaveBeenCalled();
	});

	it("does not wait for the lock when every step is on record", async () => {
		const steps = [{ id: "done", up: vi.fn(async () => undefined) }];
		await run(steps);
		await locks().insertOne({ _id: "shop", expiresAt: new Date(Date.now() + 60_000), owner: "other" });

		expect(await run(steps, { waitMs: 0 })).toEqual({ applied: [], pending: [] });
		expect(logger.info).toHaveBeenLastCalledWith(expect.objectContaining({ message: "No migrations to run" }));
	});

	it("tries again when two first runs insert the lock at the same moment", async () => {
		const clash = Object.assign(new Error("duplicate key"), { code: 11_000 });
		const claim = vi.spyOn(Object.getPrototypeOf(locks()), "findOneAndUpdate").mockRejectedValueOnce(clash);

		expect((await run([{ id: "one", up: async () => undefined }], { lockTtlMs: 100 })).applied).toEqual(["one"]);
		expect(claim).toHaveBeenCalledTimes(2);
	});

	it("fails at once when the database refuses the lock for another reason", async () => {
		const up = vi.fn();
		vi.spyOn(Object.getPrototypeOf(locks()), "findOneAndUpdate").mockRejectedValue(new Error("not authorized"));

		await expect(run([{ id: "one", up }])).rejects.toThrow("not authorized");
		expect(up).not.toHaveBeenCalled();
	});

	it("stops renewing the lock when it is done, so the process can end", async () => {
		await run([{ id: "one", up: async () => undefined }], { lockTtlMs: 80 });
		const renew = vi.spyOn(Object.getPrototypeOf(locks()), "updateOne");

		await delay(100);
		expect(renew).not.toHaveBeenCalled();
	});

	it("keeps the lists of two scopes apart", async () => {
		const up = vi.fn(async () => undefined);
		await locks().insertOne({ _id: "shop", expiresAt: new Date(Date.now() + 60_000), owner: "other" });

		expect((await run([{ id: "same", up }], { scope: "billing" })).applied).toEqual(["same"]);
		expect(await run([{ id: "same", up }], { dryRun: true })).toEqual({ applied: [], pending: ["same"] });
	});

	it("refuses two steps with one id before running any", async () => {
		const up = vi.fn();

		await expect(
			run([
				{ id: "same", up },
				{ id: "same", up },
			])
		).rejects.toThrow('Two migrations have the id "same".');
		expect(up).not.toHaveBeenCalled();
	});

	it("migrates the named database on a connection of its own, and closes it", async () => {
		let used: Parameters<Migration["up"]>[0]["db"] | undefined;
		const result = await migrateDatabase({
			databaseName: "migrations-spec",
			logger: typedLogger,
			migrations: [
				{
					id: "one",
					up: ({ db }) => {
						used = db;
						return Promise.resolve();
					},
				},
			],
			scope: "shop",
			uri: server.getUri(),
		});

		expect(result.applied).toEqual(["one"]);
		expect(await recordedIds()).toEqual(["shop/one"]);
		expect(logger.info).toHaveBeenLastCalledWith(expect.objectContaining({ status: "Disconnected" }));
		await expect(used?.command({ ping: 1 })).rejects.toThrow();
	});
});

import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import type { Connection } from "mongoose";
import { createMongoDBConnector } from "./mongodb-connector.js";

const LOCKS = "migration_locks";
const RECORDS = "migrations";
const DUPLICATE_KEY = 11_000;

type Logger = Parameters<typeof createMongoDBConnector>[0];

export type MigrationDb = ReturnType<ReturnType<Connection["getClient"]>["db"]>;

export type MigrationContext = {
	db: MigrationDb;
	/** Aborted when the lock is lost. A step that works in batches checks it between them. */
	signal: AbortSignal;
};

export type Migration = {
	/** Recorded in the database: never change it, and never reuse it. */
	id: string;
	/**
	 * Must be safe to run again: a crash before the step is recorded repeats it from the start. Service versions from before and
	 * after the step both run while it does.
	 */
	up: (context: MigrationContext) => Promise<void>;
};

export type RunMigrationsParams = {
	connection: Connection;
	/** Only reports what would run. Writes nothing and takes no lock. */
	dryRun?: boolean;
	/** How long the lock outlives a crashed run. A live run renews it. */
	lockTtlMs?: number;
	logger: Logger;
	/** Run in this order. Add new ones at the end. */
	migrations: readonly Migration[];
	/** Whose list this is, for example the service. Each scope has its own lock and records in the shared database. */
	scope: string;
	/** How long to wait for another run of the same scope before failing. */
	waitMs?: number;
};

export type MigrationResult = {
	/** The steps this run finished. */
	applied: string[];
	/** The steps a dry run would run; empty after a real run. */
	pending: string[];
};

type LockDocument = { _id: string; expiresAt: Date; owner: string };
type RecordDocument = { _id: string; finishedAt: Date; id: string; scope: string };

const isDuplicateKey = (error: unknown): boolean => (error as { code?: unknown } | undefined)?.code === DUPLICATE_KEY;

const assertUniqueIds = (migrations: readonly Migration[]): void => {
	const ids = migrations.map(({ id }) => id);
	const repeated = ids.find((id, index) => ids.indexOf(id) !== index);
	if (repeated !== undefined) {
		throw new Error(`Two migrations have the id "${repeated}".`);
	}
};

/** A lock that ends by itself. Times come from the database's clock, so the clocks of two machines need not agree. */
const createLock = ({ db, scope, ttlMs }: { db: MigrationDb; scope: string; ttlMs: number }) => {
	const locks = db.collection<LockDocument>(LOCKS, { writeConcern: { w: "majority" } });
	const owner = randomUUID();

	return {
		/** Takes a free or expired lock, or extends our own. One atomic update, so only one run can get it. */
		claim: async (): Promise<boolean> => {
			// A missing `expiresAt` sorts before every date, so a new lock counts as expired.
			const free = { $or: [{ $eq: ["$owner", owner] }, { $lte: ["$expiresAt", "$$NOW"] }] };
			try {
				const lock = await locks.findOneAndUpdate(
					{ _id: scope },
					[
						{
							$set: {
								expiresAt: { $cond: [free, { $add: ["$$NOW", ttlMs] }, "$expiresAt"] },
								owner: { $cond: [free, owner, "$owner"] },
							},
						},
					],
					{ returnDocument: "after", upsert: true }
				);
				return lock?.owner === owner;
			} catch (error) {
				// Two first runs inserted the lock at the same moment, and the other one won.
				if (isDuplicateKey(error)) {
					return false;
				}
				throw error;
			}
		},
		/** Extends our lock. False when it expired and was taken or released since: a renewal never takes a lock back. */
		renew: async (): Promise<boolean> => {
			const result = await locks.updateOne({ _id: scope, owner }, [{ $set: { expiresAt: { $add: ["$$NOW", ttlMs] } } }]);
			return result.matchedCount === 1;
		},
		release: async (): Promise<void> => {
			await locks.deleteOne({ _id: scope, owner });
		},
	};
};

type Lock = ReturnType<typeof createLock>;

const waitForLock = async ({
	lock,
	logger,
	scope,
	ttlMs,
	waitMs,
}: {
	lock: Lock;
	logger: Logger;
	scope: string;
	ttlMs: number;
	waitMs: number;
}): Promise<void> => {
	const giveUpAt = performance.now() + waitMs;
	const pauseMs = Math.min(1000, ttlMs / 4);
	let waiting = false;
	// biome-ignore lint/performance/noAwaitInLoops: asks again only after the last answer and a pause
	while (!(await lock.claim())) {
		if (performance.now() >= giveUpAt) {
			throw new Error(`Another migration run of "${scope}" still holds the lock after ${waitMs} ms.`);
		}
		if (!waiting) {
			waiting = true;
			logger.info({ message: "Waiting for another migration run to finish", scope });
		}
		await delay(pauseMs);
	}
};

/** Renews the lock until `stop`. `signal` aborts once it is lost, or could not be renewed for as long as it lasts. */
const keepLock = ({ lock, scope, ttlMs }: { lock: Lock; scope: string; ttlMs: number }) => {
	const lost = new AbortController();
	let renewedAt = performance.now();
	let failure: unknown;
	const renew = async (): Promise<void> => {
		// From before the call: the lock lasts at least this long, however slow the answer is.
		const asked = performance.now();
		if (!(await lock.renew())) {
			lost.abort(new Error(`The migration lock of "${scope}" was lost to another run.`));
		}
		renewedAt = asked;
	};
	// A timer and not a loop, so a renewal that never answers cannot hide that the lock ran out.
	const timer = setInterval(() => {
		if (performance.now() - renewedAt >= ttlMs) {
			lost.abort(new Error(`The migration lock of "${scope}" could not be renewed.`, { cause: failure }));
			return;
		}
		renew().catch((error: unknown) => {
			failure = error;
		});
	}, ttlMs / 4);

	return {
		/** Throws unless the lock is still ours, and gives it its full time again. */
		confirm: async (): Promise<void> => {
			lost.signal.throwIfAborted();
			await renew();
			lost.signal.throwIfAborted();
		},
		signal: lost.signal,
		stop: () => clearInterval(timer),
	};
};

/**
 * Runs the steps of `migrations` that the database has no record of, one after the other, and records each when it is done. One
 * run at a time per `scope`: a second one waits, then finds the work done. After a crash, the next run waits for the lock to
 * expire and continues with the step that was not recorded.
 */
export const runMigrations = async ({
	connection,
	dryRun = false,
	lockTtlMs = 60_000,
	logger,
	migrations,
	scope,
	waitMs = 600_000,
}: RunMigrationsParams): Promise<MigrationResult> => {
	assertUniqueIds(migrations);
	const db = connection.getClient().db(connection.name);
	// Read from the primary, also when the URI prefers secondaries: a stale list would repeat a step.
	const records = db.collection<RecordDocument>(RECORDS, { readPreference: "primary", writeConcern: { w: "majority" } });
	const findPending = async (): Promise<Migration[]> => {
		const finished = new Set((await records.find({ scope }).toArray()).map(({ id }) => id));
		return migrations.filter(({ id }) => !finished.has(id));
	};

	const pending = (await findPending()).map(({ id }) => id);
	if (dryRun || pending.length === 0) {
		logger.info({ dryRun, message: pending.length === 0 ? "No migrations to run" : "Migrations that would run", pending, scope });
		return { applied: [], pending };
	}

	const lock = createLock({ db, scope, ttlMs: lockTtlMs });
	await waitForLock({ lock, logger, scope, ttlMs: lockTtlMs, waitMs });
	const held = keepLock({ lock, scope, ttlMs: lockTtlMs });
	const applied: string[] = [];
	try {
		// Read again: the run we waited for may have done them.
		for (const { id, up } of await findPending()) {
			// biome-ignore lint/performance/noAwaitInLoops: the steps run in order
			await held.confirm();
			logger.info({ id, message: "Running migration", scope });
			try {
				await up({ db, signal: held.signal });
			} catch (error) {
				held.signal.throwIfAborted();
				throw new Error(`Migration "${id}" of "${scope}" failed: ${error instanceof Error ? error.message : String(error)}`, {
					cause: error,
				});
			}
			await held.confirm();
			await records.insertOne({ _id: `${scope}/${id}`, finishedAt: new Date(), id, scope });
			applied.push(id);
			logger.info({ id, message: "Migration finished", scope });
		}
	} finally {
		held.stop();
		// The lock expires by itself, so a failed release must not hide why the run failed.
		await lock.release().catch((error: unknown) => {
			logger.warn({ error: String(error), message: "Could not release the migration lock; it expires by itself", scope });
		});
	}
	return { applied, pending: [] };
};

/** `runMigrations` on a connection of its own, which it closes: what a service's `migrate.ts` calls. */
export const migrateDatabase = async ({
	databaseName,
	uri,
	...params
}: Omit<RunMigrationsParams, "connection"> & { databaseName: string; uri: string }): Promise<MigrationResult> => {
	const connector = createMongoDBConnector(params.logger, {
		name: `${params.scope}-migrations`,
		// No socket limit: a migration may rewrite a large collection or build an index in one long command.
		options: { dbName: databaseName, socketTimeoutMS: 0 },
		uri,
	});
	try {
		await connector.connect();
		return await runMigrations({ ...params, connection: connector.getConnection() });
	} finally {
		await connector.disconnect();
	}
};

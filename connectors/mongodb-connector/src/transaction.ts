import type { ClientSession, Connection } from "mongoose";

// What a standalone mongod answers when a transaction starts; a replica set or mongos never does.
const NO_TRANSACTION_SUPPORT =
	/Transaction numbers are only allowed on a replica set member or mongos|deployment does not support/iu;

/**
 * Runs `work` inside one MongoDB transaction (`session.withTransaction`): every write that passes `dbSession` commits together
 * or not at all. `work` may run again when MongoDB reports a transient error, so it must only write through `dbSession`.
 * Transactions need a replica set (or mongos); on a standalone database this throws, and nothing is written, rather than
 * running the writes one by one.
 */
export type RunInTransaction = <T>(work: (dbSession: ClientSession) => Promise<T>) => Promise<T>;

export const createRunInTransaction =
	(connection: Connection): RunInTransaction =>
	async (work) => {
		const dbSession = await connection.startSession();
		try {
			let result: Awaited<ReturnType<typeof work>>;
			await dbSession.withTransaction(async () => {
				result = await work(dbSession);
			});
			// biome-ignore lint/style/noNonNullAssertion: withTransaction resolves only after the callback has assigned the result.
			return result!;
		} catch (error) {
			if (error instanceof Error && NO_TRANSACTION_SUPPORT.test(error.message)) {
				throw new Error("MongoDB transactions need a replica set: start mongod with --replSet or use a replica-set URI.", {
					cause: error,
				});
			}
			throw error;
		} finally {
			await dbSession.endSession();
		}
	};

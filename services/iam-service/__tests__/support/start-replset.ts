import { MongoMemoryReplSet } from "mongodb-memory-server";

/**
 * An in-memory replica set. Test files start theirs at the same time, and two can pick the same free port before either
 * listens on it, so a start that fails is tried again.
 */
export const startReplSet = async (attempts = 3): Promise<MongoMemoryReplSet> => {
	try {
		return await MongoMemoryReplSet.create({ replSet: { count: 1 } });
	} catch (error) {
		if (attempts <= 1) {
			throw error;
		}
		return startReplSet(attempts - 1);
	}
};

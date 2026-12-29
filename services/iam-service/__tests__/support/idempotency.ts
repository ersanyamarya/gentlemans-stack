import { createMongoIdempotencyStore } from "@gentlemans-stack/idempotency/mongo-idempotency-store";
import { createRunInTransaction } from "@gentlemans-stack/mongodb-connector/transaction";
import type { Connection } from "mongoose";

/** What `main.ts` passes: keys in MongoDB, saved in the same transaction as the write. */
export const testIdempotency = (connection: Connection) => ({
	runInTransaction: createRunInTransaction(connection),
	store: createMongoIdempotencyStore(connection),
	ttlMs: 30 * 86_400_000,
});

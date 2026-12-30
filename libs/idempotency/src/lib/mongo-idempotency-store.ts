import type { ClientSession, Connection } from "mongoose";
import type { IdempotencyRecord, IdempotencyStore } from "./idempotency-store.js";

const DEFAULT_COLLECTION = "idempotency_keys";
const DUPLICATE_KEY = 11_000;
/** A key released between a failed insert and the read of the winner is tried again. */
const CLAIM_ATTEMPTS = 3;

type StoredRecord = {
	_id: string;
	done: boolean;
	expiresAt: Date;
	fingerprint: string;
	/** The response as JSON, so it comes back as the client first saw it whatever its keys are. */
	output?: string;
	subject?: string;
};

export type MongoIdempotencyStore = IdempotencyStore &
	Readonly<{
		/** Deletes every record of one subject, such as a deleted account. Saved responses hold their data. */
		deleteSubject: (subject: string, options?: { session?: ClientSession }) => Promise<void>;
	}>;

/** It never owns the connection. A TTL index on `expiresAt` removes old records. */
export const createMongoIdempotencyStore = (
	connection: Connection,
	{ collection = DEFAULT_COLLECTION, now = Date.now }: { collection?: string; now?: () => number } = {}
): MongoIdempotencyStore => {
	const records = () => connection.collection<StoredRecord>(collection);
	let indexed: Promise<unknown> | undefined;
	const ready = () => {
		indexed ??= Promise.all([
			records().createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
			records().createIndex({ subject: 1 }),
		]).catch((error: unknown) => {
			indexed = undefined;
			throw error;
		});
		return indexed;
	};
	const stored = ({ done, fingerprint, output, subject }: IdempotencyRecord, ttlMs: number) => ({
		done,
		expiresAt: new Date(now() + ttlMs),
		fingerprint,
		...(output === undefined ? {} : { output: JSON.stringify(output) }),
		...(subject === undefined ? {} : { subject }),
	});

	return {
		claim: async (key, record, ttlMs) => {
			await ready();
			for (let attempt = 0; attempt < CLAIM_ATTEMPTS; attempt += 1) {
				try {
					// Matches only an expired record the TTL monitor has not removed yet; a live one makes the insert a duplicate.
					// biome-ignore lint/performance/noAwaitInLoops: each attempt depends on the one before
					await records().replaceOne({ _id: key, expiresAt: { $lte: new Date(now()) } }, stored(record, ttlMs), { upsert: true });
					return;
				} catch (error) {
					if ((error as { code?: number }).code !== DUPLICATE_KEY) {
						throw error;
					}
				}
				const existing = await records().findOne({ _id: key });
				if (existing) {
					const { done, fingerprint, output, subject } = existing;
					return { done, fingerprint, output: output === undefined ? undefined : JSON.parse(output), subject };
				}
			}
			throw new Error("Could not claim an idempotency key");
		},
		deleteSubject: async (subject, { session } = {}) => {
			await records().deleteMany({ subject }, { session });
		},
		// Only a pending claim: after an unclear commit, the finished record must survive.
		release: async (key) => {
			await records().deleteOne({ _id: key, done: false });
		},
		save: async (key, record, ttlMs, options) => {
			const session = options?.session as ClientSession | undefined;
			if (!session) {
				await records().replaceOne({ _id: key }, stored(record, ttlMs), { upsert: true });
				return;
			}
			// A call that outlives its claim can run beside its own retry. Only one of them may find the claim still pending; the
			// other throws here, so its transaction rolls its writes back.
			const { matchedCount } = await records().replaceOne({ _id: key, done: false }, stored(record, ttlMs), { session });
			if (matchedCount === 0) {
				throw new Error("The idempotency key is no longer claimed by a pending call");
			}
		},
		transactional: true,
	};
};

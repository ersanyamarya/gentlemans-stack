export type IdempotencyRecord = Readonly<{
	/** True once the handler succeeded and `output` holds its response. */
	done: boolean;
	/** Hash of the input the key was first used with. */
	fingerprint: string;
	/** JSON-serializable handler output. */
	output?: unknown;
	/** Who owns the key, so a store can delete one user's records. */
	subject?: string;
}>;

export type IdempotencyStore = Readonly<{
	/** Atomically writes `record` if `key` is free. Returns the record already there, or undefined when the claim won. */
	claim: (key: string, record: IdempotencyRecord, ttlMs: number) => Promise<IdempotencyRecord | undefined>;
	release: (key: string) => Promise<void>;
	save: (key: string, record: IdempotencyRecord, ttlMs: number, options?: { session?: unknown }) => Promise<void>;
	/** True when `save` can join a database transaction through `options.session`. */
	transactional?: boolean;
}>;

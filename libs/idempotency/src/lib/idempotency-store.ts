export type IdempotencyRecord = Readonly<{
	/** True once the handler succeeded and `output` holds its response. */
	done: boolean;
	/** Hash of the input the key was first used with. */
	fingerprint: string;
	/** JSON-serializable handler output. */
	output?: unknown;
}>;

export type IdempotencyStore = Readonly<{
	/** Atomically writes `record` if `key` is free. Returns the record already there, or undefined when the claim won. */
	claim: (key: string, record: IdempotencyRecord, ttlMs: number) => Promise<IdempotencyRecord | undefined>;
	release: (key: string) => Promise<void>;
	save: (key: string, record: IdempotencyRecord, ttlMs: number) => Promise<void>;
}>;

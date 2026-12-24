import { describe, expect, it } from "vitest";
import { createMemoryIdempotencyStore } from "./memory-idempotency-store.js";

const RECORD = { done: false, fingerprint: "f" };

describe("createMemoryIdempotencyStore", () => {
	it("holds a claim until its TTL ends", async () => {
		let time = 0;
		const store = createMemoryIdempotencyStore({ now: () => time });

		await expect(store.claim("k", RECORD, 100)).resolves.toBeUndefined();
		time = 99;
		await expect(store.claim("k", RECORD, 100)).resolves.toEqual(RECORD);
		time = 100;
		await expect(store.claim("k", RECORD, 100)).resolves.toBeUndefined();
	});

	it("frees a released key and keeps a saved record for its new TTL", async () => {
		let time = 0;
		const store = createMemoryIdempotencyStore({ now: () => time });
		await store.claim("k", RECORD, 100);
		await store.release("k");
		await expect(store.claim("k", RECORD, 100)).resolves.toBeUndefined();

		await store.save("k", { ...RECORD, done: true }, 1000);
		time = 500;
		await expect(store.claim("k", RECORD, 100)).resolves.toEqual({ ...RECORD, done: true });
	});
});

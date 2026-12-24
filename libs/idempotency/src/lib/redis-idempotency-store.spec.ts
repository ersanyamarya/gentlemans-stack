import { describe, expect, it, vi } from "vitest";
import { createRedisIdempotencyStore } from "./redis-idempotency-store.js";

const RECORD = { done: false, fingerprint: "f" };

const createRedisDouble = () => {
	const double = { del: vi.fn(), eval: vi.fn(), set: vi.fn() };
	return { ...double, client: double as unknown as Parameters<typeof createRedisIdempotencyStore>[0] };
};

describe("createRedisIdempotencyStore", () => {
	it("claims a namespaced key in one script", async () => {
		const redis = createRedisDouble();
		redis.eval.mockResolvedValueOnce(null).mockResolvedValueOnce(JSON.stringify(RECORD));
		const store = createRedisIdempotencyStore(redis.client, { namespace: "svc" });

		await expect(store.claim("k", RECORD, 500)).resolves.toBeUndefined();
		await expect(store.claim("k", RECORD, 500)).resolves.toEqual(RECORD);
		expect(redis.eval).toHaveBeenCalledWith(expect.stringContaining("'PX'"), 1, "svc:k", JSON.stringify(RECORD), "500");
	});

	it("saves with a TTL and releases, under the default namespace", async () => {
		const redis = createRedisDouble();
		const store = createRedisIdempotencyStore(redis.client);

		await store.save("k", RECORD, 500);
		await store.release("k");

		expect(redis.set).toHaveBeenCalledWith("idempotency:k", JSON.stringify(RECORD), "PX", 500);
		expect(redis.del).toHaveBeenCalledWith("idempotency:k");
	});

	it("rejects an empty namespace", () => {
		expect(() => createRedisIdempotencyStore(createRedisDouble().client, { namespace: "" })).toThrow("cannot be empty");
	});
});

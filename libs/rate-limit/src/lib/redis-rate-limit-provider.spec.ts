import { describe, expect, it, vi } from "vitest";
import { createRedisRateLimitProvider } from "./redis-rate-limit-provider.js";

const createRedisDouble = () => {
	const eval_ = vi.fn();
	return {
		client: { eval: eval_ } as unknown as Parameters<typeof createRedisRateLimitProvider>[0],
		eval: eval_,
	};
};

describe("createRedisRateLimitProvider", () => {
	it("runs one atomic script on a namespaced key and reports the window reset", async () => {
		const { client, eval: evalScript } = createRedisDouble();
		evalScript.mockResolvedValueOnce([3, 250]);
		const provider = createRedisRateLimitProvider(client, { namespace: "limits", now: () => 1000 });

		await expect(provider.hit("route:ip:1", 500)).resolves.toEqual({ count: 3, resetAt: 1250 });
		expect(evalScript).toHaveBeenCalledWith(expect.stringContaining("PEXPIRE"), 1, "limits:route:ip:1", "500");
	});

	it("uses the default namespace", async () => {
		const { client, eval: evalScript } = createRedisDouble();
		evalScript.mockResolvedValueOnce([1, 10]);
		const provider = createRedisRateLimitProvider(client);

		await provider.hit("k", 10);
		expect(evalScript).toHaveBeenCalledWith(expect.any(String), 1, "rate-limit:k", "10");
	});

	it("rejects an empty namespace", () => {
		const { client } = createRedisDouble();

		expect(() => createRedisRateLimitProvider(client, { namespace: "", now: undefined })).toThrow(
			"Redis rate limit namespace cannot be empty"
		);
	});
});

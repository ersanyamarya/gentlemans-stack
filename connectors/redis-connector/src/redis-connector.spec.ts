import { Redis } from "ioredis";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RedisConfig } from "./redis-connector.js";
import { createRedisConnector } from "./redis-connector.js";

vi.mock("ioredis", () => ({ Redis: vi.fn() }));

let connectError: Error | undefined;
let quitError: Error | undefined;
let redisClient: RedisClientMock;

// Vitest requires a class-shaped implementation when mocking an SDK constructor.
class RedisClientMock {
	connect = vi.fn(() => {
		if (connectError) {
			return Promise.reject(connectError);
		}
		this.status = "ready";
		return Promise.resolve();
	});
	disconnect = vi.fn();
	on = vi.fn().mockReturnThis();
	quit = vi.fn(() => {
		if (quitError) {
			return Promise.reject(quitError);
		}
		this.status = "end";
		return Promise.resolve("OK");
	});
	status = "wait";

	constructor() {
		redisClient = this;
	}
}

const logger = {
	error: vi.fn(),
	info: vi.fn(),
	warn: vi.fn(),
} as unknown as Parameters<typeof createRedisConnector>[0];

const config: RedisConfig = {
	name: "shared-cache",
	options: { maxRetriesPerRequest: 2 },
	uri: "redis://localhost:6379/1",
};

describe("createRedisConnector", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		connectError = undefined;
		quitError = undefined;
		vi.mocked(Redis).mockImplementation(RedisClientMock as never);
	});

	it("connects explicitly and exposes the Redis client", async () => {
		const connector = createRedisConnector(logger, config);
		const info = await connector.connect();

		expect(Redis).toHaveBeenCalledWith(config.uri, {
			commandTimeout: 1000,
			enableOfflineQueue: false,
			lazyConnect: true,
			maxRetriesPerRequest: 2,
		});
		expect(connector.getConnection()).toBe(redisClient);
		expect(info.name).toBe("shared-cache");
		expect(info.healthCheck()).toEqual({ connected: true, status: "connected" });
	});

	it("lets a caller choose to wait for Redis", async () => {
		await createRedisConnector(logger, { ...config, options: { commandTimeout: 5000, enableOfflineQueue: true } }).connect();

		expect(Redis).toHaveBeenCalledWith(config.uri, { commandTimeout: 5000, enableOfflineQueue: true, lazyConnect: true });
	});

	it.each([
		["close", "disconnected"],
		["connect", "connecting"],
		["connecting", "connecting"],
		["end", "disconnected"],
		["reconnecting", "reconnecting"],
		["wait", "disconnected"],
	] as const)("maps the %s client state to %s health", async (redisStatus, expectedStatus) => {
		const connector = createRedisConnector(logger, config);
		const info = await connector.connect();
		redisClient.status = redisStatus;

		expect(info.healthCheck()).toEqual({ connected: false, status: expectedStatus });
	});

	it("rejects access before connection", () => {
		const connector = createRedisConnector(logger, config);

		expect(() => connector.getConnection()).toThrow("Redis connector is not connected");
	});

	it("cleans up and preserves the connection error", async () => {
		connectError = new Error("connection refused");
		const connector = createRedisConnector(logger, config);

		await expect(connector.connect()).rejects.toThrow("connection refused");
		expect(redisClient.disconnect).toHaveBeenCalledOnce();
		expect(() => connector.getConnection()).toThrow("Redis connector is not connected");
	});

	it("gracefully quits and clears the connection", async () => {
		const connector = createRedisConnector(logger, config);
		await connector.connect();

		await connector.disconnect();

		expect(redisClient.quit).toHaveBeenCalledOnce();
		expect(() => connector.getConnection()).toThrow("Redis connector is not connected");
	});

	it("forces disconnection when graceful shutdown fails", async () => {
		quitError = new Error("socket closed");
		const connector = createRedisConnector(logger, config);
		await connector.connect();

		await expect(connector.disconnect()).rejects.toThrow("socket closed");
		expect(redisClient.disconnect).toHaveBeenCalledOnce();
		expect(() => connector.getConnection()).toThrow("Redis connector is not connected");
	});

	it("logs client lifecycle events", async () => {
		const connector = createRedisConnector(logger, config);
		await connector.connect();
		const handlers = Object.fromEntries(redisClient.on.mock.calls);

		handlers.ready();
		handlers.error(new Error("read failed"));
		handlers.close();
		handlers.reconnecting();

		expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({ status: "✅ Connected" }));
		expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ error: "read failed", status: "Error" }));
		expect(logger.warn).toHaveBeenCalledTimes(2);
	});
});

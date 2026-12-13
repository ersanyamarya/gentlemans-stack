import { MongoMemoryServer } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection } from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createMongoRateLimitProvider, getRateLimitModel } from "./mongo-rate-limit-provider.js";

describe("createMongoRateLimitProvider", () => {
	let connection: Connection;
	let mongoServer: MongoMemoryServer;

	beforeAll(async () => {
		mongoServer = await MongoMemoryServer.create();
		connection = await createConnection(mongoServer.getUri(), {
			dbName: `mongodb-connector-rate-limit-${process.pid}`,
		}).asPromise();
		await getRateLimitModel(connection).init();
	}, 60_000);

	afterEach(async () => {
		await getRateLimitModel(connection).deleteMany({});
	});

	afterAll(async () => {
		await connection?.close();
		await mongoServer?.stop();
	});

	it("counts concurrent hits on one key exactly", async () => {
		const provider = createMongoRateLimitProvider(connection);

		const results = await Promise.all(Array.from({ length: 25 }, () => provider.hit("route:ip:1", 60_000)));

		expect(results.map((result) => result.count).sort((a, b) => a - b)).toEqual(
			Array.from({ length: 25 }, (_, index) => index + 1)
		);
	});

	it("starts a new window once the previous one has expired", async () => {
		let currentTime = 1000;
		const provider = createMongoRateLimitProvider(connection, { now: () => currentTime });
		await provider.hit("route:ip:2", 500);
		await provider.hit("route:ip:2", 500);

		currentTime = 1500;

		await expect(provider.hit("route:ip:2", 500)).resolves.toEqual({ count: 1, resetAt: 2000 });
	});

	it("keeps the window end fixed while hits accumulate", async () => {
		let currentTime = 0;
		const provider = createMongoRateLimitProvider(connection, { now: () => currentTime });
		await provider.hit("route:ip:3", 1000);

		currentTime = 600;

		await expect(provider.hit("route:ip:3", 1000)).resolves.toEqual({ count: 2, resetAt: 1000 });
	});

	it("creates a TTL index on expiresAt", async () => {
		await getRateLimitModel(connection).init();
		const indexes = await getRateLimitModel(connection).collection.indexes();

		expect(indexes).toContainEqual(expect.objectContaining({ expireAfterSeconds: 0, key: { expiresAt: 1 } }));
	});
});

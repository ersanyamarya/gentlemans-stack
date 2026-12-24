import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createMongoDBConnector } from "./mongodb-connector.js";

describe("createMongoDBConnector", () => {
	let mongoServer: MongoMemoryServer;

	beforeAll(async () => {
		mongoServer = await MongoMemoryServer.create();
	}, 60_000);

	afterAll(async () => {
		await mongoServer?.stop();
	});

	it("never writes the connection URI to the logs", async () => {
		// The appName marker stands in for credentials: whatever is in the URI must not reach a log line.
		const secret = "db-secret-marker";
		const uri = `${mongoServer.getUri()}?appName=${secret}`;
		const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
		const connector = createMongoDBConnector(logger as unknown as Parameters<typeof createMongoDBConnector>[0], {
			name: "test-mongodb",
			uri,
		});

		await connector.connect();
		await connector.disconnect();

		const logged = JSON.stringify([logger.error.mock.calls, logger.info.mock.calls, logger.warn.mock.calls]);
		expect(logger.info).toHaveBeenCalledWith({
			message: "Disconnected from MongoDB",
			name: "test-mongodb",
			status: "Disconnected",
		});
		expect(logged).not.toContain(secret);
	});

	it("warns when the connection is lost, but not when it was asked to close", async () => {
		const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
		const connector = createMongoDBConnector(logger as unknown as Parameters<typeof createMongoDBConnector>[0], {
			name: "test-mongodb",
			uri: mongoServer.getUri(),
		});

		await connector.connect();
		connector.getConnection().emit("disconnected");
		expect(logger.warn).toHaveBeenCalledTimes(1);

		await connector.disconnect();
		expect(logger.warn).toHaveBeenCalledTimes(1);
	});
});

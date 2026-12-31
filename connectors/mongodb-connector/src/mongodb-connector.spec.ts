import type { Socket } from "node:net";
import { connect, createServer } from "node:net";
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

	const quiet = { error: vi.fn(), info: vi.fn(), warn: vi.fn() } as unknown as Parameters<typeof createMongoDBConnector>[0];

	it("bounds every wait by default and lets a service change one", async () => {
		const connector = createMongoDBConnector(quiet, { options: { waitQueueTimeoutMS: 7 }, uri: mongoServer.getUri() });
		await connector.connect();

		expect(connector.getConnection().getClient().options).toMatchObject({
			serverSelectionTimeoutMS: 5000,
			socketTimeoutMS: 30_000,
			waitQueueTimeoutMS: 7,
		});
		await connector.disconnect();
	});

	it("fails a call when the database goes silent, and a call that waits for its connection", async () => {
		// A proxy that can stop passing bytes on while it keeps every connection open.
		const link: { silent: boolean } = { silent: false };
		const sockets: Socket[] = [];
		const proxy = createServer((client) => {
			const server = connect(mongoServer.instanceInfo?.port ?? 0, "127.0.0.1");
			sockets.push(client, server);
			client.on("data", (bytes) => link.silent || server.write(bytes));
			server.on("data", (bytes) => link.silent || client.write(bytes));
			client.on("error", () => server.destroy());
			server.on("error", () => client.destroy());
		});
		await new Promise<void>((resolve) => {
			proxy.listen(0, "127.0.0.1", resolve);
		});
		const address = proxy.address();
		const port = typeof address === "object" ? address?.port : undefined;
		const connector = createMongoDBConnector(quiet, {
			options: { directConnection: true, maxPoolSize: 1, retryReads: false, socketTimeoutMS: 400, waitQueueTimeoutMS: 100 },
			uri: `mongodb://127.0.0.1:${port}/test`,
		});
		await connector.connect();
		const collection = connector.getConnection().collection("items");
		await collection.findOne({});

		link.silent = true;
		const [holding, waiting] = await Promise.allSettled([collection.findOne({}), collection.findOne({})]);

		expect(holding).toMatchObject({ reason: { name: "MongoNetworkTimeoutError" }, status: "rejected" });
		expect(waiting).toMatchObject({ reason: { name: "MongoWaitQueueTimeoutError" }, status: "rejected" });
		for (const socket of sockets) {
			socket.destroy();
		}
		await connector.disconnect();
		proxy.close();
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

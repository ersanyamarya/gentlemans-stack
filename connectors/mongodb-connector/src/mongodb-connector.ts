import type { ConnectorFactory, ConnectorInfo, HealthCheck, Status } from "@gentlemans-stack/connector-factory";
import { STATUSES } from "@gentlemans-stack/connector-factory";
import type { Connection, ConnectOptions } from "mongoose";
import { createConnection } from "mongoose";

export type MongoDBConfig = {
	name?: string;
	/** Passed to Mongoose. The timeouts have defaults here: see `DEFAULT_TIMEOUTS`. */
	options?: ConnectOptions;
	uri: string;
};

/**
 * What bounds a call when the database accepts connections and then never answers. The driver's own default for the last two is
 * no limit, so a silent database would hold every pooled connection and every request behind it.
 */
const DEFAULT_TIMEOUTS = {
	serverSelectionTimeoutMS: 5000,
	socketTimeoutMS: 30_000,
	waitQueueTimeoutMS: 5000,
} as const satisfies ConnectOptions;

const getMongoHealth = (connection: Connection): HealthCheck => {
	const connected = connection.readyState === 1;
	const statusIndex: number = connection.readyState <= 3 ? connection.readyState : 4;
	const status: Status = STATUSES[statusIndex];
	return { connected, status };
};

export const createMongoDBConnector: ConnectorFactory<MongoDBConfig, Connection> = (logger, { name, options, uri }) => {
	let connection: Connection;
	let closing = false;

	return {
		connect: async (): Promise<ConnectorInfo> => {
			closing = false;
			logger.info({ message: "Connecting to MongoDB", name, status: "Connecting" });
			connection = createConnection(uri, { ...DEFAULT_TIMEOUTS, ...options });

			connection.on("connected", () => {
				logger.info({ message: "Connected to MongoDB", name, status: "✅ Connected" });
			});
			connection.on("error", (error) => {
				logger.error({ error: error.message, message: "🚨 MongoDB connection error", name, status: "Error" });
			});
			connection.on("disconnected", () => {
				// A disconnect we asked for is not a warning; `disconnect` logs it.
				if (closing) {
					return;
				}
				logger.warn({ message: "⚠️ MongoDB connection disconnected", name, status: "Disconnected" });
			});

			try {
				await connection.asPromise();
			} catch (error: unknown) {
				logger.error({
					error: error instanceof Error ? error.message : String(error),
					message: "🚨 MongoDB connection error",
					name,
					status: "Error",
				});
				throw error;
			}

			return { healthCheck: () => getMongoHealth(connection), name: name ?? "mongodb" };
		},
		disconnect: async () => {
			if (!connection) {
				return;
			}

			closing = true;
			await connection.close(true);
			logger.info({ message: "Disconnected from MongoDB", name, status: "Disconnected" });
		},
		getConnection: () => connection,
	};
};

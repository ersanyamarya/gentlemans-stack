import type { ConnectorFactory, ConnectorInfo, HealthCheck, Status } from "@gentlemans-stack/connector-factory";
import type { RedisOptions, RedisStatus } from "ioredis";
import { Redis } from "ioredis";

export type RedisConfig = {
	name?: string;
	options?: Omit<RedisOptions, "lazyConnect">;
	uri: string;
};

/**
 * ioredis holds a command back while Redis is away and retries it 20 times, so a request that needs several would hang for most
 * of a minute. Failing fast lets the caller answer or carry on without Redis; the connection still comes back by itself.
 */
const FAIL_FAST_OPTIONS = {
	/** For a Redis that accepts the connection and never answers. */
	commandTimeout: 1000,
	enableOfflineQueue: false,
} satisfies RedisOptions;

const REDIS_STATUS_MAP: Readonly<Record<RedisStatus, Status>> = {
	close: "disconnected",
	connect: "connecting",
	connecting: "connecting",
	end: "disconnected",
	ready: "connected",
	reconnecting: "reconnecting",
	wait: "disconnected",
};

const getRedisHealth = (connection: Redis): HealthCheck => ({
	connected: connection.status === "ready",
	status: REDIS_STATUS_MAP[connection.status],
});

export const createRedisConnector: ConnectorFactory<RedisConfig, Redis> = (logger, { name, options, uri }) => {
	let connection: Redis | undefined;

	return {
		connect: async (): Promise<ConnectorInfo> => {
			logger.info({ message: "Connecting to Redis", name, status: "Connecting" });
			const redis = new Redis(uri, { ...FAIL_FAST_OPTIONS, ...options, lazyConnect: true });
			connection = redis;

			redis.on("ready", () => {
				logger.info({ message: "Connected to Redis", name, status: "✅ Connected" });
			});
			redis.on("error", (error) => {
				logger.error({ error: error.message, message: "🚨 Redis connection error", name, status: "Error" });
			});
			redis.on("close", () => {
				logger.warn({ message: "⚠️ Redis connection disconnected", name, status: "Disconnected" });
			});
			redis.on("reconnecting", () => {
				logger.warn({ message: "Redis connection reconnecting", name, status: "Reconnecting" });
			});

			try {
				await redis.connect();
			} catch (error: unknown) {
				redis.disconnect();
				connection = undefined;
				logger.error({
					error: error instanceof Error ? error.message : String(error),
					message: "🚨 Redis connection error",
					name,
					status: "Error",
				});
				throw error;
			}

			return { healthCheck: () => getRedisHealth(redis), name: name ?? "redis" };
		},
		disconnect: async () => {
			if (!connection) {
				return;
			}

			const redis = connection;
			connection = undefined;
			try {
				await redis.quit();
			} catch (error: unknown) {
				redis.disconnect();
				logger.error({
					error: error instanceof Error ? error.message : String(error),
					message: "🚨 Redis disconnect error",
					name,
					status: "Error",
				});
				throw error;
			}

			logger.info({ message: "Disconnected from Redis", name, status: "Disconnected" });
		},
		getConnection: () => {
			if (!connection) {
				throw new Error("Redis connector is not connected");
			}
			return connection;
		},
	};
};

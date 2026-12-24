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
	commandTimeout: 500,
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

/** A refused connection to a name with two addresses is an AggregateError with an empty message, but it has a code. */
const describeError = (error: Error & { code?: string }): string => error.message || error.code || error.name;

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

			// ioredis raises the same events on every reconnect, so an outage is logged once, plus once for each new cause.
			let isLost = false;
			let lastError: string | undefined;
			redis.on("ready", () => {
				isLost = false;
				lastError = undefined;
				logger.info({ message: "Connected to Redis", name, status: "✅ Connected" });
			});
			redis.on("error", (error) => {
				const cause = describeError(error);
				if (cause === lastError) {
					return;
				}
				lastError = cause;
				logger.error({ error: cause, message: "🚨 Redis connection error", name, status: "Error" });
			});
			redis.on("close", () => {
				if (!isLost) {
					isLost = true;
					logger.warn({ message: "⚠️ Redis connection lost, reconnecting", name, status: "Reconnecting" });
				}
			});

			try {
				await redis.connect();
			} catch (error: unknown) {
				// A Redis outage must not stop the service from starting: ioredis keeps reconnecting, and the health check reports it.
				logger.error({
					error: error instanceof Error ? error.message : String(error),
					message: "Redis is not reachable, starting without it",
					name,
					status: "Error",
				});
			}

			return { healthCheck: () => getRedisHealth(redis), name: name ?? "redis" };
		},
		disconnect: async () => {
			if (!connection) {
				return;
			}

			const redis = connection;
			connection = undefined;
			if (redis.status !== "ready") {
				// There is no server to say goodbye to; this only stops the reconnecting.
				redis.disconnect();
				return;
			}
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

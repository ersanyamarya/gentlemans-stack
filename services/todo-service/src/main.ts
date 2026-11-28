import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createRedisCacheProvider } from "@gentlemans-stack/cache/redis-cache-provider";
import { createMongoDBConnector } from "@gentlemans-stack/mongodb-connector";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { createRedisRateLimitProvider } from "@gentlemans-stack/rate-limit/redis-rate-limit-provider";
import { createRedisConnector } from "@gentlemans-stack/redis-connector";
import { exceptions } from "@gentlemans-stack/server-setup/exceptions";
import { gracefulShutdown } from "@gentlemans-stack/server-setup/graceful-shutdown";
import { createTodoDomainRepository } from "@gentlemans-stack/todo-domain";
import { serve } from "@hono/node-server";
import { initLogger, log as topLogger } from "evlog";
import { loadTodoServiceConfig } from "./lib/config";
import { createTodoServiceApp } from "./lib/create-app";

const startTodoService = async () => {
	const config = loadTodoServiceConfig();
	exceptions(topLogger, process);
	initLogger({
		env: { service: config.service.name, version: config.service.version },
		minLevel: config.logLevel,
		pretty: config.isDevelopment,
	});
	const mongodbConnector = createMongoDBConnector(topLogger, {
		name: "todo-service-mongodb",
		options: {
			autoIndex: true,
			dbName: "gentlemans-stack",
			maxPoolSize: 10,
			minPoolSize: 1,
			serverSelectionTimeoutMS: 5000,
		},
		uri: config.mongoUri,
	});
	const { healthCheck, name: mongoDbName } = await mongodbConnector.connect();
	const domains = {
		todo: createTodoDomainRepository(mongodbConnector.getConnection(), topLogger),
	};

	const redisConnector = createRedisConnector(topLogger, {
		name: "todo-service-redis",
		uri: config.redisUri,
	});
	const { healthCheck: redisHealthCheck, name: redisName } = await redisConnector.connect();
	const cacheProvider = createRedisCacheProvider(redisConnector.getConnection(), {
		namespace: "todo-service",
		scanCount: 100,
	});
	const cache = createCacheStore(cacheProvider, { defaultTtlMs: config.cacheTtlMs });
	// Separate namespace from the cache so cache invalidation (SCAN + UNLINK on its own prefix) never touches rate-limit windows.
	const rateLimiter = createRateLimiter(
		createRedisRateLimitProvider(redisConnector.getConnection(), { namespace: "todo-service-rate-limit", now: undefined })
	);

	const { fetch: appFetch, mainRoutes } = createTodoServiceApp({
		cache,
		domains,
		getHealthData: () => ({ [mongoDbName]: healthCheck(), [redisName]: redisHealthCheck() }),
		rateLimiter,
		serviceName: config.service.name,
		serviceVersion: config.service.version,
	});
	const httpServer = serve({ fetch: appFetch, hostname: config.server.host, port: config.server.port }, (info) => {
		const { address, port } = info;
		topLogger.info({
			address,
			localHostRoutes: mainRoutes.map((route) => `http://localhost:${port}${route}`),
			port,
			routes: mainRoutes.map((route) => `${config.server.address}${route}`),
		});
	});

	gracefulShutdown(httpServer, topLogger, async () => {
		await Promise.all([mongodbConnector.disconnect(), redisConnector.disconnect()]);
		topLogger.info({ message: "Disconnecting from todo-service and shutting down gracefully." });
	});
};

startTodoService().catch((error: unknown) => {
	topLogger.error({
		error: error instanceof Error ? error.message : String(error),
		message: "todo-service startup failed.",
	});
	process.exit(1);
});

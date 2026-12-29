import { createAuditDomainRepository } from "@gentlemans-stack/audit-domain";
import { createIamSessionAuthProvider } from "@gentlemans-stack/auth-iam";
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createRedisCacheProvider } from "@gentlemans-stack/cache/redis-cache-provider";
import { createMongoIdempotencyStore } from "@gentlemans-stack/idempotency/mongo-idempotency-store";
import { createMongoDBConnector } from "@gentlemans-stack/mongodb-connector";
import { createRunInTransaction } from "@gentlemans-stack/mongodb-connector/transaction";
import { createObservabilityLogPlugin } from "@gentlemans-stack/observability/log-drain";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { createRedisRateLimitProvider } from "@gentlemans-stack/rate-limit/redis-rate-limit-provider";
import { createRedisConnector } from "@gentlemans-stack/redis-connector";
import { exceptions } from "@gentlemans-stack/server-setup/exceptions";
import { gracefulShutdown } from "@gentlemans-stack/server-setup/graceful-shutdown";
import { createTodoDomainRepository } from "@gentlemans-stack/todo-domain";
import { createWorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import { serve } from "@hono/node-server";
import { initLogger, log as topLogger } from "evlog";
import { loadTodoServiceConfig } from "./lib/config";
import { createTodoServiceApp } from "./lib/create-app";

const startTodoService = async () => {
	let config: ReturnType<typeof loadTodoServiceConfig>;
	try {
		config = loadTodoServiceConfig();
	} catch (error) {
		// The logger is set up from the config, so a bad config needs its own minimal one to be reported under this service.
		initLogger({ env: { service: "@gentlemans-stack/todo-service" } });
		throw error;
	}
	exceptions(topLogger, process);
	initLogger({
		env: { service: config.service.name, version: config.service.version },
		minLevel: config.logLevel,
		// Ships logs to the Collector with the active trace id; evlog also applies it to the request logger's wide events.
		plugins: [createObservabilityLogPlugin()].filter((plugin) => plugin !== undefined),
		pretty: config.isDevelopment,
	});
	const mongodbConnector = createMongoDBConnector(topLogger, {
		name: "todo-service-mongodb",
		options: {
			autoIndex: true,
			dbName: config.mongoDbName,
			maxPoolSize: 10,
			minPoolSize: 1,
			serverSelectionTimeoutMS: 5000,
		},
		uri: config.mongoUri,
	});
	const { healthCheck, name: mongoDbName } = await mongodbConnector.connect();
	const domains = {
		audit: createAuditDomainRepository(mongodbConnector.getConnection(), topLogger),
		todo: createTodoDomainRepository(mongodbConnector.getConnection(), topLogger),
	};
	// Read-only use of IAM's workspace collection on the shared connection: it answers "what is this user's role here".
	const workspaces = createWorkspaceDomainRepository(mongodbConnector.getConnection(), topLogger);

	const redisConnector = createRedisConnector(topLogger, {
		name: "todo-service-redis",
		uri: config.redisUri,
	});
	const { healthCheck: redisHealthCheck, name: redisName } = await redisConnector.connect();
	const cacheProvider = createRedisCacheProvider(redisConnector.getConnection(), {
		namespace: "todo-service:cache",
		scanCount: 100,
	});
	const cache = createCacheStore(cacheProvider, { defaultTtlMs: config.cacheTtlMs });
	// Separate namespace from the cache so cache invalidation (SCAN + UNLINK on its own prefix) never touches rate-limit windows.
	// Both sit under `todo-service:`, the only key prefix the service's Redis user may touch (LOCAL_INFRA/redis/acl.d).
	const rateLimiter = createRateLimiter(
		createRedisRateLimitProvider(redisConnector.getConnection(), { namespace: "todo-service:rate-limit", now: undefined })
	);

	// Caller identity comes from IAM's session endpoint. A slow IAM must not hang a request, so the call is time-limited.
	const authProvider = createIamSessionAuthProvider({
		cacheTtlMs: config.iam.sessionCacheTtlMs,
		fetch: (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(config.iam.timeoutMs) }),
		getSessionUrl: () => `${config.iam.url}/api/auth/get-session`,
	});

	const { fetch: appFetch, mainRoutes } = createTodoServiceApp({
		authProvider,
		cache,
		corsOrigins: config.trustedOrigins,
		domains,
		getHealthData: () => ({ [mongoDbName]: healthCheck(), [redisName]: redisHealthCheck() }),
		// In MongoDB, so a saved answer commits with the write it answers for.
		idempotency: {
			runInTransaction: createRunInTransaction(mongodbConnector.getConnection()),
			store: createMongoIdempotencyStore(mongodbConnector.getConnection()),
			ttlMs: config.idempotencyTtlMs,
		},
		rateLimiter,
		resolveRole: ({ userId, workspaceId }) => workspaces.findMemberRole({ userId, workspaceId }),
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

import { createAuditDomainRepository } from "@gentlemans-stack/audit-domain";
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMongoIdempotencyStore } from "@gentlemans-stack/idempotency/mongo-idempotency-store";
import { createMongoDBConnector } from "@gentlemans-stack/mongodb-connector";
import {
	createMongoRateLimitProvider,
	ensureRateLimitIndexes,
} from "@gentlemans-stack/mongodb-connector/mongo-rate-limit-provider";
import { createRunInTransaction } from "@gentlemans-stack/mongodb-connector/transaction";
import { createObservabilityLogPlugin } from "@gentlemans-stack/observability/log-drain";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { exceptions } from "@gentlemans-stack/server-setup/exceptions";
import { gracefulShutdown } from "@gentlemans-stack/server-setup/graceful-shutdown";
import { createInvitationDomainRepository, createWorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import { serve } from "@hono/node-server";
import { initLogger, log as topLogger } from "evlog";
import { createIamAuth } from "./lib/auth";
import { loadIamServiceConfig } from "./lib/config";
import { createIamServiceApp } from "./lib/create-app";
import { startSignIn } from "./lib/sign-in";

const startIamService = async () => {
	let config: ReturnType<typeof loadIamServiceConfig>;
	try {
		config = loadIamServiceConfig();
	} catch (error) {
		// The logger is set up from the config, so a bad config needs its own minimal one to be reported under this service.
		initLogger({ env: { service: "@gentlemans-stack/iam-service" } });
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
		name: "iam-service-mongodb",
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
	await ensureRateLimitIndexes(mongodbConnector.getConnection());
	const rateLimiter = createRateLimiter(createMongoRateLimitProvider(mongodbConnector.getConnection()));
	const signIn = await startSignIn({
		appName: config.auth.appName,
		baseURL: config.auth.baseUrl,
		config: config.signIn,
		logger: topLogger,
		rateLimiter,
	});
	// Per-instance memory cache; switch to createRedisCacheProvider when instances must share it.
	const cache = createCacheStore(createMemoryCacheProvider());

	const connection = mongodbConnector.getConnection();
	const client = connection.getClient();
	const auditRepository = createAuditDomainRepository(connection, topLogger);
	const auth = createIamAuth({
		appName: config.auth.appName,
		auditRepository,
		baseURL: config.auth.baseUrl,
		client,
		clientIpHeader: config.auth.clientIpHeader,
		cookieCacheSeconds: config.auth.cookieCacheSeconds,
		cookieDomain: config.auth.cookieDomain,
		db: client.db(config.auth.authDatabaseName ?? connection.name),
		logger: topLogger,
		secret: config.auth.secret,
		sessionExpiresDays: config.auth.sessionExpiresDays,
		signIn,
		trustedOrigins: config.auth.trustedOrigins,
		trustedProxies: config.auth.trustedProxies,
	});

	const { fetch: appFetch, mainRoutes } = createIamServiceApp({
		auth,
		cache,
		corsOrigins: config.auth.trustedOrigins,
		domains: {
			audit: auditRepository,
			invitation: createInvitationDomainRepository(connection, topLogger),
			workspace: createWorkspaceDomainRepository(connection, topLogger),
		},
		getHealthData: async () => ({ [mongoDbName]: healthCheck(), ...(await signIn.getHealthData()) }),
		// In MongoDB, so a saved answer commits with the write it answers for.
		idempotency: {
			runInTransaction: createRunInTransaction(connection),
			store: createMongoIdempotencyStore(connection),
			ttlMs: config.idempotencyTtlMs,
		},
		rateLimiter,
		sendInvitation: signIn.sendInvitation,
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
		// Before MongoDB: mails still being queued use it for the rate limit.
		await signIn.stop();
		await mongodbConnector.disconnect();
		topLogger.info({ message: "Disconnecting from iam-service and shutting down gracefully." });
	});
};

startIamService().catch((error: unknown) => {
	topLogger.error({
		error: error instanceof Error ? error.message : String(error),
		message: "iam-service startup failed.",
	});
	process.exit(1);
});

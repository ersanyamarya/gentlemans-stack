import { createAuditDomainRepository } from "@gentlemans-stack/audit-domain";
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMongoDBConnector } from "@gentlemans-stack/mongodb-connector";
import {
	createMongoRateLimitProvider,
	ensureRateLimitIndexes,
} from "@gentlemans-stack/mongodb-connector/mongo-rate-limit-provider";
import { createObservabilityLogPlugin } from "@gentlemans-stack/observability/log-drain";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { exceptions } from "@gentlemans-stack/server-setup/exceptions";
import { gracefulShutdown } from "@gentlemans-stack/server-setup/graceful-shutdown";
import { createSMTPEmailConnector } from "@gentlemans-stack/smtp-email-connector";
import { createInvitationDomainRepository, createWorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import { serve } from "@hono/node-server";
import { initLogger, log as topLogger } from "evlog";
import { createIamAuth } from "./lib/auth";
import { loadIamServiceConfig } from "./lib/config";
import { createIamServiceApp } from "./lib/create-app";
import { createAuthMailer } from "./lib/email/auth-mailer";

/** A mail server that stops answering must not leave sends open for Nodemailer's default of minutes. */
const SMTP_TIMEOUT_MS = 5000;

const startIamService = async () => {
	const config = loadIamServiceConfig();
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
			dbName: "gentlemans-stack",
			maxPoolSize: 10,
			minPoolSize: 1,
			serverSelectionTimeoutMS: 5000,
		},
		uri: config.mongoUri,
	});
	const { healthCheck, name: mongoDbName } = await mongodbConnector.connect();
	await ensureRateLimitIndexes(mongodbConnector.getConnection());
	const rateLimiter = createRateLimiter(createMongoRateLimitProvider(mongodbConnector.getConnection()));
	const { smtpHost, smtpPassword, smtpPort, smtpSecure, smtpUser, from, webAppUrl } = config.email;
	const smtpConnector = createSMTPEmailConnector(topLogger, {
		from,
		name: "iam-service-smtp",
		smtp: {
			auth: smtpUser && smtpPassword ? { pass: smtpPassword, user: smtpUser } : undefined,
			connectionTimeout: SMTP_TIMEOUT_MS,
			greetingTimeout: SMTP_TIMEOUT_MS,
			host: smtpHost,
			port: smtpPort,
			secure: smtpSecure,
			socketTimeout: SMTP_TIMEOUT_MS,
		},
	});
	const { healthCheck: smtpHealthCheck, name: smtpName } = await smtpConnector.connect();
	const mailer = createAuthMailer({ emailSender: smtpConnector.getConnection(), logger: topLogger, rateLimiter, webAppUrl });
	// Per-instance memory cache; switch to createRedisCacheProvider when instances must share it.
	const cache = createCacheStore(createMemoryCacheProvider());

	const connection = mongodbConnector.getConnection();
	const client = connection.getClient();
	const { discordClientId, discordClientSecret, githubClientId, githubClientSecret } = config.auth;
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
		mailer,
		passkeyRpId: config.auth.passkeyRpId,
		secret: config.auth.secret,
		sessionExpiresDays: config.auth.sessionExpiresDays,
		deleteUserRateLimit: config.auth.deleteUserRateLimit,
		signUpRateLimit: config.auth.signUpRateLimit,
		socialProviders: {
			discord:
				discordClientId && discordClientSecret ? { clientId: discordClientId, clientSecret: discordClientSecret } : undefined,
			github: githubClientId && githubClientSecret ? { clientId: githubClientId, clientSecret: githubClientSecret } : undefined,
		},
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
		getHealthData: () => ({ [mongoDbName]: healthCheck(), [smtpName]: smtpHealthCheck() }),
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
		// Running sends use both connections: the mail server, and MongoDB for the rate limit.
		await mailer.drain();
		await smtpConnector.disconnect();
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

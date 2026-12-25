import { createAuditDomainRepository } from "@gentlemans-stack/audit-domain";
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMongoDBConnector } from "@gentlemans-stack/mongodb-connector";
import {
	createMongoRateLimitProvider,
	ensureRateLimitIndexes,
} from "@gentlemans-stack/mongodb-connector/mongo-rate-limit-provider";
import { createObservabilityLogPlugin } from "@gentlemans-stack/observability/log-drain";
import { createQueueConnector } from "@gentlemans-stack/queue-connector";
import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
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
import { authMailQueue, createAuthMailJob } from "./lib/email/auth-mail-job";
import { createAuthMailer, createDisabledAuthMailer } from "./lib/email/auth-mailer";

/** A mail server that stops answering must not leave sends open for Nodemailer's default of minutes. */
const SMTP_TIMEOUT_MS = 5000;

type StartAuthMailParams = {
	email: ReturnType<typeof loadIamServiceConfig>["email"];
	rateLimiter: RateLimiter;
	redisUri: string;
};

/** Connects the mail server and the queue, and starts the worker. */
const startAuthMail = async ({ email, rateLimiter, redisUri }: StartAuthMailParams) => {
	const { smtpHost, smtpPassword, smtpPort, smtpSecure, smtpUser, from, webAppUrl } = email;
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
	// The prefix keeps every key under `iam-service:`, the only one this service's Redis user may touch (LOCAL_INFRA/redis/acl.d).
	const queueConnector = createQueueConnector(topLogger, {
		name: "iam-service-queue",
		prefix: "iam-service:queue",
		uri: redisUri,
	});
	const { healthCheck: queueHealthCheck, name: queueName } = await queueConnector.connect();
	const mailQueue = queueConnector.getConnection().createQueue(authMailQueue);
	const mailJob = createAuthMailJob({ emailSender: smtpConnector.getConnection(), logger: topLogger, webAppUrl });
	// The worker runs in this process. It only needs the queue and the mail server, so it can move to its own later.
	mailQueue.process(mailJob.handle, mailJob.onFailed);
	const mailer = createAuthMailer({
		logger: topLogger,
		queue: mailQueue,
		rateLimiter,
		sendNow: (mail) => mailJob.handle(mail, { attempt: 1, enqueuedAt: Date.now() }),
	});

	return {
		getHealthData: async () => ({ [queueName]: await queueHealthCheck(), [smtpName]: await smtpHealthCheck() }),
		mailer,
		stop: async () => {
			// Mails still being queued use Redis, and MongoDB for the rate limit. Then the worker finishes its running sends.
			await mailer.drain();
			await queueConnector.disconnect();
			await smtpConnector.disconnect();
		},
	};
};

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
	const { redisUri } = config;
	const mail = redisUri
		? await startAuthMail({ email: config.email, rateLimiter, redisUri })
		: { getHealthData: async () => ({}), mailer: createDisabledAuthMailer(topLogger), stop: async () => undefined };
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
		mailer: mail.mailer,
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
		getHealthData: async () => ({ [mongoDbName]: healthCheck(), ...(await mail.getHealthData()) }),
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
		// Before MongoDB: mails still being queued use it for the rate limit.
		await mail.stop();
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

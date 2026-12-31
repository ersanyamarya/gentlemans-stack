import { createAuditDomainRepository } from "@gentlemans-stack/audit-domain";
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { createInvitationDomainRepository, createWorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createConnection } from "mongoose";
import { createIamAuth } from "../../src/lib/auth";
import { createIamServiceApp } from "../../src/lib/create-app";
import type { SignInMethod } from "../../src/lib/sign-in/types";
import { testIdempotency } from "./idempotency";

export const SECRET = "test-secret-test-secret-test-secret-1234";

type StartAppParams = {
	baseURL: string;
	signIn: SignInMethod;
	trustedOrigins: string[];
};

/**
 * iam-service as it runs, on its own database, for the compatibility specs. They use only this and the service's own sign-in entry
 * points, so when the wiring moves, only this file changes and the specs keep their assertions.
 */
export const startApp = async ({ baseURL, signIn, trustedOrigins }: StartAppParams) => {
	const mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
	const client = new MongoClient(mongod.getUri());
	await client.connect();
	const connection = await createConnection(mongod.getUri(), { dbName: "gentlemans-stack-test" }).asPromise();
	const logger = { info: () => undefined } as never;
	const db = client.db("gentlemans-stack-test");
	const audit = createAuditDomainRepository(connection, logger);
	const auth = createIamAuth({
		appName: "test-app",
		auditRepository: audit,
		baseURL,
		client,
		cookieCacheSeconds: 60,
		db,
		logger,
		secret: SECRET,
		sessionExpiresDays: 7,
		signIn,
		trustedOrigins,
	});
	const { fetch, mainRoutes } = createIamServiceApp({
		auth,
		cache: createCacheStore(createMemoryCacheProvider()),
		corsOrigins: trustedOrigins,
		domains: {
			audit,
			invitation: createInvitationDomainRepository(connection, logger),
			workspace: createWorkspaceDomainRepository(connection, logger),
		},
		getHealthData: undefined,
		idempotency: testIdempotency(connection),
		rateLimiter: createRateLimiter(createMemoryRateLimitProvider()),
		serviceName: "iam-service",
		serviceVersion: "0.0.1",
	});

	return {
		auth,
		close: async () => {
			await connection.close();
			await client.close();
			await mongod.stop();
		},
		db,
		fetch,
		mainRoutes,
	};
};

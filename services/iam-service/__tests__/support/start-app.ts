import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createConnection } from "mongoose";
import { createIamServiceApp } from "../../src/lib/create-app";
import { createIam } from "../../src/lib/create-iam";
import type { SignInAccounts, SignInMethod } from "../../src/lib/sign-in/types";
import { createTestAccounts } from "./account-deletion";

export const SECRET = "test-secret-test-secret-test-secret-1234";

type StartAppParams = {
	accounts?: SignInAccounts;
	baseURL: string;
	logger?: Parameters<typeof createIam>[0]["logger"];
	restoreDays?: number;
	signIn: SignInMethod;
	trustedOrigins: string[];
};

/**
 * iam-service as it runs, on its own database, for the compatibility specs. They use only this and the service's own sign-in entry
 * points, so when the wiring moves, only this file changes and the specs keep their assertions.
 */
export const startApp = async ({
	accounts = createTestAccounts(),
	baseURL,
	logger = { error: () => undefined, info: () => undefined, warn: () => undefined } as never,
	restoreDays = 30,
	signIn,
	trustedOrigins,
}: StartAppParams) => {
	const mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
	const connection = await createConnection(mongod.getUri(), { dbName: "gentlemans-stack-test" }).asPromise();
	const { accountDeletion, auth, domains, idempotencyStore, runInTransaction } = createIam({
		config: {
			auth: {
				appName: "test-app",
				baseUrl: baseURL,
				cookieCacheSeconds: 60,
				secret: SECRET,
				sessionExpiresDays: 7,
				trustedOrigins,
			},
			signIn: { accountRestoreDays: restoreDays },
		},
		connection,
		logger,
		signIn: { ...signIn, accounts },
	});
	const { fetch, mainRoutes } = createIamServiceApp({
		accountDeletion,
		auth,
		cache: createCacheStore(createMemoryCacheProvider()),
		corsOrigins: trustedOrigins,
		domains,
		getHealthData: undefined,
		idempotency: { runInTransaction, store: idempotencyStore, ttlMs: 30 * 86_400_000 },
		rateLimiter: createRateLimiter(createMemoryRateLimitProvider()),
		secret: SECRET,
		serviceName: "iam-service",
		serviceVersion: "0.0.1",
	});

	return {
		accountDeletion,
		auth,
		close: async () => {
			await connection.close();
			await mongod.stop();
		},
		connection,
		db: connection.getClient().db("gentlemans-stack-test"),
		domains,
		fetch,
		idempotencyStore,
		mainRoutes,
	};
};

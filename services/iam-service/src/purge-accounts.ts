import { parseArgs } from "node:util";
import { createMongoDBConnector } from "@gentlemans-stack/mongodb-connector";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { initLogger, log as topLogger } from "evlog";
import { startSignIn } from "#sign-in";
import { loadIamServiceConfig } from "./lib/config";
import { createIam } from "./lib/create-iam";

// A job for a scheduler, once a day (`dist/purge-accounts.js`), with the service's own settings. It only counts unless it gets
// `--apply`. A run that stops halfway can be repeated.
const purgeAccounts = async () => {
	// Strict: a mistyped flag fails instead of being ignored.
	const { values } = parseArgs({ options: { apply: { default: false, type: "boolean" } } });
	const config = loadIamServiceConfig();
	initLogger({
		env: { service: config.service.name, version: config.service.version },
		minLevel: config.logLevel,
		pretty: config.isDevelopment,
	});
	const connector = createMongoDBConnector(topLogger, {
		name: "iam-service-purge-mongodb",
		options: { dbName: config.mongoDbName, readPreference: "primary", serverSelectionTimeoutMS: 5000 },
		uri: config.mongoUri,
	});
	await connector.connect();
	try {
		const signIn = await startSignIn({
			appName: config.auth.appName,
			baseURL: config.auth.baseUrl,
			config: config.signIn,
			logger: topLogger,
			rateLimiter: createRateLimiter(createMemoryRateLimitProvider()),
			sendsMail: false,
		});
		try {
			const { accountDeletion } = createIam({ config, connection: connector.getConnection(), logger: topLogger, signIn });
			const result = await accountDeletion.purgeDue({ dryRun: !values.apply });
			topLogger.info({
				...result,
				message: values.apply
					? "Erased the accounts whose restore period is over."
					: "Dry run: nothing was erased. Run again with --apply to erase.",
			});
			if (result.failed > 0) {
				process.exitCode = 1;
			}
		} finally {
			await signIn.stop();
		}
	} finally {
		await connector.disconnect();
	}
};

purgeAccounts().catch((error: unknown) => {
	topLogger.error({ error: error instanceof Error ? error.message : String(error), message: "iam-service account purge failed." });
	process.exitCode = 1;
});

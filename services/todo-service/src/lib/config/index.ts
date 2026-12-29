import { getPackageJsonContent, loadConfigFromEnv, numberTransformSchema } from "@gentlemans-stack/configuration";
import { z } from "zod";

// Exact origins only: a `*` would let any site send credentialed requests.
const trustedOriginsSchema = z
	.string()
	.default("http://localhost:4200")
	.transform((value) =>
		value
			.split(",")
			.map((origin) => origin.trim())
			.filter(Boolean)
	)
	.refine((origins) => origins.every((origin) => !origin.includes("*")), "Trusted origins must be exact, without wildcards");

/** Phones keep trying a change for up to 29 days, so a saved answer must outlive that. */
const MIN_IDEMPOTENCY_TTL_MS = 30 * 86_400_000;

const configSchema = z.object({
	cacheTtlMs: numberTransformSchema.default(30_000).describe("TODO_SERVICE_CACHE_TTL_MS"),
	iam: z.object({
		sessionCacheTtlMs: numberTransformSchema.default(60_000).describe("TODO_SERVICE_IAM_SESSION_CACHE_TTL_MS"),
		timeoutMs: numberTransformSchema.default(3000).describe("TODO_SERVICE_IAM_TIMEOUT_MS"),
		url: z.string().default("http://localhost:33001").describe("TODO_SERVICE_IAM_URL"),
	}),
	idempotencyTtlMs: numberTransformSchema
		.int()
		.min(MIN_IDEMPOTENCY_TTL_MS)
		.default(MIN_IDEMPOTENCY_TTL_MS)
		.describe("TODO_SERVICE_IDEMPOTENCY_TTL_MS"),
	logLevel: z.enum(["error", "warn", "info", "debug"]).default("info").describe("LOG_LEVEL"),
	mongoDbName: z.string().default("gentlemans-stack").describe("MONGO_DB_NAME"),
	mongoUri: z.string().describe("MONGO_URI"),
	nodeEnv: z.enum(["development", "production", "test"]).default("development").describe("NODE_ENV"),
	redisUri: z.string().describe("TODO_SERVICE_REDIS_URI"),
	server: z.object({
		address: z.string().describe("TODO_SERVICE_API_ADDRESS"),
		host: z.string().default("0.0.0.0").describe("TODO_SERVICE_API_HOST"),
		port: numberTransformSchema.default(33_002).describe("TODO_SERVICE_API_PORT"),
	}),
	trustedOrigins: trustedOriginsSchema.describe("TODO_SERVICE_TRUSTED_ORIGINS"),
});

type TodoServiceConfig = z.infer<typeof configSchema> & {
	isDevelopment: boolean;
	service: { name: string; version: string };
};

export const loadTodoServiceConfig = (): TodoServiceConfig => {
	// biome-ignore lint/correctness/noGlobalDirnameFilename: the CommonJS service locates package metadata relative to its bundle
	const service = getPackageJsonContent(__dirname);
	const envConfig = loadConfigFromEnv(configSchema);

	return {
		...envConfig,
		isDevelopment: envConfig.nodeEnv === "development",
		service: { name: service.name, version: service.version },
	};
};

/** What `migrate.ts` needs: a deploy step gets the database's settings, not everything the service needs to start. */
export const loadMigrationConfig = () => {
	// biome-ignore lint/correctness/noGlobalDirnameFilename: the CommonJS service locates package metadata relative to its bundle
	const service = getPackageJsonContent(__dirname);
	const envConfig = loadConfigFromEnv(configSchema.pick({ logLevel: true, mongoDbName: true, mongoUri: true, nodeEnv: true }));

	return {
		...envConfig,
		isDevelopment: envConfig.nodeEnv === "development",
		service: { name: service.name, version: service.version },
	};
};

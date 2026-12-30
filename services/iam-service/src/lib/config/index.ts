import { env } from "node:process";
import { getPackageJsonContent, loadConfigFromEnv, numberTransformSchema } from "@gentlemans-stack/configuration";
import { z } from "zod";
import { loadSignInConfig } from "../sign-in";

const splitList = (value: string) =>
	value
		.split(",")
		.map((item) => item.trim())
		.filter(Boolean);

const listSchema = z.string().transform(splitList);

const WEB_PROTOCOLS = new Set(["http:", "https:"]);

/** `scheme://host[:port]` and nothing else. Better Auth reads `*` and `?` as wildcards, and a URL parser keeps a `*` in the host. */
const isExactOrigin = (value: string) => {
	if (value.includes("*") || !URL.canParse(value)) {
		return false;
	}
	const { origin, protocol } = new URL(value);
	return origin === value && WEB_PROTOCOLS.has(protocol);
};

// Exact origins only: a wildcard would let any site send credentialed requests.
const trustedOriginsSchema = z
	.string()
	.default("http://localhost:4200")
	.transform(splitList)
	.refine(
		(origins) => origins.every(isExactOrigin),
		"Trusted origins must be exact, such as https://app.example.com, without wildcards"
	);

const PLACEHOLDER_SECRET = "change-me-to-a-random-string-of-at-least-32-chars";

/** Better Auth reads these itself: the first replaces the secret, the second adds origins, wildcards included. */
const OVERRIDING_VARIABLES = ["BETTER_AUTH_SECRETS", "BETTER_AUTH_TRUSTED_ORIGINS"];

/** Phones keep trying a change for up to 29 days, so a saved answer must outlive that. */
const MIN_IDEMPOTENCY_TTL_MS = 30 * 86_400_000;

const configSchema = z.object({
	auth: z.object({
		appName: z.string().default("gentlemans-stack-iam-service").describe("IAM_SERVICE_APP_NAME"),
		authDatabaseName: z.string().optional().describe("IAM_SERVICE_AUTH_DATABASE_NAME"),
		baseUrl: z.string().default("http://localhost:33001").describe("IAM_SERVICE_BASE_URL"),
		clientIpHeader: z.string().optional().describe("IAM_SERVICE_CLIENT_IP_HEADER"),
		cookieCacheSeconds: numberTransformSchema
			.int()
			.min(1)
			.max(300)
			.default(300)
			.describe("IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS"),
		cookieDomain: z.string().optional().describe("IAM_SERVICE_COOKIE_DOMAIN"),
		secret: z.string().min(32).describe("IAM_SERVICE_AUTH_SECRET"),
		sessionExpiresDays: numberTransformSchema.int().min(1).max(365).default(7).describe("IAM_SERVICE_SESSION_EXPIRES_DAYS"),
		trustedOrigins: trustedOriginsSchema.describe("IAM_SERVICE_TRUSTED_ORIGINS"),
		trustedProxies: listSchema.optional().describe("IAM_SERVICE_TRUSTED_PROXIES"),
	}),
	idempotencyTtlMs: numberTransformSchema
		.int()
		.min(MIN_IDEMPOTENCY_TTL_MS)
		.default(MIN_IDEMPOTENCY_TTL_MS)
		.describe("IAM_SERVICE_IDEMPOTENCY_TTL_MS"),
	logLevel: z.enum(["error", "warn", "info", "debug"]).default("info").describe("LOG_LEVEL"),
	mongoDbName: z.string().default("gentlemans-stack").describe("MONGO_DB_NAME"),
	mongoUri: z.string().describe("MONGO_URI"),
	// A missing value counts as production, so a deployment that forgets it still gets the checks below.
	nodeEnv: z.enum(["development", "production", "test"]).default("production").describe("NODE_ENV"),
	server: z.object({
		address: z.string().describe("IAM_SERVICE_API_ADDRESS"),
		host: z.string().default("0.0.0.0").describe("IAM_SERVICE_API_HOST"),
		port: numberTransformSchema.default(33_001).describe("IAM_SERVICE_API_PORT"),
	}),
});

type IamServiceConfig = z.infer<typeof configSchema> & {
	isDevelopment: boolean;
	service: { name: string; version: string };
	signIn: ReturnType<typeof loadSignInConfig>;
};

export const loadIamServiceConfig = (): IamServiceConfig => {
	// biome-ignore lint/correctness/noGlobalDirnameFilename: the CommonJS service locates package metadata relative to its bundle
	const service = getPackageJsonContent(__dirname);
	const overriding = OVERRIDING_VARIABLES.find((name) => env[name]);
	if (overriding) {
		throw new Error(`${overriding} must not be set: it overrides the IAM_SERVICE_ settings`);
	}
	const envConfig = loadConfigFromEnv(configSchema);

	if (envConfig.nodeEnv === "production") {
		// A missed env var must not ship insecure cookies or the example secret.
		if (!envConfig.auth.baseUrl.startsWith("https://")) {
			throw new Error("IAM_SERVICE_BASE_URL must be an https URL in production");
		}
		if (envConfig.auth.secret === PLACEHOLDER_SECRET) {
			throw new Error("IAM_SERVICE_AUTH_SECRET must not be the example value in production");
		}
	}

	return {
		...envConfig,
		isDevelopment: envConfig.nodeEnv === "development",
		service: { name: service.name, version: service.version },
		signIn: loadSignInConfig({ nodeEnv: envConfig.nodeEnv }),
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

import { getPackageJsonContent, loadConfigFromEnv, numberTransformSchema } from "@gentlemans-stack/configuration";
import { z } from "zod";

const splitList = (value: string) =>
	value
		.split(",")
		.map((item) => item.trim())
		.filter(Boolean);

const listSchema = z.string().transform(splitList);

// Exact origins only: a `*` would let any site send credentialed requests.
const trustedOriginsSchema = z
	.string()
	.default("http://localhost:4200")
	.transform(splitList)
	.refine((origins) => origins.every((origin) => !origin.includes("*")), "Trusted origins must be exact, without wildcards");

const TRAILING_SLASHES = /\/+$/u;

const PLACEHOLDER_SECRET = "change-me-to-a-random-string-of-at-least-32-chars";

const configSchema = z.object({
	auth: z.object({
		appName: z.string().default("gentlemans-stack-iam-service").describe("IAM_SERVICE_APP_NAME"),
		authDatabaseName: z.string().optional().describe("IAM_SERVICE_AUTH_DATABASE_NAME"),
		baseUrl: z.string().default("http://localhost:33001").describe("IAM_SERVICE_BASE_URL"),
		clientIpHeader: z.string().optional().describe("IAM_SERVICE_CLIENT_IP_HEADER"),
		cookieCacheSeconds: numberTransformSchema.default(300).describe("IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS"),
		cookieDomain: z.string().optional().describe("IAM_SERVICE_COOKIE_DOMAIN"),
		discordClientId: z.string().optional().describe("IAM_SERVICE_DISCORD_CLIENT_ID"),
		deleteUserRateLimit: numberTransformSchema.default(3).describe("IAM_SERVICE_DELETE_USER_RATE_LIMIT"),
		discordClientSecret: z.string().optional().describe("IAM_SERVICE_DISCORD_CLIENT_SECRET"),
		githubClientId: z.string().optional().describe("IAM_SERVICE_GITHUB_CLIENT_ID"),
		githubClientSecret: z.string().optional().describe("IAM_SERVICE_GITHUB_CLIENT_SECRET"),
		passkeyRpId: z.string().optional().describe("IAM_SERVICE_PASSKEY_RP_ID"),
		secret: z.string().min(32).describe("IAM_SERVICE_AUTH_SECRET"),
		sessionExpiresDays: numberTransformSchema.default(7).describe("IAM_SERVICE_SESSION_EXPIRES_DAYS"),
		signUpRateLimit: numberTransformSchema.default(5).describe("IAM_SERVICE_SIGN_UP_RATE_LIMIT"),
		trustedOrigins: trustedOriginsSchema.describe("IAM_SERVICE_TRUSTED_ORIGINS"),
		trustedProxies: listSchema.optional().describe("IAM_SERVICE_TRUSTED_PROXIES"),
	}),
	email: z.object({
		enabled: z
			.enum(["true", "false"])
			.default("true")
			.transform((value) => value === "true")
			.describe("IAM_SERVICE_EMAIL_ENABLED"),
		from: z.string().default("Gentleman's Stack <no-reply@localhost>").describe("IAM_SERVICE_EMAIL_FROM"),
		smtpHost: z.string().default("localhost").describe("IAM_SERVICE_SMTP_HOST"),
		smtpPassword: z.string().optional().describe("IAM_SERVICE_SMTP_PASSWORD"),
		smtpPort: numberTransformSchema.default(1025).describe("IAM_SERVICE_SMTP_PORT"),
		smtpUser: z.string().optional().describe("IAM_SERVICE_SMTP_USER"),
		// The base of every link in a mail, so a wrong value here sends people to someone else's site.
		webAppUrl: z
			.string()
			.default("http://localhost:4200")
			.transform((url) => url.replace(TRAILING_SLASHES, ""))
			.describe("IAM_SERVICE_WEB_APP_URL"),
	}),
	logLevel: z.enum(["error", "warn", "info", "debug"]).default("info").describe("LOG_LEVEL"),
	mongoDbName: z.string().default("gentlemans-stack").describe("MONGO_DB_NAME"),
	mongoUri: z.string().describe("MONGO_URI"),
	nodeEnv: z.enum(["development", "production", "test"]).default("development").describe("NODE_ENV"),
	redisUri: z.string().optional().describe("IAM_SERVICE_REDIS_URI"),
	server: z.object({
		address: z.string().describe("IAM_SERVICE_API_ADDRESS"),
		host: z.string().default("0.0.0.0").describe("IAM_SERVICE_API_HOST"),
		port: numberTransformSchema.default(33_001).describe("IAM_SERVICE_API_PORT"),
	}),
});

type IamServiceConfig = z.infer<typeof configSchema> & {
	email: z.infer<typeof configSchema>["email"] & { smtpSecure: boolean };
	isDevelopment: boolean;
	service: { name: string; version: string };
};

export const loadIamServiceConfig = (): IamServiceConfig => {
	// biome-ignore lint/correctness/noGlobalDirnameFilename: the CommonJS service locates package metadata relative to its bundle
	const service = getPackageJsonContent(__dirname);
	const envConfig = loadConfigFromEnv(configSchema);

	if (envConfig.nodeEnv === "production") {
		// A missed env var must not ship insecure cookies or the example secret.
		if (!envConfig.auth.baseUrl.startsWith("https://")) {
			throw new Error("IAM_SERVICE_BASE_URL must be an https URL in production");
		}
		if (envConfig.auth.secret === PLACEHOLDER_SECRET) {
			throw new Error("IAM_SERVICE_AUTH_SECRET must not be the example value in production");
		}
		// Without mail nobody can reset a password, so this is for development only.
		if (!envConfig.email.enabled) {
			throw new Error("IAM_SERVICE_EMAIL_ENABLED must not be false in production");
		}
		if (!envConfig.email.webAppUrl.startsWith("https://")) {
			throw new Error("IAM_SERVICE_WEB_APP_URL must be an https URL in production");
		}
	}

	if (Boolean(envConfig.email.smtpUser) !== Boolean(envConfig.email.smtpPassword)) {
		throw new Error("IAM_SERVICE_SMTP_USER and IAM_SERVICE_SMTP_PASSWORD must be set together");
	}

	if (envConfig.email.enabled && !envConfig.redisUri) {
		throw new Error("IAM_SERVICE_REDIS_URI is required unless IAM_SERVICE_EMAIL_ENABLED is false");
	}

	return {
		...envConfig,
		// Port 465 is TLS from the first byte; other ports upgrade with STARTTLS when the server offers it.
		email: { ...envConfig.email, smtpSecure: envConfig.email.smtpPort === 465 },
		isDevelopment: envConfig.nodeEnv === "development",
		// Set exactly when mail is on: the queue is the only thing here that needs Redis.
		redisUri: envConfig.email.enabled ? envConfig.redisUri : undefined,
		service: { name: service.name, version: service.version },
	};
};

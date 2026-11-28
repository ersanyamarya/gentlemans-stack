import { getPackageJsonContent, loadConfigFromEnv, numberTransformSchema } from "@gentlemans-stack/configuration";
import { z } from "zod";

const trustedOriginsSchema = z
	.string()
	.default("http://localhost:4200")
	.transform((value) =>
		value
			.split(",")
			.map((origin) => origin.trim())
			.filter(Boolean)
	);

const configSchema = z.object({
	auth: z.object({
		appName: z.string().default("gentlemans-stack-iam-service").describe("IAM_SERVICE_APP_NAME"),
		baseUrl: z.string().default("http://localhost:3001").describe("IAM_SERVICE_BASE_URL"),
		bootstrapAdminEmail: z.string().email().optional().describe("IAM_SERVICE_BOOTSTRAP_ADMIN_EMAIL"),
		cookieCacheSeconds: numberTransformSchema.default(300).describe("IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS"),
		cookieDomain: z.string().optional().describe("IAM_SERVICE_COOKIE_DOMAIN"),
		secret: z.string().min(32).describe("IAM_SERVICE_AUTH_SECRET"),
		sessionExpiresDays: numberTransformSchema.default(7).describe("IAM_SERVICE_SESSION_EXPIRES_DAYS"),
		trustedOrigins: trustedOriginsSchema.describe("IAM_SERVICE_TRUSTED_ORIGINS"),
	}),
	logLevel: z.enum(["error", "warn", "info", "debug"]).default("info").describe("LOG_LEVEL"),
	mongoUri: z.string().describe("MONGO_URI"),
	nodeEnv: z.enum(["development", "production", "test"]).default("development").describe("NODE_ENV"),
	server: z.object({
		address: z.string().describe("IAM_SERVICE_API_ADDRESS"),
		host: z.string().default("0.0.0.0").describe("IAM_SERVICE_API_HOST"),
		port: numberTransformSchema.default(3001).describe("IAM_SERVICE_API_PORT"),
	}),
});

type IamServiceConfig = z.infer<typeof configSchema> & {
	isDevelopment: boolean;
	service: { name: string; version: string };
};

export const loadIamServiceConfig = (): IamServiceConfig => {
	// biome-ignore lint/correctness/noGlobalDirnameFilename: the CommonJS service locates package metadata relative to its bundle
	const service = getPackageJsonContent(__dirname);
	const envConfig = loadConfigFromEnv(configSchema);

	return {
		...envConfig,
		isDevelopment: envConfig.nodeEnv === "development",
		service: { name: service.name, version: service.version },
	};
};

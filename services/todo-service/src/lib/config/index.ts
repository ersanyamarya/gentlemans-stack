import { getPackageJsonContent, loadConfigFromEnv } from "@gentlemans-stack/configuration";
import { numberTransformSchema } from "@gentlemans-stack/global-types/custom-schemas/common";
import { z } from "zod";

const configSchema = z.object({
	logLevel: z.enum(["error", "warn", "info", "debug"]).default("info").describe("LOG_LEVEL"),
	mongoUri: z.string().describe("TODO_SERVICE_MONGO_URI"),
	nodeEnv: z.enum(["development", "production", "test"]).default("development").describe("NODE_ENV"),
	server: z.object({
		address: z.string().describe("TODO_SERVICE_API_ADDRESS"),
		host: z.string().default("0.0.0.0").describe("TODO_SERVICE_API_HOST"),
		port: numberTransformSchema.default(3000).describe("TODO_SERVICE_API_PORT"),
	}),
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

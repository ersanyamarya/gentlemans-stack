import { z } from "zod";

type ConfigSchema = z.ZodObject<z.ZodRawShape>;

const ENV_ERROR_HEADER = "============> Error Parsing Env Vars <============\n";
const ENV_ERROR_FOOTER = "=================================================\n";

const parseZodError = (error: z.ZodError, schema: ConfigSchema): string => {
	const formattedIssues = error.issues.map((issue) => formatIssueMessage(schema, issue));
	return `${ENV_ERROR_HEADER}${formattedIssues.join("")}${ENV_ERROR_FOOTER}`;
};

const formatIssueMessage = (schema: ConfigSchema, issue: z.ZodIssue): string => {
	const envVarName = getEnvKey(schema, issue.path as string[]);
	const path = issue.path.join(".");

	if (issue.code === "invalid_type") {
		return `🚨 Missing required environment variable: ${envVarName}::${path}\n`;
	}

	// Never the value: this message reaches the logs, and the variable may hold a secret.
	return `🚨 Error with environment variable: ${envVarName}::${path}::${issue.message}\n`;
};

export const loadConfigFromEnv = <T extends z.ZodRawShape>(schema: z.ZodObject<T>): z.infer<typeof schema> => {
	const envValues = buildConfigObject(schema, schema, []);
	const parsedConfig = schema.safeParse(envValues);

	if (!parsedConfig.success) {
		throw new Error(parseZodError(parsedConfig.error, schema));
	}

	return parsedConfig.data;
};

const buildConfigObject = (schema: ConfigSchema, rootSchema: ConfigSchema, path: string[]): Record<string, unknown> =>
	Object.entries(schema.shape).reduce<Record<string, unknown>>((config, [key, zodType]) => {
		if (zodType instanceof z.ZodObject) {
			config[key] = buildConfigObject(zodType, rootSchema, [...path, key]);
			return config;
		}

		const envValue = getEnvValue(rootSchema, [...path, key]);
		if (envValue !== undefined) {
			config[key] = normalizeEnvValue(envValue);
		}

		return config;
	}, {});

const getSchemaNode = (rootSchema: ConfigSchema, path: string[]): z.ZodTypeAny => {
	let currentSchemaNode: z.ZodTypeAny = rootSchema;

	for (const pathSegment of path) {
		if (!(currentSchemaNode instanceof z.ZodObject)) {
			throw new Error(`Invalid path: ${path.join(".")}`);
		}
		currentSchemaNode = currentSchemaNode.shape[pathSegment];
	}

	return currentSchemaNode;
};

const getEnvKey = (rootSchema: ConfigSchema, path: string[]): string =>
	getSchemaNode(rootSchema, path).description || path.at(-1) || "";

const getEnvValue = (rootSchema: ConfigSchema, path: string[]): string | undefined => {
	const envKey = getEnvKey(rootSchema, path);
	if (envKey.includes("$")) {
		return interpolateEnvVariables(envKey);
	}

	const envValue = process.env[envKey];
	if (envValue !== undefined) {
		return envValue;
	}

	const schemaNode = getSchemaNode(rootSchema, path);
	const defaultValue =
		schemaNode instanceof z.ZodDefault
			? (() => {
					const parsedDefaultValue = schemaNode.safeParse(undefined);
					return parsedDefaultValue.success && typeof parsedDefaultValue.data === "string" ? parsedDefaultValue.data : undefined;
				})()
			: undefined;

	return defaultValue;
};
const normalizeEnvValue = (value: string): string => value.replace(/^['"]|['"]$/gu, "").trim();

const interpolateEnvVariables = (envKey: string): string => {
	const variablePattern = /\$(?:\w+)/gu;
	const matches = envKey.match(variablePattern);
	if (!matches) {
		return envKey;
	}

	let interpolatedValue = envKey;
	for (const match of matches) {
		const envVarName = match.slice(1);
		const envVarValue = process.env[envVarName];
		if (envVarValue) {
			interpolatedValue = interpolatedValue.replace(match, envVarValue);
		}
	}

	return interpolatedValue;
};

const { formatFiles, joinPathFragments, names, updateJson } = require("@nx/devkit");
const { applicationGenerator } = require("@nx/node");
const {
	addRootDevDependencies,
	assertProjectRootAvailable,
	ensureCatalogFor,
	ensureWorkspaceRoot,
	findStackFolder,
	getProjectScope,
	stackDependency,
	createVitestSpecTsConfig,
	resolvePlatformOptions,
	writeJson,
	formatWithBiome,
} = require("../shared/generator-utils");
const {
	createCallerId,
	createDoubles,
	createExampleTests,
	createHandlers,
	createSendHelper,
	findExamples,
	listPaths,
} = require("./example");

const allowBuildsPattern = /^allowBuilds:\n(?: {2}.*\n?)*/mu;

const getBuildPolicy = (tree) => {
	const workspaceConfig = tree.read("pnpm-workspace.yaml", "utf8");
	if (!workspaceConfig) {
		throw new Error("pnpm-workspace.yaml is required to generate a deployable service.");
	}
	return workspaceConfig.match(allowBuildsPattern)?.[0] ?? "allowBuilds: {}\n";
};

const resolveWorkspaceProjects = (tree, requestedNames, { directory, generatorName, resourceType, suffix }) =>
	requestedNames.map((requestedName) => {
		const normalizedName = names(requestedName);
		const projectName = `${normalizedName.fileName}-${suffix}`;
		const projectRoot = joinPathFragments(directory, projectName);
		if (!tree.exists(`${projectRoot}/package.json`)) {
			throw new Error(`${resourceType} ${projectRoot} was not found. Generate it first with the ${generatorName} generator.`);
		}
		const packageJson = JSON.parse(tree.read(`${projectRoot}/package.json`, "utf8"));
		return { ...normalizedName, packageName: packageJson.name, projectRoot };
	});

const resolveDomains = (tree, domainNames = []) =>
	resolveWorkspaceProjects(tree, domainNames, {
		directory: "domains",
		generatorName: "domain",
		resourceType: "Domain",
		suffix: "domain",
	}).map(({ className, fileName, packageName, projectRoot, propertyName }) => ({
		className,
		fileName,
		packageName,
		projectRoot,
		propertyName,
	}));

const resolveContracts = (tree, contractNames = []) =>
	resolveWorkspaceProjects(tree, contractNames, {
		directory: "contracts",
		generatorName: "contract",
		resourceType: "Contract",
		suffix: "contracts",
	}).map(({ fileName, packageName, projectRoot, propertyName }) => ({
		contractName: `${propertyName}Contract`,
		fileName,
		packageName,
		projectRoot,
		propertyName,
	}));

const CLOUD_RUN_SCRIPT = "platforms/gcp/cloud-run/deploy-cloud-run.sh";
const DOCKER_SCRIPT = "scripts/docker/build-docker-image.mjs";

/** The command of each script: the file in a stack workspace, otherwise the bin of the published package. */
const getScriptCommands = (tree, projectName) => {
	const hasDockerScripts = tree.exists(DOCKER_SCRIPT);
	return {
		deploy: tree.exists(CLOUD_RUN_SCRIPT) ? `bash ../../${CLOUD_RUN_SCRIPT} ${projectName}` : `deploy-cloud-run ${projectName}`,
		dockerBuild: hasDockerScripts ? `node ../../${DOCKER_SCRIPT} ${projectName}` : `stack-scripts docker-build ${projectName}`,
		dockerRun: hasDockerScripts
			? `node ../../scripts/docker/run-docker-image.mjs ${projectName}`
			: `stack-scripts docker-run ${projectName}`,
		syncDeps: hasDockerScripts
			? `node scripts/docker/sync-bundle-dependencies.mjs ${projectName} --check --skip-build`
			: `stack-scripts docker-sync-deps ${projectName} --check --skip-build`,
	};
};

/** Where generated text sends the reader: a folder of the stack workspace, otherwise the published package's README. */
const getReadmeLinks = (tree) => ({
	cloudRunDocs: tree.exists(CLOUD_RUN_SCRIPT)
		? { readme: "that folder's README", readmePath: "`platforms/gcp/cloud-run/README.md`", script: CLOUD_RUN_SCRIPT }
		: {
				readme: "the @gentlemans-stack/cloud-run README",
				readmePath: "the `@gentlemans-stack/cloud-run` README",
				script: "deploy-cloud-run",
			},
	observabilityDocs: tree.exists("libs/observability/package.json")
		? "`libs/observability`"
		: "the `@gentlemans-stack/observability` README",
	todoServiceNote: tree.exists("services/todo-service/package.json") ? " (see `services/todo-service`)" : "",
});

const getTargets = ({ commands, extraEntryPoints, projectName, projectRoot, usesCloudRun, usesMongoDb, usesOtel }) => ({
	build: {
		configurations: {
			development: {},
			production: { esbuildOptions: { outExtension: { ".js": ".js" }, sourcemap: false } },
		},
		defaultConfiguration: "production",
		executor: "@nx/esbuild:esbuild",
		options: {
			...(extraEntryPoints.length > 0 ? { additionalEntryPoints: extraEntryPoints } : {}),
			assets: [`${projectRoot}/pnpm-workspace.yaml`],
			bundle: true,
			esbuildOptions: { outExtension: { ".js": ".js" }, sourcemap: true },
			format: ["cjs"],
			main: `${projectRoot}/src/main.ts`,
			outputPath: `${projectRoot}/dist`,
			platform: "node",
			tsConfig: `${projectRoot}/tsconfig.app.json`,
		},
		outputs: ["{options.outputPath}"],
	},
	"copy-workspace-modules": {
		cache: true,
		dependsOn: ["build"],
		executor: "@nx/js:copy-workspace-modules",
		options: { buildTarget: "build" },
		outputs: [`{workspaceRoot}/${projectRoot}/dist/workspace_modules`],
	},
	...(usesCloudRun
		? {
				deploy: { command: commands.deploy, options: { cwd: projectRoot } },
			}
		: {}),
	"docker:build": {
		command: commands.dockerBuild,
		dependsOn: ["build", "prune"],
		options: { cwd: projectRoot },
	},
	"docker:run": {
		command: commands.dockerRun,
		options: { cwd: projectRoot },
	},
	...(usesMongoDb ? { migrate: { command: `node ${projectRoot}/dist/migrate.js`, dependsOn: ["build"] } } : {}),
	prune: { dependsOn: ["prune-lockfile", "copy-workspace-modules"], executor: "nx:noop" },
	"prune-lockfile": {
		cache: true,
		dependsOn: ["build"],
		executor: "@nx/js:prune-lockfile",
		options: { buildTarget: "build" },
		outputs: [`{workspaceRoot}/${projectRoot}/dist/package.json`, `{workspaceRoot}/${projectRoot}/dist/pnpm-lock.yaml`],
	},
	serve: {
		configurations: {
			development: { buildTarget: `${projectName}:build:development` },
			production: { buildTarget: `${projectName}:build:production` },
		},
		continuous: true,
		defaultConfiguration: "development",
		dependsOn: ["build"],
		executor: "@nx/js:node",
		options: {
			buildTarget: `${projectName}:build`,
			runBuildTargetDependencies: false,
			...(usesOtel ? { runtimeArgs: ["--require", "./{projectRoot}/dist/instrument.js"] } : {}),
		},
	},
	"sync-deploy-deps": {
		command: commands.syncDeps,
		dependsOn: ["build"],
	},
});

const OTEL_DEPENDENCIES = {
	"@opentelemetry/instrumentation-http": "catalog:",
	"@opentelemetry/instrumentation-ioredis": "catalog:",
	"@opentelemetry/instrumentation-mongodb": "catalog:",
	"@opentelemetry/instrumentation-undici": "catalog:",
	"@opentelemetry/sdk-node": "catalog:",
};

/** The stack packages a service uses, in the order of its dependencies; contracts and domains sit before server-setup. */
const getStackPackages = (usesMongoDb, usesAuthFirebase, usesIam, usesOtel) =>
	[
		"app-errors",
		"auth",
		usesIam && "auth-iam",
		usesAuthFirebase && "auth-firebase",
		"cache",
		"configuration",
		"contract-kit",
		usesMongoDb && "idempotency",
		usesMongoDb && "mongodb-connector",
		usesOtel && "observability",
		"rate-limit",
		"server-setup",
	]
		.filter(Boolean)
		.map((shortName) => `@gentlemans-stack/${shortName}`);

const getDependencies = (tree, stackPackages, { contracts, domains, usesMongoDb, usesOtel }) => ({
	...Object.fromEntries(
		[...stackPackages.slice(0, -1), ...domains.map(({ packageName }) => packageName), stackPackages.at(-1)].map((name) => [
			name,
			stackPackages.includes(name) ? stackDependency(tree, name).range : "workspace:*",
		])
	),
	"@hono/node-server": "catalog:",
	// The shared libraries in the bundle import it (and `jose`) with telemetry off and dev auth too.
	"@opentelemetry/api": "catalog:",
	// The instrumentations and SDK that `@gentlemans-stack/observability` loads at run time; the bundle keeps them external.
	...(usesOtel ? OTEL_DEPENDENCIES : {}),
	"@orpc/contract": "catalog:",
	"@orpc/openapi": "catalog:",
	...(usesOtel ? { "@orpc/otel": "catalog:" } : {}),
	"@orpc/server": "catalog:",
	"@orpc/zod": "catalog:",
	...Object.fromEntries(contracts.map(({ packageName }) => [packageName, "workspace:*"])),
	...(usesMongoDb ? { bson: "catalog:" } : {}),
	evlog: "catalog:",
	hono: "catalog:",
	"http-status-codes": "catalog:",
	jose: "catalog:",
	...(usesMongoDb ? { mongodb: "catalog:", mongoose: "catalog:" } : {}),
	zod: "catalog:",
});

const getTypeScriptReferences = (tree, stackPackages, { contracts, domains }) => {
	const projectReferences = [...contracts, ...domains].map(({ projectRoot }) => ({
		path: `../../${projectRoot}/tsconfig.lib.json`,
	}));
	// The connector is referenced after the libraries, and server-setup last.
	const connector = "@gentlemans-stack/mongodb-connector";
	const libraries = stackPackages.slice(0, -1).sort((left, right) => Number(left === connector) - Number(right === connector));
	return [
		...libraries.flatMap((name) => stackDependency(tree, name).references),
		...projectReferences,
		...stackDependency(tree, stackPackages.at(-1)).references,
	];
};

const MIGRATION_CONFIG = `
/** What \`migrate.ts\` needs: a deploy step gets the database's settings, not everything the service needs to start. */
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
`;

// The web app calls with the session cookie, so the browser needs its origin named.
const TRUSTED_ORIGINS_SCHEMA = `// Exact origins only: a \`*\` would let any site send credentialed requests.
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

`;

const createConfig = ({
	className,
	databaseName,
	envPrefix,
	usesIam,
	usesMongoDb,
}) => `import { getPackageJsonContent, loadConfigFromEnv, numberTransformSchema } from "@gentlemans-stack/configuration";
import { z } from "zod";

${usesMongoDb ? "// Phones resend a change for 29 days, so a key is never kept for less than 30.\nconst MIN_IDEMPOTENCY_TTL_MS = 30 * 86_400_000;\n\n" : ""}${usesIam ? TRUSTED_ORIGINS_SCHEMA : ""}const configSchema = z.object({
	${usesIam ? `iam: z.object({\n\t\tsessionCacheTtlMs: numberTransformSchema.default(60_000).describe("${envPrefix}_IAM_SESSION_CACHE_TTL_MS"),\n\t\ttimeoutMs: numberTransformSchema.default(3000).describe("${envPrefix}_IAM_TIMEOUT_MS"),\n\t\turl: z.string().default("http://localhost:33001").describe("${envPrefix}_IAM_URL"),\n\t}),\n\t` : ""}${usesMongoDb ? `idempotencyTtlMs: numberTransformSchema.int().min(MIN_IDEMPOTENCY_TTL_MS).default(MIN_IDEMPOTENCY_TTL_MS).describe("${envPrefix}_IDEMPOTENCY_TTL_MS"),\n\t` : ""}${usesMongoDb ? `mongoDbName: z.string().default("${databaseName}").describe("MONGO_DB_NAME"),\n\tmongoUri: z.string().describe("MONGO_URI"),\n\t` : ""}logLevel: z.enum(["error", "warn", "info", "debug"]).default("info").describe("LOG_LEVEL"),
	nodeEnv: z.enum(["development", "production", "test"]).default("development").describe("NODE_ENV"),${usesIam ? `\n\ttrustedOrigins: trustedOriginsSchema.describe("${envPrefix}_TRUSTED_ORIGINS"),` : ""}
	server: z.object({
		address: z.string().describe("${envPrefix}_API_ADDRESS"),
		host: z.string().default("0.0.0.0").describe("${envPrefix}_API_HOST"),
		port: numberTransformSchema.default(33003).describe("${envPrefix}_API_PORT"),
	}),
});

type ${className}Config = z.infer<typeof configSchema> & {
	isDevelopment: boolean;
	service: { name: string; version: string };
};

export const load${className}Config = (): ${className}Config => {
	// biome-ignore lint/correctness/noGlobalDirnameFilename: the CommonJS service locates package metadata relative to its bundle
	const service = getPackageJsonContent(__dirname);
	const envConfig = loadConfigFromEnv(configSchema);

	return {
		...envConfig,
		isDevelopment: envConfig.nodeEnv === "development",
		service: { name: service.name, version: service.version },
	};
};
${usesMongoDb ? MIGRATION_CONFIG : ""}`;

/** What a service with a database adds to `create-app.ts` to replay a repeated `create` or `update`. */
const getIdempotencyCode = (usesMongoDb, ignore) =>
	usesMongoDb
		? {
				destructure: "idempotency, ",
				imports:
					'import { createIdempotencyMiddleware } from "@gentlemans-stack/idempotency/idempotency.middleware";\nimport type { IdempotencyStore } from "@gentlemans-stack/idempotency/idempotency-store";\n',
				middleware: `	const replayed = createIdempotencyMiddleware<AuthenticatedContext, ClientSession>({
		${ignore}createError: (refusal) => new AppError("RESOURCE_CONFLICT", { cause: refusal, resource: "request" }),
		${ignore}resolveSubject: (context) => context.principal.id,
		resultTtlMs: idempotency.ttlMs,
		runInTransaction: idempotency.runInTransaction,
		store: idempotency.store,
	});
`,
				mongooseImport: 'import type { ClientSession } from "mongoose";\n',
				paramField: `
	/** How repeated \`create\` and \`update\` calls are recognized and answered. */
	idempotency: {
		/** Commits a handler's writes together with its saved answer. A store that cannot join a transaction needs none. */
		runInTransaction?: <T>(work: (dbSession: ClientSession) => Promise<T>) => Promise<T>;
		store: IdempotencyStore;
		/** How long a finished answer is replayed. */
		ttlMs: number;
	};`,
				type: "\n\n/** The context after authentication: `principal` is always set. */\ntype AuthenticatedContext = RequestContext & { principal: Principal<unknown> };",
			}
		: { destructure: "", imports: "", middleware: "", mongooseImport: "", paramField: "", type: "" };

/** The router: the example's handlers, or an empty one that new procedures go into. */
const getRouterCode = ({ examples, usesMongoDb, usesOtel }) => {
	const middlewares = `.use(authenticate)${usesOtel ? ".use(createSpanMiddleware())" : ""}${usesMongoDb ? ".use(replayed)" : ""}`;
	const context = usesMongoDb ? "RequestContext & { dbSession?: ClientSession }" : "RequestContext";
	if (examples.length === 0) {
		return `	const router = implement({}).$context<${context}>()${middlewares}.router({});`;
	}
	const contract = `{ ${examples.map(({ contractName, propertyName }) => `${propertyName}: ${contractName}`).join(", ")} }`;
	// Idempotency is last, so a replay has passed every check before it.
	return `${createCallerId()}	// \`dbSession\` is set for a call with a key: handlers pass it to every read and write.
	const base = implement(${contract}).$context<${context}>();
	const procedures = base${middlewares};
	const router = base.router({
${examples.map(createHandlers).join("\n")}
	});`;
};

const createApp = ({ className, domains, examples, usesIam, usesMongoDb, usesOtel }) => {
	const hasDomains = domains.length > 0;
	const hasExamples = examples.length > 0;
	const domainImports = domains
		.map(
			({ className: domainClassName, packageName }) => `import type { ${domainClassName}DomainRepository } from "${packageName}";\n`
		)
		.join("");
	const contractImports = examples
		.map(({ contractName, packageName }) => `import { ${contractName} } from "${packageName}";\n`)
		.join("");
	const domainsTypeFields = domains
		.map(({ className: domainClassName, propertyName }) => `\t${propertyName}: ${domainClassName}DomainRepository;`)
		.join("\n");
	const domainsType = hasDomains ? `\n\nexport type ${className}Domains = {\n${domainsTypeFields}\n};` : "";
	const domainsParamField = hasDomains ? `\n\tdomains: ${className}Domains;` : "";
	const domainsDestructure = hasDomains ? "domains, " : "";
	const domainsReturnField = hasDomains ? "\n\t\tdomains," : "";

	const authImport = `import { ${usesIam ? "type AuthProvider, createAuthenticateMiddleware" : "createAuthenticateMiddleware, createDevAuthProvider"}${usesMongoDb ? ", type Principal" : ""} } from "@gentlemans-stack/auth";`;
	const authParamField = usesIam ? "\n\tauthProvider: AuthProvider<RequestContext, unknown>;" : "";
	const authDestructure = usesIam ? "authProvider, " : "";
	// A service without procedures has nothing to fail a sign-in on, so the callback is left out of its coverage.
	const ignore = hasExamples ? "" : "/* v8 ignore next */ ";
	const failureOption = usesOtel ? `, { ${ignore}onFailure: () => authFailures.add(1) }` : "";
	const authenticateLine = usesIam
		? `createAuthenticateMiddleware<RequestContext, unknown>(authProvider${failureOption})`
		: `createAuthenticateMiddleware<RequestContext>(createDevAuthProvider()${failureOption})`;

	const idempotency = getIdempotencyCode(usesMongoDb, ignore);
	const router = getRouterCode({ examples, usesMongoDb, usesOtel });

	const stackImports = [
		hasExamples || usesMongoDb ? 'import { AppError } from "@gentlemans-stack/app-errors";\n' : "",
		domainImports,
		contractImports,
		`${authImport}\n`,
		'import type { CacheStore } from "@gentlemans-stack/cache/cache-store";\n',
		idempotency.imports,
		usesOtel
			? 'import { createMetrics } from "@gentlemans-stack/observability";\nimport { createSpanMiddleware } from "@gentlemans-stack/observability/orpc-middleware";\n'
			: "",
	].join("");

	return `${stackImports}import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import type { RequestContext } from "@gentlemans-stack/server-setup/context";
import { type GetHealthData, serviceServerApp } from "@gentlemans-stack/server-setup/service-server";
import { implement } from "@orpc/server";
${idempotency.mongooseImport}import { serviceOpenApiSchemas } from "./openapi-schemas";${domainsType}${idempotency.type}

type Create${className}AppParams = {${authParamField}
	cache: CacheStore;${usesIam ? "\n\t/** Browser origins allowed to call `/rpc` and `/api` with cookies. */\n\tcorsOrigins: readonly string[];" : ""}${domainsParamField}
	getHealthData: GetHealthData | undefined;${idempotency.paramField}
	rateLimiter: RateLimiter;
	serviceName: string;
	serviceVersion: string;
};

export const create${className}App = ({ ${authDestructure}cache, ${usesIam ? "corsOrigins, " : ""}${domainsDestructure}getHealthData, ${idempotency.destructure}rateLimiter, serviceName, serviceVersion }: Create${className}AppParams) => {
${usesOtel ? "\tconst { authFailures } = createMetrics();\n\t// Prometheus cannot see a series' first value as an increase, so start at zero.\n\tauthFailures.add(0);\n" : ""}	const authenticate = ${authenticateLine};
${idempotency.middleware}${router}

	return {
		...serviceServerApp(router, {
			cache,
			commonSchemas: serviceOpenApiSchemas,${usesIam ? "\n\t\t\tcorsOrigins," : ""}
			getHealthData,
			includeBearerAuth: true,
			rateLimiter,
			serviceName,
			serviceVersion,
		}),${domainsReturnField}
	};
};
`;
};

const createMain = ({ className, domains, projectName, usesIam, usesMongoDb, usesOtel }) => {
	const hasDomains = domains.length > 0;
	const mongoImport = usesMongoDb
		? 'import { createMongoIdempotencyStore } from "@gentlemans-stack/idempotency/mongo-idempotency-store";\nimport { createMongoDBConnector } from "@gentlemans-stack/mongodb-connector";\nimport { createRunInTransaction } from "@gentlemans-stack/mongodb-connector/transaction";\n'
		: "";
	const domainImports = domains
		.map(
			({ className: domainClassName, packageName }) =>
				`import { create${domainClassName}DomainRepository } from "${packageName}";\n`
		)
		.join("");
	const mongoSetup = usesMongoDb
		? `
	const mongodbConnector = createMongoDBConnector(topLogger, {
		name: "${projectName}-mongodb",
		options: {
			autoIndex: true,
			dbName: config.mongoDbName,
			maxPoolSize: 10,
			minPoolSize: 1,
			serverSelectionTimeoutMS: 5000,
		},
		uri: config.mongoUri,
	});
	const { healthCheck, name: mongoDbName } = await mongodbConnector.connect();`
		: "";
	const domainsSetup = hasDomains
		? `\n\tconst domains = {\n${domains
				.map(
					({ className: domainClassName, propertyName }) =>
						`\t\t${propertyName}: create${domainClassName}DomainRepository(mongodbConnector.getConnection(), topLogger),`
				)
				.join("\n")}\n\t};`
		: "";
	const rateLimitImports = usesMongoDb
		? 'import { createMongoRateLimitProvider, ensureRateLimitIndexes } from "@gentlemans-stack/mongodb-connector/mongo-rate-limit-provider";\nimport { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";\n'
		: 'import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";\nimport { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";\n';
	// Mongo shares limits across instances; without a database each instance counts on its own.
	const rateLimitSetup = usesMongoDb
		? "\n\tawait ensureRateLimitIndexes(mongodbConnector.getConnection());\n\tconst rateLimiter = createRateLimiter(createMongoRateLimitProvider(mongodbConnector.getConnection()));"
		: "\n\tconst rateLimiter = createRateLimiter(createMemoryRateLimitProvider());";
	const healthData = usesMongoDb ? "() => ({ [mongoDbName]: healthCheck() })" : "undefined";
	const shutdown = usesMongoDb ? "await mongodbConnector.disconnect();" : "";
	const domainsArg = hasDomains ? "\n\t\tdomains," : "";
	// In MongoDB, so a saved answer commits with the write it answers for.
	const idempotencyArg = usesMongoDb
		? "\n\t\tidempotency: {\n\t\t\trunInTransaction: createRunInTransaction(mongodbConnector.getConnection()),\n\t\t\tstore: createMongoIdempotencyStore(mongodbConnector.getConnection()),\n\t\t\tttlMs: config.idempotencyTtlMs,\n\t\t},"
		: "";
	const logPlugins = usesOtel
		? "\n\t\t// Ships logs to the Collector with the active trace id.\n\t\tplugins: [createObservabilityLogPlugin()].filter((plugin) => plugin !== undefined),"
		: "";

	const authImport = usesIam ? 'import { createIamSessionAuthProvider } from "@gentlemans-stack/auth-iam";\n' : "";
	const authSetup = usesIam
		? `
	// Caller identity comes from IAM's session endpoint. A slow IAM must not hang a request, so the call is time-limited.
	const authProvider = createIamSessionAuthProvider({
		cacheTtlMs: config.iam.sessionCacheTtlMs,
		fetch: (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(config.iam.timeoutMs) }),
		getSessionUrl: () => \`\${config.iam.url}/api/auth/get-session\`,
	});`
		: "";
	const authArg = usesIam ? "\n\t\tauthProvider," : "";

	return `${authImport}import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
${mongoImport}${domainImports}${usesOtel ? 'import { createObservabilityLogPlugin } from "@gentlemans-stack/observability/log-drain";\n' : ""}${rateLimitImports}import { exceptions } from "@gentlemans-stack/server-setup/exceptions";
import { gracefulShutdown } from "@gentlemans-stack/server-setup/graceful-shutdown";
import { serve } from "@hono/node-server";
import { initLogger, log as topLogger } from "evlog";
import { create${className}App } from "./lib/create-app";
import { load${className}Config } from "./lib/config";

const start${className} = ${usesMongoDb ? "async " : ""}() => {
	const config = load${className}Config();
	exceptions(topLogger, process);
	initLogger({
		env: { service: config.service.name, version: config.service.version },
		minLevel: config.logLevel,${logPlugins}
		pretty: config.isDevelopment,
	});${mongoSetup}${domainsSetup}${rateLimitSetup}
	// Per-instance memory cache; switch to createRedisCacheProvider when instances must share it.
	const cache = createCacheStore(createMemoryCacheProvider());${authSetup}

	const { fetch: appFetch, mainRoutes } = create${className}App({${authArg}
		cache,${usesIam ? "\n\t\tcorsOrigins: config.trustedOrigins," : ""}${domainsArg}
		getHealthData: ${healthData},${idempotencyArg}
		rateLimiter,
		serviceName: config.service.name,
		serviceVersion: config.service.version,
	});
	const httpServer = serve({ fetch: appFetch, hostname: config.server.host, port: config.server.port }, (info) => {
		const { address, port } = info;
		topLogger.info({
			address,
			localHostRoutes: mainRoutes.map((route) => \`http://localhost:\${port}\${route}\`),
			port,
			routes: mainRoutes.map((route) => \`\${config.server.address}\${route}\`),
		});
	});

	gracefulShutdown(httpServer, topLogger, ${usesMongoDb ? "async " : ""}() => {
		${shutdown}
		topLogger.info({ message: "Disconnecting from ${projectName} and shutting down gracefully." });
	});
};

${usesMongoDb ? `start${className}()` : `Promise.resolve().then(start${className})`}.catch((error: unknown) => {
	topLogger.error({
		error: error instanceof Error ? error.message : String(error),
		message: "${projectName} startup failed.",
	});
	process.exit(1);
});
`;
};

const createMigrate = (projectName) => `import { parseArgs } from "node:util";
import { type Migration, migrateDatabase } from "@gentlemans-stack/mongodb-connector/migrations";
import { initLogger, log as topLogger } from "evlog";
import { loadMigrationConfig } from "./lib/config";

// The changes to stored records, oldest first. Add new ones at the end; never change or remove one that has run. Each must be
// safe to run again: a crash repeats the step it interrupted.
const migrations: Migration[] = [];

// Its own deploy step (\`dist/migrate.js\`), run before the new version takes traffic. The service never runs it.
const migrate = async () => {
	// Strict: a mistyped \`--dry-run\` fails instead of changing data.
	const { values } = parseArgs({ options: { "dry-run": { default: false, type: "boolean" } } });
	const config = loadMigrationConfig();
	initLogger({
		env: { service: config.service.name, version: config.service.version },
		minLevel: config.logLevel,
		pretty: config.isDevelopment,
	});
	await migrateDatabase({
		databaseName: config.mongoDbName,
		dryRun: values["dry-run"],
		logger: topLogger,
		migrations,
		// Names this list's lock and records in the database: never change it.
		scope: "${projectName}",
		uri: config.mongoUri,
	});
};

migrate().catch((error: unknown) => {
	topLogger.error({ error: error instanceof Error ? error.message : String(error), message: "${projectName} migration failed." });
	process.exitCode = 1;
});
`;

const createCloudRunConfig = ({
	cloudRunDocs,
	envPrefix,
	usesIam,
	usesMongoDb,
	usesOtel,
}) => `# Sourced by ${cloudRunDocs.script}; non-secret values only (see ${cloudRunDocs.readme}).
# The port the app listens on: the default of ${envPrefix}_API_PORT in its config.
SERVICE_PORT=33003
# The generated app authenticates with createDevAuthProvider(); swap in a real provider before allowing public traffic.
SERVICE_ALLOW_UNAUTHENTICATED=false
# Replace ${envPrefix}_API_ADDRESS with the service's public URL once it is known.
SERVICE_ENV_VARS=("NODE_ENV=production" "LOG_LEVEL=info" "${envPrefix}_API_ADDRESS=https://REPLACE_WITH_SERVICE_URL"${usesIam ? ` "${envPrefix}_IAM_URL=https://REPLACE_WITH_IAM_URL" "${envPrefix}_TRUSTED_ORIGINS=https://REPLACE_WITH_WEB_APP_URL"` : ""})
${
	usesOtel
		? "# Telemetry stays off until a Collector is reachable: add OTEL_EXPORTER_OTLP_ENDPOINT=<collector url> to SERVICE_ENV_VARS.\n"
		: ""
}${
	usesMongoDb
		? `# Runs migrate.js from the new image before the new revision takes traffic.
SERVICE_MIGRATE=true
SERVICE_SECRET_REFS=("MONGO_URI=MONGO_URI:latest")
SERVICE_ENV_SECRET_VALUES=("MONGO_URI|MONGO_URI")`
		: "SERVICE_SECRET_REFS=()\nSERVICE_ENV_SECRET_VALUES=()"
}
`;

const createInstrument = (
	projectName
) => `// Second esbuild entry (\`dist/instrument.js\`): loaded with \`node --require ./instrument.js main.js\`, before any app code.
import { runInstrumentation } from "@gentlemans-stack/observability/instrument";

runInstrumentation({ serviceName: "${projectName}" });
`;

const createOpenApiSchemas = () => `import { appErrorOpenApiCommonSchemas } from "@gentlemans-stack/contract-kit/errors";

export const serviceOpenApiSchemas = {
	...appErrorOpenApiCommonSchemas,
};
`;

const createAppSpec = ({ className, domains, examples, projectName, usesIam, usesMongoDb }) => {
	const hasDomains = domains.length > 0;
	const hasExamples = examples.length > 0;
	const importLine = hasDomains
		? `import { create${className}App, type ${className}Domains } from "../src/lib/create-app";`
		: `import { create${className}App } from "../src/lib/create-app";`;
	const emptyDomains = hasDomains ? `\n\t\tdomains: {} as ${className}Domains,` : "";
	const domainsArg = hasExamples ? `\n\t\tdomains: domains as unknown as ${className}Domains,` : emptyDomains;

	const authImport = usesIam ? 'import { createDevAuthProvider } from "@gentlemans-stack/auth";\n' : "";
	const authArg = usesIam ? "\n\t\tauthProvider: createDevAuthProvider()," : "";
	const storeImport = usesMongoDb
		? 'import { createMemoryIdempotencyStore } from "@gentlemans-stack/idempotency/memory-idempotency-store";\n'
		: "";
	const idempotencyArg = usesMongoDb ? "\n\t\tidempotency: { store: createMemoryIdempotencyStore(), ttlMs: 60_000 }," : "";
	const doubles = hasExamples ? `${createDoubles(examples)}\n` : "";
	const send = hasExamples ? `\n${createSendHelper()}` : "";

	return `import { describe, expect, it${hasExamples ? ", vi" : ""} } from "vitest";
${authImport}import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
${storeImport}import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
${importLine}

${doubles}const createApp = (${hasExamples ? "domains = createDomains()" : ""}) =>
	create${className}App({${authArg}
		cache: createCacheStore(createMemoryCacheProvider()),${usesIam ? `\n\t\tcorsOrigins: ["http://localhost:4200"],` : ""}${domainsArg}
		getHealthData: undefined,${idempotencyArg}
		rateLimiter: createRateLimiter(createMemoryRateLimitProvider()),
		serviceName: "${projectName}",
		serviceVersion: "0.0.1",
	});
${send}
describe("${projectName} HTTP service", () => {
	it("serves service metadata from the health route", async () => {
		const app = createApp();
		const response = await app.fetch(new Request("http://localhost/"));

		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			service: { name: "${projectName}", version: "0.0.1" },
			status: "ok",
		});
	});

	it("serves an OpenAPI document ${hasExamples ? "with the example's endpoints" : "without product endpoints"}", async () => {
		const app = createApp();
		const response = await app.fetch(new Request("http://localhost/openapi.json"));
		const spec = (await response.json()) as { paths?: Record<string, unknown> };

		expect(response.status).toBe(200);
		${hasExamples ? `expect(Object.keys(spec.paths ?? {}).sort()).toEqual([${listPaths(examples)}]);` : "expect(spec.paths ?? {}).toEqual({});"}
	});
${usesIam ? createCorsTest() : ""}${examples.map(createExampleTests).join("")}});
`;
};

const createCorsTest = () => `
	it("lets only the web app call with cookies", async () => {
		const preflight = (origin: string) =>
			createApp().fetch(
				new Request("http://localhost/rpc/any", {
					headers: { "access-control-request-method": "POST", origin },
					method: "OPTIONS",
				})
			);
		const allowed = await preflight("http://localhost:4200");

		expect(allowed.headers.get("access-control-allow-origin")).toBe("http://localhost:4200");
		expect(allowed.headers.get("access-control-allow-credentials")).toBe("true");
		expect((await preflight("http://other.example")).headers.get("access-control-allow-origin")).toBeNull();
	});
`;

const createVitestConfig = (projectName, uncovered) => `import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/services/${projectName}",
	root: import.meta.dirname,
	test: {
		coverage: {
			enabled: true,
			exclude: ["**/*.d.ts", "**/*.spec.*", "vite.config.mts", ${uncovered}"src/main.ts", "src/lib/config/**"],
			include: ["src/**/*.ts"],
			provider: "v8" as const,
			reporter: ["text-summary"],
			thresholds: { branches: 80, functions: 80, lines: 80, statements: 80 },
		},
		environment: "node",
		globals: true,
		include: ["{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}", "__tests__/**/*.spec.ts"],
		name: "${projectName}",
		reporters: ["default"],
		watch: false,
	},
}));
`;

const getContractWiring = (contracts, hasExamples) => {
	const imports = contracts
		.map(({ contractName, packageName }) => `\`import { ${contractName} } from "${packageName}";\``)
		.join(", ");
	const fields = contracts.map(({ contractName, propertyName }) => `${propertyName}: ${contractName}`).join(", ");
	return `No handlers were written for ${contracts.map(({ propertyName }) => propertyName).join(", ")}: the generator writes them only when a contract and a domain of the same name both still carry \`Generated example\`. Add ${imports} and ${hasExamples ? `add \`${fields}\` to \`implement(...)\`` : `replace \`implement({})\` with \`implement({ ${fields} })\``}. The router then needs a handler for every procedure, and the OpenAPI test needs updating.`;
};

const getFirstStep = (contracts, examples) => {
	const unwired = contracts.filter((contract) => !examples.some(({ fileName }) => fileName === contract.fileName));
	if (unwired.length > 0) {
		return `${getContractWiring(unwired, examples.length > 0)} Implement their procedures`;
	}
	return examples.length > 0
		? "Replace the example's fields in its contract and domain, keeping `version`, then add the other procedures"
		: "Generate a contract under `contracts/<name>-contracts`, add it with the generator's `--contracts` option, and implement its procedures";
};

const createReadme = ({
	className,
	cloudRunDocs,
	observabilityDocs,
	scope,
	todoServiceNote,
	contracts,
	domains,
	envPrefix,
	examples,
	projectName,
	usesCloudRun,
	usesAuthFirebase,
	usesIam,
	usesMongoDb,
	usesOtel,
}) => {
	const procedures =
		examples.length > 0
			? `\`create\`, \`get\` and \`update\` of ${examples.map(({ fileName }) => fileName).join(", ")}, for the caller's own records`
			: "no product procedures yet";
	const domainsNote =
		domains.length > 0
			? ` the ${domains.map(({ propertyName }) => propertyName).join(", ")} domain repositor${domains.length > 1 ? "ies" : "y"}, but`
			: "";

	return `# ${scope}/${projectName}

Generated Hono/oRPC service shell. It includes health, Scalar docs, OpenAPI, RPC, and REST transports, ${usesIam ? "an authenticate middleware backed by IAM's session endpoint (`createIamSessionAuthProvider`)," : "a `DevAuthProvider`-backed authenticate middleware,"} and${domainsNote} ${procedures}.

## API

- \`create${className}App\`: builds the service app; \`load${className}Config\`: reads its config.
- \`serviceOpenApiSchemas\`: schemas merged into the OpenAPI document.

${
	usesMongoDb
		? "## Edits and repeats\n\n`create` and `update` accept an `Idempotency-Key` header: a repeat gets the first answer, saved with the write in one\ntransaction, so MongoDB must be a replica set. Pass `context.dbSession` to every read and write of a handler. An `update`\nsends the `version` it read; an old one is refused with cause `version_outdated`.\n\n"
		: ""
}## Configuration

Add these values to the repository root \`.env\`:

${usesMongoDb ? "- `MONGO_URI` — MongoDB connection URI, shared by every service.\n" : ""}- \`${envPrefix}_API_ADDRESS\` — externally advertised service address.
- \`${envPrefix}_API_HOST\` — listener host; defaults to \`0.0.0.0\`.
- \`${envPrefix}_API_PORT\` — listener port; defaults to \`33003\`.
${usesIam ? `- \`${envPrefix}_TRUSTED_ORIGINS\` — web origins allowed to call with cookies, comma separated; defaults to \`http://localhost:4200\`.\n` : ""}${usesMongoDb ? `- \`${envPrefix}_IDEMPOTENCY_TTL_MS\` — how long keys are kept; 30 days, and no less.\n` : ""}- \`LOG_LEVEL\` and \`NODE_ENV\` — shared logging/runtime configuration.
${
	usesOtel
		? "- `OTEL_EXPORTER_OTLP_ENDPOINT` (optional) — Collector URL, for example `http://localhost:4318`; `OTEL_SDK_DISABLED=true` turns telemetry off (see " +
			observabilityDocs +
			").\n"
		: ""
}
## Complete the service

1. ${getFirstStep(contracts, examples)} in \`src/lib/create-app.ts\` and, if needed, generate a domain in \`domains/<name>-domain\`.
2. Type every handler from its contract in \`src/lib/create-app.ts\`, using \`requireRole(...)\` from \`@gentlemans-stack/auth\` where a procedure needs authorization.
3. Register only this service's shared OpenAPI schemas in \`src/lib/openapi-schemas.ts\`.
${usesIam ? `4. Callers sign in at IAM and reach this service with the same session cookie or bearer token; point \`${envPrefix}_IAM_URL\` at it. A workspace-scoped procedure also needs \`createRequireIntent\` from \`@gentlemans-stack/auth-iam\` with a \`resolveRole\`${todoServiceNote}.` : "4. Swap `createDevAuthProvider()` for `createJwtAuthProvider(...)` in `src/lib/create-app.ts` once real authentication is needed."}

## Commands

- \`pnpm nx serve ${projectName}\` — run locally.
- \`pnpm nx test ${projectName}\` — run service tests.
- \`pnpm nx typecheck ${projectName}\` — type-check the service and dependencies.
- \`pnpm nx build ${projectName}\` — create the deployable bundle.
${
	usesMongoDb
		? `- \`pnpm nx run ${projectName}:migrate\` — run the migrations in \`src/migrate.ts\` that the database has no record of, before you deploy a version that needs them; \`--dry-run\` only lists them. In the image, start Node with \`migrate.js\`. (\`pnpm nx migrate\` is Nx's own command.)\n`
		: ""
}- \`pnpm nx prune ${projectName}\` — create the deployment manifest and workspace modules.
- \`pnpm nx docker:build ${projectName}\` — build the container image.${
		usesCloudRun
			? `
- \`PROJECT_ID=<project> REGION=<region> REPOSITORY=<registry> pnpm nx deploy ${projectName}\` — build, push and deploy to Cloud Run with \`cloud-run.config.sh\` (add \`--dry-run\` to print the commands; see ${cloudRunDocs.readmePath}). Cloud Run is optional: the image runs on any Docker host, which needs its own deploy settings.`
			: ""
	}${
		usesAuthFirebase
			? `

## Firebase auth

\`@gentlemans-stack/auth-firebase\` is a dependency: swap \`createDevAuthProvider()\` for \`createFirebaseJwksAuthProvider\` (\`@gentlemans-stack/auth-firebase/jwks\`) or \`createFirebaseAdminAuthProvider\` (\`/admin\`, adds revocation checks) in \`src/lib/create-app.ts\`.`
			: ""
	}
`;
};

/** `API_ADDRESS` has no default, so a copy of `.env.example` must hold it for the service to start. */
const addEnvExample = (tree, { envPrefix, projectName }) => {
	if (!tree.exists(".env.example")) {
		return;
	}
	const current = tree.read(".env.example", "utf8");
	if (!current.includes(`${envPrefix}_API_ADDRESS=`)) {
		tree.write(".env.example", `${current.trimEnd()}\n\n# ${projectName}\n${envPrefix}_API_ADDRESS=http://localhost:33003\n`);
	}
};

async function deployableServiceGenerator(tree, options) {
	const projectName = names(options.name).fileName;
	const { className, constantName } = names(projectName);
	const projectRoot = joinPathFragments("services", projectName);
	const usesMongoDb = (options.database ?? "mongodb") === "mongodb";
	const scope = getProjectScope(tree);
	const databaseName = options.databaseName ?? scope.slice(1);
	const envPrefix = options.envPrefix ?? constantName;
	const contracts = resolveContracts(tree, options.contracts);
	const domains = resolveDomains(tree, options.domains);
	const examples = findExamples(tree, { contracts, domains });
	const { usesCloudRun, usesGcp } = resolvePlatformOptions(options);
	// auth-firebase is deleted by init-project for Better Auth projects, so a stack workspace wires it only when it is still
	// there. Any other workspace takes it from npm.
	const isStackWorkspace = findStackFolder(tree, "@gentlemans-stack/server-setup") !== undefined;
	const usesAuthFirebase = usesGcp && (!isStackWorkspace || findStackFolder(tree, "@gentlemans-stack/auth-firebase") !== undefined);
	const usesOtel = (options.observability ?? "otel") === "otel";
	const usesIam = (options.auth ?? "dev") === "iam";

	if (domains.length > 0 && !usesMongoDb) {
		throw new Error("--domains requires --database=mongodb.");
	}
	assertProjectRootAvailable(tree, projectRoot);

	getBuildPolicy(tree);
	ensureWorkspaceRoot(tree, "services");

	await applicationGenerator(tree, {
		bundler: "esbuild",
		directory: projectRoot,
		docker: false,
		e2eTestRunner: "none",
		framework: "none",
		linter: "none",
		name: projectName,
		skipFormat: true,
		unitTestRunner: "none",
		useProjectJson: false,
	});

	const commands = getScriptCommands(tree, projectName);
	// Built beside main.js: instrument.js is loaded with `--require` before any app code, and migrate.js is its own deploy step.
	const extraEntries = [usesOtel && "instrument", usesMongoDb && "migrate"].filter(Boolean);
	const extraEntryPoints = extraEntries.map((entry) => `${projectRoot}/src/${entry}.ts`);
	const stackPackages = getStackPackages(usesMongoDb, usesAuthFirebase, usesIam, usesOtel);
	const hasCloudRunScripts = tree.exists(CLOUD_RUN_SCRIPT);
	const { cloudRunDocs, observabilityDocs, todoServiceNote } = getReadmeLinks(tree);

	updateJson(tree, `${projectRoot}/package.json`, (packageJson) => ({
		...packageJson,
		dependencies: getDependencies(tree, stackPackages, { contracts, domains, usesMongoDb, usesOtel }),
		devDependencies: { ...packageJson.devDependencies, vitest: "catalog:" },
		name: `${scope}/${projectName}`,
		nx: {
			name: projectName,
			targets: getTargets({ commands, extraEntryPoints, projectName, projectRoot, usesCloudRun, usesMongoDb, usesOtel }),
		},
	}));
	updateJson(tree, `${projectRoot}/tsconfig.app.json`, (tsConfig) => ({
		...tsConfig,
		references: getTypeScriptReferences(tree, stackPackages, { contracts, domains }),
	}));
	updateJson(tree, `${projectRoot}/tsconfig.json`, (tsConfig) => ({
		...tsConfig,
		references: [
			...(tsConfig.references ?? []).filter(({ path }) => path !== "./tsconfig.spec.json"),
			{ path: "./tsconfig.spec.json" },
		],
	}));

	tree.write(`${projectRoot}/src/lib/config/index.ts`, createConfig({ className, databaseName, envPrefix, usesIam, usesMongoDb }));
	tree.write(`${projectRoot}/src/lib/create-app.ts`, createApp({ className, domains, examples, usesIam, usesMongoDb, usesOtel }));
	tree.write(`${projectRoot}/src/lib/openapi-schemas.ts`, createOpenApiSchemas());
	if (usesOtel) {
		tree.write(`${projectRoot}/src/instrument.ts`, createInstrument(projectName));
	}
	if (usesMongoDb) {
		tree.write(`${projectRoot}/src/migrate.ts`, createMigrate(projectName));
	}
	tree.write(`${projectRoot}/src/main.ts`, createMain({ className, domains, projectName, usesIam, usesMongoDb, usesOtel }));
	tree.write(
		`${projectRoot}/__tests__/app.spec.ts`,
		createAppSpec({ className, domains, examples, projectName, usesIam, usesMongoDb })
	);
	tree.write(
		`${projectRoot}/vitest.config.mts`,
		createVitestConfig(projectName, extraEntries.map((entry) => `"src/${entry}.ts", `).join(""))
	);
	writeJson(
		tree,
		`${projectRoot}/tsconfig.spec.json`,
		createVitestSpecTsConfig({
			include: [
				"__tests__/**/*.spec.ts",
				"vite.config.ts",
				"vite.config.mts",
				"vitest.config.ts",
				"vitest.config.mts",
				"src/**/*.ts",
				"src/**/*.test.ts",
				"src/**/*.spec.ts",
				"src/**/*.test.tsx",
				"src/**/*.spec.tsx",
				"src/**/*.test.js",
				"src/**/*.spec.js",
				"src/**/*.test.jsx",
				"src/**/*.spec.jsx",
				"src/**/*.d.ts",
			],
		})
	);
	tree.write(`${projectRoot}/.dockerignore`, "**/node_modules\n.env\n");
	tree.write(
		`${projectRoot}/Dockerfile`,
		[
			"# syntax=docker/dockerfile:1",
			"",
			"FROM docker.io/node:26-alpine AS dependencies",
			"",
			"# Node 26 no longer ships corepack, so pnpm comes from npm; keep the version in line with the repo's pnpm.",
			"ARG PNPM_VERSION=12.30.1",
			"RUN npm install --global pnpm@$PNPM_VERSION",
			"",
			"WORKDIR /app",
			"",
			"COPY dist .",
			"",
			"# The pruned lockfile still lists devDependencies, so package.json must keep them too for --frozen-lockfile to match;",
			"# --prod then skips installing them.",
			"# evlog and better-auth list web frameworks as peer dependencies, so the lockfile pulls them in; no service imports them.",
			"RUN CI=true pnpm install --frozen-lockfile --prod \\",
			"  && rm -rf node_modules/.pnpm/next@* node_modules/.pnpm/@next+* node_modules/.pnpm/nitro@* node_modules/.pnpm/playwright*",
			"",
			"FROM docker.io/node:26-alpine AS runner",
			"",
			"WORKDIR /app",
			"",
			"COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules",
			"COPY --from=dependencies --chown=node:node /app/main.js ./main.js",
			...extraEntries.map((entry) => `COPY --from=dependencies --chown=node:node /app/${entry}.js ./${entry}.js`),
			"COPY --from=dependencies --chown=node:node /app/package.json ./package.json",
			"",
			"USER node",
			"",
			usesOtel ? 'CMD [ "node", "--require", "./instrument.js", "main.js" ]' : 'CMD [ "node", "main.js" ]',
			"",
		].join("\n")
	);
	tree.write(
		`${projectRoot}/pnpm-workspace.yaml`,
		["packages:", '  - "."', `  - "workspace_modules/${scope}/*"`, getBuildPolicy(tree)].join("\n")
	);
	if (usesCloudRun) {
		tree.write(
			`${projectRoot}/cloud-run.config.sh`,
			createCloudRunConfig({ cloudRunDocs, envPrefix, usesIam, usesMongoDb, usesOtel })
		);
	}
	tree.write(
		`${projectRoot}/README.md`,
		createReadme({
			className,
			cloudRunDocs,
			observabilityDocs,
			scope,
			todoServiceNote,
			contracts,
			domains,
			envPrefix,
			examples,
			projectName,
			usesCloudRun,
			usesAuthFirebase,
			usesIam,
			usesMongoDb,
			usesOtel,
		})
	);

	addEnvExample(tree, { envPrefix, projectName });

	ensureCatalogFor(tree, `${projectRoot}/package.json`);
	addRootDevDependencies(tree, [
		"@nx/esbuild",
		"@vitest/coverage-v8",
		"esbuild",
		"vitest",
		...(tree.exists(DOCKER_SCRIPT) ? [] : ["@gentlemans-stack/scripts"]),
		...(usesCloudRun && !hasCloudRunScripts ? ["@gentlemans-stack/cloud-run"] : []),
	]);

	await formatFiles(tree);
	return formatWithBiome(tree);
}

module.exports = { deployableServiceGenerator };

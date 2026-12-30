const assert = require("node:assert/strict");
const DEFERRED_START = /Promise\.resolve\(\)\s*\.then\(startWebhooksApi\)\s*\.catch\(/u;
const EMPTY_IMPLEMENT = /implement\(\{\}\)\s*\.\$context/u;
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const { seedStackWorkspace } = require("../shared/stack-workspace.test-helper");
const { contractGenerator } = require("../contract/generator");
const { domainGenerator } = require("../domain/generator");
const { deployableServiceGenerator } = require("./generator");

const RUN_INSTRUMENTATION = /runInstrumentation\(\{ serviceName: ["']notifications-api["'] \}\)/u;
const SERVICE_SERVER_RATE_LIMITER_OPTION = /serviceServerApp\(router, \{[\s\S]*rateLimiter,/u;

const DEV_AUTH_PROVIDER = /createDevAuthProvider\(\)/u;
const AUTH_PROVIDER_PARAM = /authProvider: AuthProvider<RequestContext, unknown>/u;
const AUTHENTICATE_WITH_PROVIDER =
	/createAuthenticateMiddleware<RequestContext, unknown>\(\s*authProvider,\s*\{\s*(?:\/\* v8 ignore next \*\/\s*)?onFailure/u;
const IAM_PROVIDER_CALL = /createIamSessionAuthProvider\(\{/u;
const GET_SESSION_PATH = /\/api\/auth\/get-session/u;
const IAM_URL_ENV = /NOTIFICATIONS_API_IAM_URL/u;
const IAM_TIMEOUT_ENV = /NOTIFICATIONS_API_IAM_TIMEOUT_MS/u;
const SPEC_DEV_PROVIDER = /authProvider: createDevAuthProvider\(\)/u;

const createWorkspaceTree = () => {
	const tree = createTreeWithEmptyWorkspace();
	tree.write("pnpm-workspace.yaml", 'packages:\n  - "tools/*"\nallowBuilds:\n  protobufjs: true\n');
	tree.write("tsconfig.json", '{"extends":"./tsconfig.base.json","files":[],"references":[]}\n');
	seedStackWorkspace(tree);
	return tree;
};

const addExistingDomain = (tree, domainName) => {
	tree.write(
		`domains/${domainName}-domain/package.json`,
		`${JSON.stringify({ name: `@gentlemans-stack/${domainName}-domain`, nx: { name: `${domainName}-domain` } }, null, 2)}\n`
	);
};

const addExistingContract = (tree, contractName) => {
	tree.write(
		`contracts/${contractName}-contracts/package.json`,
		`${JSON.stringify({ name: `@gentlemans-stack/${contractName}-contracts`, nx: { name: `${contractName}-contracts` } }, null, 2)}\n`
	);
};

const readJson = (tree, path) => JSON.parse(tree.read(path, "utf8"));

const generateService = async (overrides = {}, { authFirebase = true } = {}) => {
	const tree = createWorkspaceTree();
	if (authFirebase) {
		tree.write(
			"platforms/gcp/auth-firebase/package.json",
			`${JSON.stringify({ name: "@gentlemans-stack/auth-firebase" }, null, 2)}\n`
		);
	}
	await deployableServiceGenerator(tree, {
		database: "mongodb",
		name: "notifications-api",
		...overrides,
	});
	return tree;
};

const generateExampleService = async (overrides = {}, edit = () => undefined) => {
	const tree = createWorkspaceTree();
	await contractGenerator(tree, { name: "invoice" });
	await domainGenerator(tree, { name: "invoice" });
	edit(tree);
	await deployableServiceGenerator(tree, { contracts: ["invoice"], domains: ["invoice"], name: "billing-api", ...overrides });
	return (path) => tree.read(`services/billing-api/${path}`, "utf8");
};

const BARE_TEST_CALL = /\btest\(/u;

describe("deployableServiceGenerator", () => {
	it("writes handlers with a version and keys for a contract and a domain that are still the example", async () => {
		const read = await generateExampleService();
		const createApp = read("src/lib/create-app.ts");

		assert.ok(createApp.includes("procedures.invoice.create.handler"));
		assert.ok(createApp.includes("procedures.invoice.get.handler"));
		assert.ok(createApp.includes("procedures.invoice.update.handler"));
		assert.ok(createApp.includes("version: input.version"));
		assert.ok(createApp.includes("session: context.dbSession"));
		assert.ok(createApp.includes("createIdempotencyMiddleware"));
		assert.ok(read("src/main.ts").includes("createRunInTransaction(mongodbConnector.getConnection())"));
		assert.ok(read("src/main.ts").includes("createMongoIdempotencyStore(mongodbConnector.getConnection())"));
		assert.ok(read("src/lib/config/index.ts").includes(".min(MIN_IDEMPOTENCY_TTL_MS)"));
		assert.ok(read("src/lib/config/index.ts").includes("BILLING_API_IDEMPOTENCY_TTL_MS"));
		assert.ok(read("package.json").includes("@gentlemans-stack/idempotency"));
		assert.ok(read("tsconfig.app.json").includes("libs/idempotency/"));
		assert.ok(read("__tests__/app.spec.ts").includes("repeated with its key"));
		assert.ok(read("README.md").includes("BILLING_API_IDEMPOTENCY_TTL_MS"));
		assert.ok(!read("README.md").includes("No handlers were written"));
	});

	it("writes no handlers once the example's marker is gone, and says what to add", async () => {
		const read = await generateExampleService({}, (tree) => {
			const path = "domains/invoice-domain/src/invoice.repository.ts";
			tree.write(path, tree.read(path, "utf8").replace("// Generated example\n", ""));
		});

		assert.ok(!read("src/lib/create-app.ts").includes(".handler("));
		assert.ok(read("src/lib/create-app.ts").includes("createIdempotencyMiddleware"));
		assert.ok(read("README.md").includes("No handlers were written for invoice"));
	});

	it("has neither a version nor keys without a database", async () => {
		const tree = createWorkspaceTree();
		await deployableServiceGenerator(tree, { database: "none", name: "worker-api" });
		const read = (path) => tree.read(`services/worker-api/${path}`, "utf8");

		for (const path of ["package.json", "src/main.ts", "src/lib/create-app.ts", "src/lib/config/index.ts"]) {
			assert.ok(!read(path).toLowerCase().includes("idempotency"), path);
		}
	});

	it("adds the IAM auth package only with --auth=iam, and counts auth failures only with telemetry", async () => {
		const read = (tree, path) => tree.read(`services/notifications-api/${path}`, "utf8");
		const iam = await generateService({ auth: "iam" });
		const plain = await generateService({ observability: "none" });

		assert.ok(read(iam, "package.json").includes("@gentlemans-stack/auth-iam"));
		assert.ok(read(iam, "tsconfig.app.json").includes("libs/auth-iam/"));
		assert.ok(read(iam, "src/main.ts").includes("createIamSessionAuthProvider } from '@gentlemans-stack/auth-iam'"));
		assert.ok(read(iam, "src/lib/create-app.ts").includes("onFailure: () => authFailures.add(1)"));
		assert.ok(!read(plain, "package.json").includes("auth-iam"));
		assert.ok(!read(plain, "tsconfig.app.json").includes("auth-iam"));
		assert.ok(!read(plain, "src/lib/create-app.ts").includes("authFailures"));
	});

	it("creates a runnable MongoDB service using workspace conventions", async () => {
		const tree = await generateService();
		const packageJson = readJson(tree, "services/notifications-api/package.json");
		const appTsConfig = readJson(tree, "services/notifications-api/tsconfig.app.json");
		const main = tree.read("services/notifications-api/src/main.ts", "utf8");
		const createApp = tree.read("services/notifications-api/src/lib/create-app.ts", "utf8");
		const config = tree.read("services/notifications-api/src/lib/config/index.ts", "utf8");

		assert.equal(packageJson.name, "@gentlemans-stack/notifications-api");
		assert.equal(packageJson.dependencies["@gentlemans-stack/mongodb-connector"], "workspace:*");
		assert.equal(packageJson.dependencies["@gentlemans-stack/auth"], "workspace:*");
		assert.equal(packageJson.dependencies["@gentlemans-stack/contract-kit"], "workspace:*");
		assert.equal(packageJson.dependencies["@gentlemans-stack/global-types"], undefined);
		assert.equal(packageJson.dependencies["@gentlemans-stack/auth-firebase"], undefined);
		assert.equal(packageJson.nx.targets.deploy, undefined);
		assert.equal(packageJson.dependencies.mongoose, "catalog:");
		assert.ok(appTsConfig.references.some(({ path }) => path === "../../connectors/mongodb-connector/tsconfig.lib.json"));
		assert.ok(main.includes("createMongoDBConnector"));
		assert.ok(main.includes("@gentlemans-stack/mongodb-connector"));
		assert.ok(main.includes("dbName: config.mongoDbName"));
		assert.ok(config.includes("MONGO_URI"));
		assert.ok(config.includes("numberTransformSchema"));
		assert.ok(config.includes("@gentlemans-stack/configuration"));
		assert.ok(config.includes("default('gentlemans-stack').describe('MONGO_DB_NAME')"));
		assert.ok(!config.includes("global-types"));
		assert.ok(createApp.includes("createDevAuthProvider"));
		assert.ok(createApp.includes("createAuthenticateMiddleware"));
		assert.equal(packageJson.dependencies["@gentlemans-stack/rate-limit"], "workspace:*");
		assert.ok(createApp.includes("rateLimiter: RateLimiter;"));
		assert.match(createApp, SERVICE_SERVER_RATE_LIMITER_OPTION);
		assert.ok(main.includes("createMongoRateLimitProvider("));
		assert.ok(main.includes("ensureRateLimitIndexes(mongodbConnector.getConnection())"));
		assert.ok(!createApp.includes("Domains"));
		assert.ok(tree.exists("services/notifications-api/__tests__/app.spec.ts"));
		assert.ok(!tree.exists("services/notifications-api/cloud-run.config.sh"));
		assert.ok(tree.read("services/notifications-api/pnpm-workspace.yaml", "utf8").includes("protobufjs: true"));
	});

	it("gives a service with a database its own migration step, and one without none", async () => {
		const tree = await generateService();
		const root = "services/notifications-api";
		const { migrate } = readJson(tree, `${root}/package.json`).nx.targets;

		assert.deepEqual(migrate, { command: `node ${root}/dist/migrate.js`, dependsOn: ["build"] });
		assert.ok(tree.read(`${root}/src/migrate.ts`, "utf8").includes("scope: 'notifications-api'"));
		assert.ok(tree.read(`${root}/src/lib/config/index.ts`, "utf8").includes("export const loadMigrationConfig"));
		assert.ok(tree.read(`${root}/Dockerfile`, "utf8").includes("/app/migrate.js ./migrate.js"));
		assert.ok(tree.read(`${root}/vitest.config.mts`, "utf8").includes("src/migrate.ts"));
		assert.ok(tree.read(`${root}/README.md`, "utf8").includes("pnpm nx run notifications-api:migrate"));
		assert.ok(!tree.read(`${root}/src/main.ts`, "utf8").includes("igrat"));

		const plain = await generateService({ database: "none" });
		assert.ok(!plain.exists(`${root}/src/migrate.ts`));
		for (const path of ["package.json", "Dockerfile", "vitest.config.mts", "README.md", "src/lib/config/index.ts"]) {
			assert.ok(!plain.read(`${root}/${path}`, "utf8").includes("igrat"), path);
		}
	});

	it("instruments the service with OpenTelemetry by default", async () => {
		const tree = await generateService({ deploy: "cloud-run", platform: "gcp" });
		const root = "services/notifications-api";
		const packageJson = readJson(tree, `${root}/package.json`);
		const appTsConfig = readJson(tree, `${root}/tsconfig.app.json`);
		const { build, serve } = packageJson.nx.targets;
		const dockerfile = tree.read(`${root}/Dockerfile`, "utf8");

		assert.match(tree.read(`${root}/src/instrument.ts`, "utf8"), RUN_INSTRUMENTATION);
		assert.deepEqual(build.options.additionalEntryPoints, [`${root}/src/instrument.ts`, `${root}/src/migrate.ts`]);
		assert.deepEqual(serve.options.runtimeArgs, ["--require", "./{projectRoot}/dist/instrument.js"]);
		assert.equal(packageJson.dependencies["@gentlemans-stack/observability"], "workspace:*");
		for (const name of ["@opentelemetry/api", "@opentelemetry/sdk-node", "@opentelemetry/instrumentation-http", "@orpc/otel"]) {
			assert.equal(packageJson.dependencies[name], "catalog:", name);
		}
		assert.ok(appTsConfig.references.some(({ path }) => path === "../../libs/observability/tsconfig.lib.json"));
		assert.ok(dockerfile.includes("/app/instrument.js ./instrument.js"));
		assert.ok(dockerfile.includes('CMD [ "node", "--require", "./instrument.js", "main.js" ]'));
		assert.ok(tree.read(`${root}/src/main.ts`, "utf8").includes("createObservabilityLogPlugin()"));
		assert.ok(tree.read(`${root}/src/lib/create-app.ts`, "utf8").includes(".use(createSpanMiddleware())"));
		assert.ok(tree.read(`${root}/README.md`, "utf8").includes("OTEL_EXPORTER_OTLP_ENDPOINT"));
		assert.ok(tree.read(`${root}/cloud-run.config.sh`, "utf8").includes("OTEL_EXPORTER_OTLP_ENDPOINT"));
	});

	it("leaves the service uninstrumented with --observability=none", async () => {
		const tree = await generateService({ deploy: "cloud-run", observability: "none", platform: "gcp" });
		const root = "services/notifications-api";
		const packageJson = readJson(tree, `${root}/package.json`);
		const appTsConfig = readJson(tree, `${root}/tsconfig.app.json`);
		const dockerfile = tree.read(`${root}/Dockerfile`, "utf8");

		assert.ok(!tree.exists(`${root}/src/instrument.ts`));
		assert.deepEqual(packageJson.nx.targets.build.options.additionalEntryPoints, [`${root}/src/migrate.ts`]);
		assert.equal(packageJson.nx.targets.serve.options.runtimeArgs, undefined);
		assert.equal(packageJson.dependencies["@gentlemans-stack/observability"], undefined);
		assert.equal(packageJson.dependencies["@opentelemetry/sdk-node"], undefined);
		assert.equal(packageJson.dependencies["@orpc/otel"], undefined);
		// The bundle still requires both through the shared libraries, so sync-deploy-deps fails without them.
		assert.equal(packageJson.dependencies["@opentelemetry/api"], "catalog:");
		assert.equal(packageJson.dependencies.jose, "catalog:");
		assert.ok(!appTsConfig.references.some(({ path }) => path.includes("observability")));
		assert.ok(!dockerfile.includes("instrument"));
		assert.ok(dockerfile.includes('CMD [ "node", "main.js" ]'));
		assert.ok(!tree.read(`${root}/src/main.ts`, "utf8").includes("observability"));
		assert.ok(!tree.read(`${root}/src/lib/create-app.ts`, "utf8").includes("observability"));
		assert.ok(!tree.read(`${root}/README.md`, "utf8").includes("OTEL_"));
		assert.ok(!tree.read(`${root}/cloud-run.config.sh`, "utf8").includes("OTEL_"));
	});

	it("authenticates with the dev provider by default", async () => {
		const tree = await generateService();
		const root = "services/notifications-api";

		assert.match(tree.read(`${root}/src/lib/create-app.ts`, "utf8"), DEV_AUTH_PROVIDER);
		assert.ok(!tree.read(`${root}/src/lib/create-app.ts`, "utf8").includes("authProvider"));
		assert.ok(!tree.read(`${root}/src/main.ts`, "utf8").includes("createIamSessionAuthProvider"));
		assert.ok(!tree.read(`${root}/src/lib/config/index.ts`, "utf8").includes("_IAM_"));
	});

	it("resolves callers through IAM with --auth=iam", async () => {
		const tree = await generateService({ auth: "iam" });
		const root = "services/notifications-api";
		const createApp = tree.read(`${root}/src/lib/create-app.ts`, "utf8");
		const main = tree.read(`${root}/src/main.ts`, "utf8");
		const config = tree.read(`${root}/src/lib/config/index.ts`, "utf8");
		const spec = tree.read(`${root}/__tests__/app.spec.ts`, "utf8");

		assert.match(createApp, AUTH_PROVIDER_PARAM);
		assert.match(createApp, AUTHENTICATE_WITH_PROVIDER);
		assert.ok(!createApp.includes("createDevAuthProvider"));
		assert.match(main, IAM_PROVIDER_CALL);
		assert.match(main, GET_SESSION_PATH);
		assert.match(config, IAM_URL_ENV);
		assert.match(config, IAM_TIMEOUT_ENV);
		assert.match(spec, SPEC_DEV_PROVIDER);
		assert.ok(tree.read(`${root}/README.md`, "utf8").includes("NOTIFICATIONS_API_IAM_URL"));
	});

	it("gives a deployed service behind IAM the address of IAM and of the web app", async () => {
		const tree = await generateService({ auth: "iam", deploy: "cloud-run", platform: "gcp" });
		const config = tree.read("services/notifications-api/cloud-run.config.sh", "utf8");

		assert.ok(config.includes("NOTIFICATIONS_API_IAM_URL=https://"));
		assert.ok(config.includes("NOTIFICATIONS_API_TRUSTED_ORIGINS=https://"));
	});

	it("lets the web app call a service behind IAM, and adds what it needs to start to .env.example", async () => {
		const tree = await generateService({ auth: "iam" });
		tree.write(".env.example", "MONGO_URI=mongodb://localhost\n");
		await deployableServiceGenerator(tree, { auth: "iam", name: "orders-api" });
		const root = "services/orders-api";

		assert.ok(tree.read(`${root}/src/main.ts`, "utf8").includes("corsOrigins: config.trustedOrigins"));
		assert.ok(tree.read(`${root}/src/lib/config/index.ts`, "utf8").includes("ORDERS_API_TRUSTED_ORIGINS"));
		assert.ok(tree.read(`${root}/__tests__/app.spec.ts`, "utf8").includes("access-control-allow-origin"));
		assert.ok(tree.read(".env.example", "utf8").includes("\nORDERS_API_API_ADDRESS=http://localhost:33003\n"));
		assert.doesNotMatch(tree.read(`${root}/__tests__/app.spec.ts`, "utf8"), BARE_TEST_CALL);
	});

	it("writes a README with the API section docs-lint requires", async () => {
		const tree = await generateService();

		assert.ok(tree.read("services/notifications-api/README.md", "utf8").includes("\n## API\n"));
	});

	it("declares what the dev-auth bundle and the tests import", async () => {
		const tree = await generateService();
		const packageJson = readJson(tree, "services/notifications-api/package.json");

		assert.equal(packageJson.dependencies.jose, "catalog:");
		assert.equal(packageJson.devDependencies.vitest, "catalog:");
	});

	it("supports a service without MongoDB", async () => {
		const tree = await generateService({
			database: "none",
			envPrefix: "WEBHOOKS",
			name: "webhooks-api",
		});
		const packageJson = readJson(tree, "services/webhooks-api/package.json");
		const appTsConfig = readJson(tree, "services/webhooks-api/tsconfig.app.json");
		const main = tree.read("services/webhooks-api/src/main.ts", "utf8");
		const config = tree.read("services/webhooks-api/src/lib/config/index.ts", "utf8");

		assert.equal(packageJson.dependencies["@gentlemans-stack/mongodb-connector"], undefined);
		assert.equal(packageJson.dependencies.mongoose, undefined);
		assert.ok(!appTsConfig.references.some(({ path }) => path.includes("connectors")));
		assert.ok(!main.includes("createMongoDBConnector"));
		assert.equal(packageJson.dependencies["@gentlemans-stack/rate-limit"], "workspace:*");
		assert.ok(main.includes("createMemoryRateLimitProvider()"));
		// Nothing is awaited without a database, and lint rejects an async function with no await.
		assert.ok(!main.includes("async"));
		assert.match(main, DEFERRED_START);
		assert.ok(!main.includes("createMongoRateLimitProvider"));
		assert.ok(!config.includes("MONGO_URI"));
		assert.ok(config.includes("WEBHOOKS_API_ADDRESS"));
	});

	it("wires gcp and cloud-run only when asked", async () => {
		const tree = await generateService({ deploy: "cloud-run", platform: "gcp" });
		const packageJson = readJson(tree, "services/notifications-api/package.json");
		const appTsConfig = readJson(tree, "services/notifications-api/tsconfig.app.json");
		const cloudRunConfig = tree.read("services/notifications-api/cloud-run.config.sh", "utf8");
		const readme = tree.read("services/notifications-api/README.md", "utf8");

		assert.equal(packageJson.dependencies["@gentlemans-stack/auth-firebase"], "workspace:*");
		assert.ok(appTsConfig.references.some(({ path }) => path === "../../platforms/gcp/auth-firebase/tsconfig.lib.json"));
		assert.equal(packageJson.nx.targets.deploy.command, "bash ../../platforms/gcp/cloud-run/deploy-cloud-run.sh notifications-api");
		assert.equal(packageJson.nx.targets.deploy.options.cwd, "services/notifications-api");
		assert.ok(cloudRunConfig.includes("SERVICE_PORT=33003"));
		assert.ok(cloudRunConfig.includes("SERVICE_ALLOW_UNAUTHENTICATED=false"));
		assert.ok(cloudRunConfig.includes('SERVICE_SECRET_REFS=("MONGO_URI=MONGO_URI:latest")'));
		assert.ok(cloudRunConfig.includes("\nSERVICE_MIGRATE=true\n"));
		assert.ok(cloudRunConfig.includes('SERVICE_ENV_SECRET_VALUES=("MONGO_URI|MONGO_URI")'));
		assert.ok(readme.includes("pnpm nx deploy notifications-api"));
		assert.ok(readme.includes("createFirebaseJwksAuthProvider"));
	});

	it("adds the gcp platform without deploy files", async () => {
		const tree = await generateService({ platform: "gcp" });
		const packageJson = readJson(tree, "services/notifications-api/package.json");

		assert.equal(packageJson.dependencies["@gentlemans-stack/auth-firebase"], "workspace:*");
		assert.equal(packageJson.nx.targets.deploy, undefined);
		assert.ok(!tree.exists("services/notifications-api/cloud-run.config.sh"));
	});

	it("skips auth-firebase when the workspace no longer has it, and keeps the other gcp wiring", async () => {
		const tree = await generateService({ deploy: "cloud-run", platform: "gcp" }, { authFirebase: false });
		const root = "services/notifications-api";
		const packageJson = readJson(tree, `${root}/package.json`);
		const appTsConfig = readJson(tree, `${root}/tsconfig.app.json`);
		const readme = tree.read(`${root}/README.md`, "utf8");

		assert.equal(packageJson.dependencies["@gentlemans-stack/auth-firebase"], undefined);
		assert.ok(!appTsConfig.references.some(({ path }) => path.includes("auth-firebase")));
		assert.ok(!readme.includes("auth-firebase"));
		assert.ok(!readme.includes("createFirebase"));
		assert.ok(!readme.includes("## Firebase auth"));
		for (const { path, content } of tree.listChanges().filter((change) => change.path.startsWith(`${root}/`))) {
			assert.ok(!String(content ?? "").includes("auth-firebase"), `${path} names auth-firebase`);
		}
		assert.equal(packageJson.nx.targets.deploy.command, "bash ../../platforms/gcp/cloud-run/deploy-cloud-run.sh notifications-api");
		assert.ok(tree.exists(`${root}/cloud-run.config.sh`));
	});

	it("writes a cloud-run config without secrets for a service without MongoDB", async () => {
		const tree = await generateService({ database: "none", deploy: "cloud-run", name: "webhooks-api", platform: "gcp" });
		const cloudRunConfig = tree.read("services/webhooks-api/cloud-run.config.sh", "utf8");

		assert.ok(cloudRunConfig.includes("SERVICE_SECRET_REFS=()"));
		assert.ok(!cloudRunConfig.includes("SERVICE_MIGRATE"));
		assert.ok(!cloudRunConfig.includes("MONGO_URI"));
	});

	it("rejects cloud-run without the gcp platform", async () => {
		const tree = createWorkspaceTree();

		await assert.rejects(
			deployableServiceGenerator(tree, { deploy: "cloud-run", name: "todo-api" }),
			(error) => error.message === "--deploy=cloud-run requires --platform=gcp."
		);
		assert.ok(!tree.exists("services/todo-api"));
	});

	it("wires one or more domains into the composition root", async () => {
		const tree = createWorkspaceTree();
		addExistingDomain(tree, "todo");
		addExistingDomain(tree, "user");
		await deployableServiceGenerator(tree, { domains: ["todo", "user"], name: "todo-api" });

		const packageJson = readJson(tree, "services/todo-api/package.json");
		const appTsConfig = readJson(tree, "services/todo-api/tsconfig.app.json");
		const createApp = tree.read("services/todo-api/src/lib/create-app.ts", "utf8");
		const main = tree.read("services/todo-api/src/main.ts", "utf8");

		assert.equal(packageJson.dependencies["@gentlemans-stack/todo-domain"], "workspace:*");
		assert.equal(packageJson.dependencies["@gentlemans-stack/user-domain"], "workspace:*");
		assert.ok(appTsConfig.references.some(({ path }) => path === "../../domains/todo-domain/tsconfig.lib.json"));
		assert.ok(appTsConfig.references.some(({ path }) => path === "../../domains/user-domain/tsconfig.lib.json"));
		assert.ok(createApp.includes("export type TodoApiDomains"));
		assert.ok(createApp.includes("todo: TodoDomainRepository"));
		assert.ok(createApp.includes("user: UserDomainRepository"));
		assert.ok(main.includes("createTodoDomainRepository(mongodbConnector.getConnection(), topLogger)"));
		assert.ok(main.includes("createUserDomainRepository(mongodbConnector.getConnection(), topLogger)"));
	});

	it("adds selected contracts as dependencies and leaves the wiring as a README step", async () => {
		const tree = createWorkspaceTree();
		addExistingContract(tree, "todo");
		addExistingContract(tree, "user-profile");
		await deployableServiceGenerator(tree, { contracts: ["todo", "user-profile"], name: "todo-api" });

		const packageJson = readJson(tree, "services/todo-api/package.json");
		const appTsConfig = readJson(tree, "services/todo-api/tsconfig.app.json");
		const createApp = tree.read("services/todo-api/src/lib/create-app.ts", "utf8");

		assert.equal(packageJson.dependencies["@gentlemans-stack/todo-contracts"], "workspace:*");
		assert.equal(packageJson.dependencies["@gentlemans-stack/user-profile-contracts"], "workspace:*");
		assert.ok(appTsConfig.references.some(({ path }) => path === "../../contracts/todo-contracts/tsconfig.lib.json"));
		// A contract in implement() needs a handler per procedure, so wiring it here would not compile.
		assert.match(createApp, EMPTY_IMPLEMENT);
		assert.ok(!createApp.includes("todoContract"));
		const readme = tree.read("services/todo-api/README.md", "utf8");
		assert.ok(readme.includes('import { todoContract } from "@gentlemans-stack/todo-contracts";'));
		assert.ok(readme.includes("implement({ todo: todoContract, userProfile: userProfileContract })"));
	});

	it("rejects a contract that hasn't been generated yet", async () => {
		const tree = createWorkspaceTree();

		await assert.rejects(
			deployableServiceGenerator(tree, { contracts: ["todo"], name: "todo-api" }),
			(error) => error.message === "Contract contracts/todo-contracts was not found. Generate it first with the contract generator."
		);
	});

	it("rejects domains without a MongoDB database", async () => {
		const tree = createWorkspaceTree();
		addExistingDomain(tree, "todo");

		await assert.rejects(
			deployableServiceGenerator(tree, { database: "none", domains: ["todo"], name: "todo-api" }),
			(error) => error.message === "--domains requires --database=mongodb."
		);
	});

	it("rejects a domain that hasn't been generated yet", async () => {
		const tree = createWorkspaceTree();

		await assert.rejects(
			deployableServiceGenerator(tree, { domains: ["todo"], name: "todo-api" }),
			(error) => error.message === "Domain domains/todo-domain was not found. Generate it first with the domain generator."
		);
	});

	it("rejects a service root that already exists", async () => {
		const tree = createWorkspaceTree();
		tree.write("services/notifications-api/README.md", "existing");

		await assert.rejects(
			deployableServiceGenerator(tree, {
				database: "mongodb",
				name: "notifications-api",
			}),
			(error) => error.message === "services/notifications-api already exists."
		);
	});
});

const { formatFiles, joinPathFragments, names } = require("@nx/devkit");
const {
	addRootTypeScriptReference,
	assertProjectRootAvailable,
	createNodeLibraryTsConfig,
	createProjectTsConfig,
	createVitestSpecTsConfig,
	addRootDevDependencies,
	ensureCatalogFor,
	ensureWorkspaceRoot,
	getProjectScope,
	stackDependency,
	writeJson,
} = require("../shared/generator-utils");

const testFilePatterns = [
	"vite.config.ts",
	"vite.config.mts",
	"vitest.config.ts",
	"vitest.config.mts",
	"src/**/*.test.ts",
	"src/**/*.spec.ts",
	"src/**/*.test.tsx",
	"src/**/*.spec.tsx",
	"src/**/*.test.js",
	"src/**/*.spec.js",
	"src/**/*.test.jsx",
	"src/**/*.spec.jsx",
];

const createPackageJson = ({ projectName, scope, testSupport }) => ({
	dependencies: {
		evlog: "catalog:",
		mongoose: "catalog:",
	},
	devDependencies: {
		"@gentlemans-stack/test-support": testSupport,
		"mongodb-memory-server": "catalog:",
		vitest: "catalog:",
	},
	exports: {
		".": { default: "./src/index.ts", import: "./src/index.ts", types: "./src/index.ts" },
		"./package.json": "./package.json",
	},
	main: "./src/index.ts",
	name: `${scope}/${projectName}`,
	nx: { name: projectName },
	private: true,
	types: "./src/index.ts",
	version: "0.0.1",
});

const createVitestConfig = (projectName) =>
	[
		'import { defineConfig } from "vitest/config";',
		"",
		"export default defineConfig(() => ({",
		`\tcacheDir: "../../node_modules/.vite/domains/${projectName}",`,
		"\troot: import.meta.dirname,",
		"\ttest: {",
		"\t\tcoverage: {",
		"\t\t\tenabled: true,",
		'\t\t\texclude: ["**/*.d.ts", "**/*.spec.*", "vite.config.mts"],',
		'\t\t\tinclude: ["src/**/*.ts"],',
		'\t\t\tprovider: "v8" as const,',
		'\t\t\treporter: ["text-summary"],',
		"\t\t\tthresholds: { branches: 80, functions: 80, lines: 80, statements: 80 },",
		"\t\t},",
		'\t\tenvironment: "node",',
		"\t\tglobals: true,",
		'\t\tinclude: ["{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"],',
		`\t\tname: "${projectName}",`,
		'\t\treporters: ["default"],',
		"\t\twatch: false,",
		"\t},",
		"}));",
		"",
	].join("\n");

const createSchema = (
	resourceName,
	className,
	propertyName,
	collectionName
) => `import mongoose, { type HydratedDocument, type Model } from "mongoose";

const { Schema } = mongoose;

// TODO: Replace this placeholder with a persistence type derived from models/${resourceName}-model when one exists.
export type ${className}Persistence = Record<never, never>;
export type ${className}Document = HydratedDocument<${className}Persistence>;
export type ${className}MongooseModel = Model<${className}Persistence>;

const ${propertyName}Schema = new Schema<${className}Persistence, ${className}MongooseModel>(
	{
		// TODO: Map the portable model's fields to their persistence definitions.
	},
	{ autoCreate: true, autoIndex: true, collection: "${collectionName}", timestamps: true }
);

export const get${className}Model = (mongooseConnection: mongoose.Connection): ${className}MongooseModel =>
	(mongooseConnection.models.${className} as ${className}MongooseModel) ||
	mongooseConnection.model<${className}Persistence, ${className}MongooseModel>("${className}", ${propertyName}Schema);
`;

const createRepository = (resourceName, className) => `import type { Log } from "evlog";
import type { Connection } from "mongoose";
import { get${className}Model } from "./${resourceName}.schema";

export const create${className}DomainRepository = (mongooseConnection: Connection, logger: Log) => {
	logger.info({ message: "Initializing ${className} Domain Repository" });
	get${className}Model(mongooseConnection);

	return {};
};

export type ${className}DomainRepository = ReturnType<typeof create${className}DomainRepository>;
`;

const createSpec = (resourceName, className, projectName) => `import { MongoMemoryServer } from "mongodb-memory-server";
import { type Connection, createConnection } from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { create${className}DomainRepository } from "./${resourceName}.repository";
import { get${className}Model } from "./${resourceName}.schema";

describe("create${className}DomainRepository", () => {
	let connection: Connection;
	let mongoServer: MongoMemoryServer;

	const initializationLogger = { info: vi.fn() } as unknown as Parameters<typeof create${className}DomainRepository>[1];

	beforeAll(async () => {
		mongoServer = await MongoMemoryServer.create();
		connection = await createConnection(mongoServer.getUri(), { dbName: \`${projectName}-\${process.pid}\` }).asPromise();
		await get${className}Model(connection).init();
	}, 60_000);

	afterEach(async () => {
		await Promise.all(Object.values(connection.collections).map((collection) => collection.deleteMany({})));
		vi.clearAllMocks();
	});

	afterAll(async () => {
		await connection?.close();
		await mongoServer?.stop();
	});

	it("initializes an idempotent model and placeholder repository", () => {
		const model = get${className}Model(connection);
		const repository = create${className}DomainRepository(connection, initializationLogger);

		expect(get${className}Model(connection)).toBe(model);
		expect(repository).toEqual({});
		expect(initializationLogger.info).toHaveBeenCalledWith({ message: "Initializing ${className} Domain Repository" });
	});
});
`;

const createReadme = (scope, projectName, resourceName, className) => `# ${scope}/${projectName}

Mongoose persistence boundary for **${resourceName}**.

## What's in here

| File | Exports |
| --- | --- |
| ${resourceName}.schema.ts | get${className}Model(connection), ${className}Document, ${className}MongooseModel |
| ${resourceName}.repository.ts | create${className}DomainRepository(connection, logger), ${className}DomainRepository |

The generated model is idempotent: it reuses connection.models.${className} if registered. The repository has no resource methods yet.

## Complete the domain

1. Generate a portable model in \`models/${resourceName}-model\` when multiple layers share the resource representation.
2. Derive the persistence type from that portable model, replacing only serialized IDs/dates with native types, then map its fields, defaults, indexes, and references in ${resourceName}.schema.ts.
3. Add repository methods and integration tests using the suite in ${resourceName}.repository.spec.ts.
4. Wire a consuming service only when it actually uses this domain: add the workspace dependency and TypeScript reference, then construct the repository in its composition root.

## Tests

The source-adjacent Vitest suite starts one MongoMemoryServer, uses a dedicated Mongoose connection, clears collections after each test, and closes the connection before stopping the server.
`;

async function domainGenerator(tree, options) {
	const resourceName = names(options.name).fileName;
	const { className, propertyName } = names(resourceName);
	const projectName = `${resourceName}-domain`;
	const projectRoot = joinPathFragments("domains", projectName);
	const collectionName = options.collection ?? `${resourceName}s`;

	assertProjectRootAvailable(tree, projectRoot);
	ensureWorkspaceRoot(tree, "domains");
	const scope = getProjectScope(tree);
	const testSupport = stackDependency(tree, "@gentlemans-stack/test-support");

	writeJson(tree, `${projectRoot}/package.json`, createPackageJson({ projectName, scope, testSupport: testSupport.range }));
	ensureCatalogFor(tree, `${projectRoot}/package.json`);
	addRootDevDependencies(tree, ["@vitest/coverage-v8", "vitest"]);
	writeJson(
		tree,
		`${projectRoot}/tsconfig.json`,
		createProjectTsConfig([{ path: "./tsconfig.lib.json" }, { path: "./tsconfig.spec.json" }])
	);
	writeJson(
		tree,
		`${projectRoot}/tsconfig.lib.json`,
		createNodeLibraryTsConfig({
			exclude: testFilePatterns,
			references: testSupport.references,
		})
	);
	writeJson(
		tree,
		`${projectRoot}/tsconfig.spec.json`,
		createVitestSpecTsConfig({
			include: [...testFilePatterns, "src/**/*.d.ts"],
			references: [{ path: "./tsconfig.lib.json" }],
		})
	);
	tree.write(`${projectRoot}/vitest.config.mts`, createVitestConfig(projectName));
	tree.write(
		`${projectRoot}/src/index.ts`,
		`export * from "./${resourceName}.repository";\nexport * from "./${resourceName}.schema";\n`
	);
	tree.write(`${projectRoot}/src/${resourceName}.schema.ts`, createSchema(resourceName, className, propertyName, collectionName));
	tree.write(`${projectRoot}/src/${resourceName}.repository.ts`, createRepository(resourceName, className));
	tree.write(`${projectRoot}/src/${resourceName}.repository.spec.ts`, createSpec(resourceName, className, projectName));
	tree.write(`${projectRoot}/README.md`, createReadme(scope, projectName, resourceName, className));

	addRootTypeScriptReference(tree, projectRoot);
	await formatFiles(tree);
}

module.exports = { domainGenerator };

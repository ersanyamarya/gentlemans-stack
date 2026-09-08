const { formatFiles, joinPathFragments, names, updateJson } = require("@nx/devkit");

const addRootTypeScriptReference = (tree, projectRoot) => {
	updateJson(tree, "tsconfig.json", (tsConfig) => ({
		...tsConfig,
		references: [...(tsConfig.references ?? []), { path: `./${projectRoot}` }],
	}));
};

const createPackageJson = (projectName) => ({
	dependencies: {
		"@gentlemans-stack/global-types": "workspace:*",
		"@gentlemans-stack/request-logger": "workspace:*",
	},
	devDependencies: {
		"@gentlemans-stack/test-support": "workspace:*",
		"mongodb-memory-server": "catalog:",
	},
	exports: {
		".": { default: "./src/index.ts", import: "./src/index.ts", types: "./src/index.ts" },
		"./package.json": "./package.json",
	},
	main: "./src/index.ts",
	name: `@gentlemans-stack/${projectName}`,
	nx: { name: projectName },
	private: true,
	types: "./src/index.ts",
	version: "0.0.1",
});

const createTsConfig = () => ({
	extends: "../../tsconfig.base.json",
	files: [],
	include: [],
	references: [{ path: "./tsconfig.lib.json" }, { path: "./tsconfig.spec.json" }],
});

const createLibTsConfig = () => ({
	compilerOptions: {
		emitDeclarationOnly: true,
		outDir: "dist",
		rootDir: "src",
		tsBuildInfoFile: "dist/tsconfig.lib.tsbuildinfo",
		types: ["node"],
	},
	exclude: [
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
	],
	extends: "../../tsconfig.base.json",
	include: ["src/**/*.ts"],
	references: [
		{ path: "../../libs/request-logger/tsconfig.lib.json" },
		{ path: "../../libs/global-types/tsconfig.lib.json" },
		{ path: "../../libs/test-support/tsconfig.lib.json" },
	],
});

const createSpecTsConfig = () => ({
	compilerOptions: {
		outDir: "./out-tsc/vitest",
		types: ["vitest/globals", "vitest/importMeta", "vite/client", "node", "vitest"],
	},
	extends: "../../tsconfig.base.json",
	include: [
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
		"src/**/*.d.ts",
	],
	references: [{ path: "./tsconfig.lib.json" }],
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
		'\t\t\treporters: ["text", "text-summary"],',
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
) => `import mongoose, { type Document, type Model } from "mongoose";

const { Schema } = mongoose;

export type ${className}Document = Document;
export type ${className}MongooseModel = Model<${className}Document>;

const ${propertyName}Schema = new Schema<${className}Document>(
	{
		// TODO: Mirror the ${resourceName} Zod schema from libs/global-types here.
	},
	{ autoCreate: true, autoIndex: true, collection: "${collectionName}", timestamps: true }
);

export const get${className}Model = (mongooseConnection: mongoose.Connection): ${className}MongooseModel =>
	(mongooseConnection.models.${className} as ${className}MongooseModel) ||
	mongooseConnection.model<${className}Document, ${className}MongooseModel>("${className}", ${propertyName}Schema);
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

const createReadme = (projectName, resourceName, className) => `# @gentlemans-stack/${projectName}

Mongoose persistence boundary for **${resourceName}**.

## What's in here

| File | Exports |
| --- | --- |
| ${resourceName}.schema.ts | get${className}Model(connection), ${className}Document, ${className}MongooseModel |
| ${resourceName}.repository.ts | create${className}DomainRepository(connection, logger), ${className}DomainRepository |

The generated model is idempotent: it reuses connection.models.${className} if registered. The repository has no resource methods yet.

## Complete the domain

1. Define the resource Zod schemas in libs/global-types/src/custom-schemas/${resourceName}.type.ts.
2. Mirror their fields, defaults, indexes, and references in ${resourceName}.schema.ts.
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

	if (tree.exists(projectRoot)) {
		throw new Error(`${projectRoot} already exists.`);
	}

	tree.write(`${projectRoot}/package.json`, `${JSON.stringify(createPackageJson(projectName), null, 2)}\n`);
	tree.write(`${projectRoot}/tsconfig.json`, `${JSON.stringify(createTsConfig(), null, 2)}\n`);
	tree.write(`${projectRoot}/tsconfig.lib.json`, `${JSON.stringify(createLibTsConfig(), null, 2)}\n`);
	tree.write(`${projectRoot}/tsconfig.spec.json`, `${JSON.stringify(createSpecTsConfig(), null, 2)}\n`);
	tree.write(`${projectRoot}/vitest.config.mts`, createVitestConfig(projectName));
	tree.write(
		`${projectRoot}/src/index.ts`,
		`/** biome-ignore-all lint/performance/noBarrelFile: This file exports the domain's persistence boundary. */\n\nexport * from "./${resourceName}.repository";\nexport * from "./${resourceName}.schema";\n`
	);
	tree.write(`${projectRoot}/src/${resourceName}.schema.ts`, createSchema(resourceName, className, propertyName, collectionName));
	tree.write(`${projectRoot}/src/${resourceName}.repository.ts`, createRepository(resourceName, className));
	tree.write(`${projectRoot}/src/${resourceName}.repository.spec.ts`, createSpec(resourceName, className, projectName));
	tree.write(`${projectRoot}/README.md`, createReadme(projectName, resourceName, className));

	addRootTypeScriptReference(tree, projectRoot);
	await formatFiles(tree);
}

module.exports = { domainGenerator };

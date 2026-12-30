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
	pluralize,
	stackDependency,
	writeJson,
	formatWithBiome,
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

const createPackageJson = ({ appErrors, mongoDbConnector, projectName, scope, testSupport }) => ({
	dependencies: {
		"@gentlemans-stack/app-errors": appErrors,
		"@gentlemans-stack/mongodb-connector": mongoDbConnector,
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
	className,
	propertyName,
	collectionName
) => `import mongoose, { type HydratedDocument, type Model } from "mongoose";

const { Schema } = mongoose;

export type ${className}Persistence = {
	name: string;
	ownerId: string;
	version: number;
};
export type ${className}Document = HydratedDocument<${className}Persistence>;
export type ${className}MongooseModel = Model<${className}Persistence>;

const ${propertyName}Schema = new Schema<${className}Persistence, ${className}MongooseModel>(
	{
		name: { required: true, trim: true, type: String },
		ownerId: { index: true, required: true, type: String },
		// A record stored without it reads as 0.
		version: { default: 0, required: true, type: Number },
	},
	{ autoCreate: true, autoIndex: true, collection: "${collectionName}", timestamps: true }
);

export const get${className}Model = (mongooseConnection: mongoose.Connection): ${className}MongooseModel =>
	(mongooseConnection.models.${className} as ${className}MongooseModel) ||
	mongooseConnection.model<${className}Persistence, ${className}MongooseModel>("${className}", ${propertyName}Schema);
`;

const createRepository = (resourceName, className) => `// Generated example
import { AppError } from "@gentlemans-stack/app-errors";
import { matchVersion } from "@gentlemans-stack/mongodb-connector/record-version";
import type { Log } from "evlog";
import type { ClientSession, Connection } from "mongoose";
import type { ${className}Document } from "./${resourceName}.schema";
import { get${className}Model } from "./${resourceName}.schema";

export type ${className}Record = { id: string; name: string; ownerId: string; version: number };

const toRecord = (document: ${className}Document): ${className}Record => ({
	id: document._id.toHexString(),
	name: document.name,
	ownerId: document.ownerId,
	version: document.version,
});

const notFound = () => new AppError("RESOURCE_NOT_FOUND", { resource: "${resourceName}" });

/** Every method filters by \`ownerId\`, so another person's record is the same as a missing one. */
export const create${className}DomainRepository = (mongooseConnection: Connection, logger: Log) => {
	logger.info({ message: "Initializing ${className} Domain Repository" });
	const ${className}Model = get${className}Model(mongooseConnection);

	return {
		create: async ({ name, ownerId, session }: { name: string; ownerId: string; session?: ClientSession }) => {
			const [document] = await ${className}Model.create([{ name, ownerId }], { session });
			// biome-ignore lint/style/noNonNullAssertion: one document in gives one document out.
			return toRecord(document!);
		},
		findById: async ({ id, ownerId, session }: { id: string; ownerId: string; session?: ClientSession }) => {
			const document = await ${className}Model.findOne({ _id: id, ownerId }).session(session ?? null);
			return document ? toRecord(document) : undefined;
		},
		/** Changes the record if it is still at \`version\`, and raises the version in the same write. */
		update: async ({
			id,
			name,
			ownerId,
			session,
			version,
		}: {
			id: string;
			name: string;
			ownerId: string;
			session?: ClientSession;
			version: number;
		}) => {
			const document = await ${className}Model.findOneAndUpdate(
				{ _id: id, ownerId, ...matchVersion(version) },
				{ $inc: { version: 1 }, $set: { name } },
				{ returnDocument: "after", runValidators: true, session }
			);
			if (document) {
				return toRecord(document);
			}
			// Nothing matched: the record is gone, or someone else changed it.
			if (await ${className}Model.exists({ _id: id, ownerId }).session(session ?? null)) {
				throw new AppError("RESOURCE_CONFLICT", { cause: "version_outdated", resource: "${resourceName}" });
			}
			throw notFound();
		},
	};
};

export type ${className}DomainRepository = ReturnType<typeof create${className}DomainRepository>;
`;

const createSpec = (resourceName, className, projectName) => `import { isAppError } from "@gentlemans-stack/app-errors";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { type Connection, createConnection } from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { create${className}DomainRepository } from "./${resourceName}.repository";
import { get${className}Model } from "./${resourceName}.schema";

const hasCode = (code: string) => (error: unknown) => isAppError(error) && error.code === code;

describe("create${className}DomainRepository", () => {
	let connection: Connection;
	// A replica set, because a call with a key runs in a transaction.
	let mongoServer: MongoMemoryReplSet;

	const logger = { info: vi.fn() } as unknown as Parameters<typeof create${className}DomainRepository>[1];
	const repository = () => create${className}DomainRepository(connection, logger);

	beforeAll(async () => {
		mongoServer = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
		connection = await createConnection(mongoServer.getUri(), { dbName: \`${projectName}-\${process.pid}\` }).asPromise();
		await get${className}Model(connection).init();
	}, 60_000);

	afterEach(async () => {
		await Promise.all(Object.values(connection.collections).map((collection) => collection.deleteMany({})));
	});

	afterAll(async () => {
		await connection?.close();
		await mongoServer?.stop();
	});

	it("creates a record at version 0 that only its owner reads", async () => {
		const created = await repository().create({ name: "First", ownerId: "user-1" });

		expect(created).toEqual({ id: expect.any(String), name: "First", ownerId: "user-1", version: 0 });
		expect(await repository().findById({ id: created.id, ownerId: "user-1" })).toEqual(created);
		expect(await repository().findById({ id: created.id, ownerId: "user-2" })).toBeUndefined();
	});

	it("raises the version on an update and refuses an old one", async () => {
		const { id } = await repository().create({ name: "First", ownerId: "user-1" });
		const change = { id, name: "Second", ownerId: "user-1", version: 0 };

		expect(await repository().update(change)).toEqual({ id, name: "Second", ownerId: "user-1", version: 1 });
		await expect(repository().update({ ...change, name: "Third" })).rejects.toSatisfy(
			(error: unknown) => hasCode("RESOURCE_CONFLICT")(error) && JSON.stringify(error).includes("version_outdated")
		);
		expect(await repository().findById({ id, ownerId: "user-1" })).toMatchObject({ name: "Second", version: 1 });
	});

	it("lets exactly one of two parallel updates through, also on a record stored without a version", async () => {
		const { insertedId } = await get${className}Model(connection).collection.insertOne({ name: "Old", ownerId: "user-1" });
		const change = { id: insertedId.toHexString(), ownerId: "user-1", version: 0 };

		const results = await Promise.allSettled([
			repository().update({ ...change, name: "Second" }),
			repository().update({ ...change, name: "Third" }),
		]);

		expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
	});

	it("does not find a record of another owner to update", async () => {
		const { id } = await repository().create({ name: "First", ownerId: "user-1" });

		await expect(repository().update({ id, name: "Taken", ownerId: "user-2", version: 0 })).rejects.toSatisfy(
			hasCode("RESOURCE_NOT_FOUND")
		);
	});

	it("writes inside the session it is given", async () => {
		const session = await connection.startSession();
		session.startTransaction();
		const { id } = await repository().create({ name: "First", ownerId: "user-1", session });
		await repository().update({ id, name: "Second", ownerId: "user-1", session, version: 0 });

		expect(await repository().findById({ id, ownerId: "user-1", session })).toMatchObject({ name: "Second" });
		await session.abortTransaction();
		await session.endSession();
		expect(await repository().findById({ id, ownerId: "user-1" })).toBeUndefined();
	});
});
`;

const createReadme = (scope, projectName, resourceName, className) => `# ${scope}/${projectName}

Mongoose persistence boundary for **${resourceName}**.

## What's in here

| File | Exports |
| --- | --- |
| ${resourceName}.schema.ts | get${className}Model(connection), ${className}Document, ${className}MongooseModel |
| ${resourceName}.repository.ts | create${className}DomainRepository(connection, logger), ${className}DomainRepository, ${className}Record |

The repository has \`create\`, \`findById\` and \`update\` for a record with \`name\`, \`ownerId\` and \`version\`, and filters every one by
\`ownerId\`. \`update\` takes the version that was read: a missing record is \`RESOURCE_NOT_FOUND\`, a changed one is
\`RESOURCE_CONFLICT\` with cause \`version_outdated\`. \`create\` and \`update\` take the request's database session. The model is
idempotent: it reuses connection.models.${className} if registered.

While the comment \`Generated example\` stands at the top of the repository and of the contract of the same name, the
\`deployable-service\` generator writes the handlers.

## Complete the domain

1. Generate a portable model in \`models/${resourceName}-model\` when multiple layers share the resource representation.
2. Derive the persistence type from that portable model, replacing only serialized IDs/dates with native types, then map its fields, defaults, indexes, and references in ${resourceName}.schema.ts. Keep \`version\`.
3. Add repository methods and integration tests using the suite in ${resourceName}.repository.spec.ts. Raise \`version\` with \`$inc\` in the same write that filters on it.
4. Wire a consuming service only when it actually uses this domain: add the workspace dependency and TypeScript reference, then construct the repository in its composition root.

## Tests

The source-adjacent Vitest suite starts a one-member replica set, uses a dedicated Mongoose connection, clears collections after each test, and closes the connection before stopping the server.
`;

async function domainGenerator(tree, options) {
	const resourceName = names(options.name).fileName;
	const { className, propertyName } = names(resourceName);
	const projectName = `${resourceName}-domain`;
	const projectRoot = joinPathFragments("domains", projectName);
	const collectionName = options.collection ?? pluralize(resourceName);

	assertProjectRootAvailable(tree, projectRoot);
	ensureWorkspaceRoot(tree, "domains");
	const scope = getProjectScope(tree);
	const appErrors = stackDependency(tree, "@gentlemans-stack/app-errors");
	const mongoDbConnector = stackDependency(tree, "@gentlemans-stack/mongodb-connector");
	const testSupport = stackDependency(tree, "@gentlemans-stack/test-support");

	writeJson(
		tree,
		`${projectRoot}/package.json`,
		createPackageJson({
			appErrors: appErrors.range,
			mongoDbConnector: mongoDbConnector.range,
			projectName,
			scope,
			testSupport: testSupport.range,
		})
	);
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
			references: [...mongoDbConnector.references, ...appErrors.references, ...testSupport.references],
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
	tree.write(`${projectRoot}/src/${resourceName}.schema.ts`, createSchema(className, propertyName, collectionName));
	tree.write(`${projectRoot}/src/${resourceName}.repository.ts`, createRepository(resourceName, className));
	tree.write(`${projectRoot}/src/${resourceName}.repository.spec.ts`, createSpec(resourceName, className, projectName));
	tree.write(`${projectRoot}/README.md`, createReadme(scope, projectName, resourceName, className));

	addRootTypeScriptReference(tree, projectRoot);
	await formatFiles(tree);
	return formatWithBiome(tree);
}

module.exports = { domainGenerator };

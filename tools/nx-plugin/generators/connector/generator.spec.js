const assert = require("node:assert/strict");
const NOT_IMPLEMENTED_ASSERTION = /toThrow\(\s*.createRedisConnector is not implemented/u;
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const { seedStackWorkspace } = require("../shared/stack-workspace.test-helper");
const { connectorGenerator } = require("./generator");

const createWorkspaceTree = (options) => {
	const tree = createTreeWithEmptyWorkspace();
	tree.write("tsconfig.json", '{"extends":"./tsconfig.base.json","files":[],"references":[]}\n');
	seedStackWorkspace(tree, options);
	return tree;
};

const readJson = (tree, path) => JSON.parse(tree.read(path, "utf8"));

describe("connectorGenerator", () => {
	it("creates the shared connector factory package", async () => {
		const tree = createWorkspaceTree({ except: ["connectors/connector-factory"] });
		await connectorGenerator(tree, { name: "connector-factory" });

		const packageJson = readJson(tree, "connectors/connector-factory/package.json");
		const source = tree.read("connectors/connector-factory/src/connector-factory.ts", "utf8");
		const rootTsConfig = readJson(tree, "tsconfig.json");

		assert.equal(packageJson.name, "@gentlemans-stack/connector-factory");
		assert.deepEqual(packageJson.dependencies, { evlog: "catalog:" });
		assert.ok(source.includes("export type ConnectorFactory"));
		assert.ok(tree.exists("connectors/connector-factory/src/connector-factory.spec.ts"));
		assert.ok(rootTsConfig.references.some(({ path }) => path === "./connectors/connector-factory"));
	});

	it("creates an isolated connector package with catalog dependencies", async () => {
		const tree = createWorkspaceTree();
		await connectorGenerator(tree, {
			dependencies: ["ioredis"],
			devDependencies: ["@types/ioredis"],
			name: "redis",
		});

		const packageJson = readJson(tree, "connectors/redis-connector/package.json");
		const libTsConfig = readJson(tree, "connectors/redis-connector/tsconfig.lib.json");
		const source = tree.read("connectors/redis-connector/src/redis-connector.ts", "utf8");

		assert.equal(packageJson.name, "@gentlemans-stack/redis-connector");
		assert.deepEqual(packageJson.dependencies, {
			"@gentlemans-stack/connector-factory": "workspace:*",
			ioredis: "catalog:",
		});
		assert.equal(packageJson.devDependencies["@types/ioredis"], "catalog:");
		assert.ok(libTsConfig.references.some(({ path }) => path === "../connector-factory/tsconfig.lib.json"));
		assert.ok(source.includes("export const createRedisConnector"));
		const spec = tree.read("connectors/redis-connector/src/redis-connector.spec.ts", "utf8");
		assert.match(spec, NOT_IMPLEMENTED_ASSERTION);
		// A relative import without the extension fails typecheck under nodenext.
		assert.ok(spec.includes("./redis-connector.js"));
	});

	it("does not duplicate the connector suffix", async () => {
		const tree = createWorkspaceTree({ except: ["connectors/mongodb-connector"] });
		await connectorGenerator(tree, { name: "mongodb-connector" });

		assert.ok(tree.exists("connectors/mongodb-connector/package.json"));
		assert.ok(!tree.exists("connectors/mongodb-connector-connector/package.json"));
	});

	it("rejects a connector root that already exists", async () => {
		const tree = createWorkspaceTree();
		tree.write("connectors/redis-connector/README.md", "existing");

		await assert.rejects(
			connectorGenerator(tree, { name: "redis" }),
			(error) => error.message === "connectors/redis-connector already exists."
		);
	});
});

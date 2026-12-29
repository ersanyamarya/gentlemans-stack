const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const { seedStackWorkspace } = require("../shared/stack-workspace.test-helper");
const { domainGenerator } = require("./generator");

const createWorkspaceTree = () => {
	const tree = createTreeWithEmptyWorkspace();
	tree.write("tsconfig.json", '{"extends":"./tsconfig.base.json","files":[],"references":[]}\n');
	seedStackWorkspace(tree);
	return tree;
};

const readJson = (tree, path) => JSON.parse(tree.read(path, "utf8"));

describe("domainGenerator", () => {
	it("creates a test-ready Mongoose domain package and registers it with the workspace", async () => {
		const tree = createWorkspaceTree();
		await domainGenerator(tree, { name: "todo" });

		const packageJson = readJson(tree, "domains/todo-domain/package.json");
		const rootTsConfig = readJson(tree, "tsconfig.json");
		const projectTsConfig = readJson(tree, "domains/todo-domain/tsconfig.json");
		const schema = tree.read("domains/todo-domain/src/todo.schema.ts", "utf8");
		const repository = tree.read("domains/todo-domain/src/todo.repository.ts", "utf8");
		const spec = tree.read("domains/todo-domain/src/todo.repository.spec.ts", "utf8");
		const index = tree.read("domains/todo-domain/src/index.ts", "utf8");

		assert.equal(packageJson.devDependencies.vitest, "catalog:");
		assert.equal(packageJson.name, "@gentlemans-stack/todo-domain");
		assert.equal(packageJson.dependencies.evlog, "catalog:");
		assert.equal(packageJson.dependencies.mongoose, "catalog:");
		assert.equal(packageJson.devDependencies["@gentlemans-stack/test-support"], "workspace:*");
		assert.equal(packageJson.devDependencies["mongodb-memory-server"], "catalog:");

		assert.ok(schema.includes("export const getTodoModel"));
		assert.ok(schema.includes("type TodoDocument = HydratedDocument<TodoPersistence>"));
		assert.ok(schema.includes("version: { default: 0, required: true, type: Number }"));
		assert.ok(schema.includes('collection: "todos"'));

		assert.ok(repository.includes('import type { Log } from "evlog"'));
		assert.ok(repository.includes("export const createTodoDomainRepository"));
		assert.ok(repository.includes("export type TodoDomainRepository"));

		assert.ok(spec.includes('describe("createTodoDomainRepository"'));
		assert.ok(spec.includes("MongoMemoryReplSet"));
		assert.ok(repository.startsWith("// Generated example\n"));
		assert.ok(repository.includes("matchVersion(version)"));
		assert.ok(repository.includes("$inc: { version: 1 }"));
		assert.ok(repository.includes("version_outdated"));
		assert.equal(packageJson.dependencies["@gentlemans-stack/app-errors"], "workspace:*");
		assert.equal(packageJson.dependencies["@gentlemans-stack/mongodb-connector"], "workspace:*");

		assert.ok(index.includes('export * from "./todo.repository"'));
		assert.ok(index.includes('export * from "./todo.schema"'));

		assert.ok(rootTsConfig.references.some(({ path }) => path === "./domains/todo-domain"));
		assert.ok(projectTsConfig.references.some(({ path }) => path === "./tsconfig.lib.json"));
	});

	it("honors a custom collection name", async () => {
		const tree = createWorkspaceTree();
		await domainGenerator(tree, { collection: "todo-items", name: "todo" });

		const schema = tree.read("domains/todo-domain/src/todo.schema.ts", "utf8");
		assert.ok(schema.includes('collection: "todo-items"'));
	});

	it("rejects a domain root that already exists", async () => {
		const tree = createWorkspaceTree();
		tree.write("domains/todo-domain/README.md", "existing");

		await assert.rejects(
			domainGenerator(tree, { name: "todo" }),
			(error) => error.message === "domains/todo-domain already exists."
		);
	});
});

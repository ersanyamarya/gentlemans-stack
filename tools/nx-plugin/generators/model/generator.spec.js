const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const { seedStackWorkspace } = require("../shared/stack-workspace.test-helper");
const { modelGenerator } = require("./generator");

const createWorkspaceTree = () => {
	const tree = createTreeWithEmptyWorkspace();
	tree.write("tsconfig.json", '{"extends":"./tsconfig.base.json","files":[],"references":[]}\n');
	seedStackWorkspace(tree);
	return tree;
};

const readJson = (tree, path) => JSON.parse(tree.read(path, "utf8"));

describe("modelGenerator", () => {
	it("creates a browser-safe model package with a tested Zod schema", async () => {
		const tree = createWorkspaceTree();
		await modelGenerator(tree, { name: "todo" });

		const packageJson = readJson(tree, "models/todo-model/package.json");
		const rootTsConfig = readJson(tree, "tsconfig.json");
		const model = tree.read("models/todo-model/src/todo-model.ts", "utf8");
		const spec = tree.read("models/todo-model/src/todo-model.spec.ts", "utf8");

		assert.equal(packageJson.name, "@gentlemans-stack/todo-model");
		assert.deepEqual(packageJson.dependencies, { zod: "catalog:" });
		assert.equal(packageJson.devDependencies.vitest, "catalog:");
		assert.ok(model.includes('meta({ id: "Todo" })'));
		assert.ok(model.includes("export type Todo"));
		assert.ok(spec.includes('describe("todoSchema"'));
		assert.ok(rootTsConfig.references.some(({ path }) => path === "./models/todo-model"));
	});

	it("rejects a model root that already exists", async () => {
		const tree = createWorkspaceTree();
		tree.write("models/todo-model/README.md", "existing");

		await assert.rejects(modelGenerator(tree, { name: "todo" }), (error) => error.message === "models/todo-model already exists.");
	});
});

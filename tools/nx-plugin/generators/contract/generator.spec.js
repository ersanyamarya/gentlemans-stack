const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const { seedStackWorkspace } = require("../shared/stack-workspace.test-helper");
const { contractGenerator } = require("./generator");

const createWorkspaceTree = () => {
	const tree = createTreeWithEmptyWorkspace();
	tree.write("tsconfig.json", '{"extends":"./tsconfig.base.json","files":[],"references":[]}\n');
	seedStackWorkspace(tree);
	return tree;
};

const readJson = (tree, path) => JSON.parse(tree.read(path, "utf8"));

describe("contractGenerator", () => {
	for (const [name, plural, path] of [
		["category", undefined, "categories"],
		["day", undefined, "days"],
		["box", undefined, "boxes"],
		["branch", undefined, "branches"],
		["person", "people", "people"],
	]) {
		it(`serves ${name} records on /${path}`, async () => {
			const tree = createWorkspaceTree();
			await contractGenerator(tree, { name, plural });

			const contract = tree.read(`contracts/${name}-contracts/src/${name}.contract.ts`, "utf8");
			assert.ok(contract.includes(`path: "/${path}",`));
			assert.ok(contract.includes(`path: "/${path}/{id}",`));
		});
	}

	it("creates a contract package with create, get and update as the example", async () => {
		const tree = createWorkspaceTree();
		await contractGenerator(tree, { name: "todo" });

		const packageJson = readJson(tree, "contracts/todo-contracts/package.json");
		const rootTsConfig = readJson(tree, "tsconfig.json");
		const contract = tree.read("contracts/todo-contracts/src/todo.contract.ts", "utf8");
		const index = tree.read("contracts/todo-contracts/src/index.ts", "utf8");

		assert.equal(packageJson.name, "@gentlemans-stack/todo-contracts");
		assert.equal(packageJson.dependencies["@gentlemans-stack/contract-kit"], "workspace:*");
		assert.equal(packageJson.dependencies["@gentlemans-stack/app-errors"], undefined);
		assert.ok(contract.includes("@gentlemans-stack/contract-kit/errors"));
		assert.ok(contract.includes('.meta({ id: "Todo" })'));
		assert.ok(contract.includes("export const todoContract"));
		assert.ok(contract.startsWith("// Generated example\n"));
		assert.ok(contract.includes("version: todoSchema.shape.version"));
		assert.ok(contract.includes("resourceConflictContractError"));
		assert.equal(contract.match(/idempotent: true/gu).length, 2);
		for (const procedure of ["create", "get", "update"]) {
			assert.ok(contract.includes(`const ${procedure} = `), procedure);
		}
		assert.ok(index.includes('export * from "./todo.contract"'));
		assert.ok(rootTsConfig.references.some(({ path }) => path === "./contracts/todo-contracts"));
	});

	it("rejects a contract root that already exists", async () => {
		const tree = createWorkspaceTree();
		tree.write("contracts/todo-contracts/README.md", "existing");

		await assert.rejects(
			contractGenerator(tree, { name: "todo" }),
			(error) => error.message === "contracts/todo-contracts already exists."
		);
	});
});

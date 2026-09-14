const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const {
	addRootTypeScriptReference,
	assertProjectRootAvailable,
	createNodeLibraryTsConfig,
	createProjectTsConfig,
	createVitestSpecTsConfig,
	writeJson,
} = require("./generator-utils");

const createWorkspaceTree = () => {
	const tree = createTreeWithEmptyWorkspace();
	tree.write("tsconfig.json", '{"extends":"./tsconfig.base.json","files":[],"references":[]}\n');
	return tree;
};

describe("generator utilities", () => {
	it("rejects an occupied project root", () => {
		const tree = createWorkspaceTree();
		tree.write("libs/example/README.md", "existing");

		assert.throws(
			() => assertProjectRootAvailable(tree, "libs/example"),
			(error) => error.message === "libs/example already exists."
		);
	});

	it("adds each root TypeScript reference once", () => {
		const tree = createWorkspaceTree();

		addRootTypeScriptReference(tree, "libs/example");
		addRootTypeScriptReference(tree, "libs/example");

		const tsConfig = JSON.parse(tree.read("tsconfig.json", "utf8"));
		assert.deepEqual(tsConfig.references, [{ path: "./libs/example" }]);
	});

	it("creates standard project and Node library TypeScript configs", () => {
		assert.deepEqual(createProjectTsConfig([{ path: "./tsconfig.lib.json" }]), {
			extends: "../../tsconfig.base.json",
			files: [],
			include: [],
			references: [{ path: "./tsconfig.lib.json" }],
		});
		assert.deepEqual(createNodeLibraryTsConfig({ exclude: ["src/**/*.spec.ts"] }), {
			compilerOptions: {
				emitDeclarationOnly: true,
				outDir: "dist",
				rootDir: "src",
				tsBuildInfoFile: "dist/tsconfig.lib.tsbuildinfo",
				types: ["node"],
			},
			exclude: ["src/**/*.spec.ts"],
			extends: "../../tsconfig.base.json",
			include: ["src/**/*.ts"],
			references: [],
		});
	});

	it("creates Vitest configs and writes stable JSON", () => {
		const tree = createWorkspaceTree();
		const config = createVitestSpecTsConfig({
			include: ["src/**/*.spec.ts"],
			references: [{ path: "./tsconfig.lib.json" }],
		});

		writeJson(tree, "libs/example/tsconfig.spec.json", config);

		assert.deepEqual(JSON.parse(tree.read("libs/example/tsconfig.spec.json", "utf8")), config);
		assert.ok(tree.read("libs/example/tsconfig.spec.json", "utf8").endsWith("\n"));
	});
});

const assert = require("node:assert/strict");
const { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const {
	addRootTypeScriptReference,
	assertProjectRootAvailable,
	createNodeLibraryTsConfig,
	createProjectTsConfig,
	addRootDevDependencies,
	ensureCatalog,
	ensureCatalogFor,
	ensureWorkspaceRoot,
	getProjectScope,
	STACK_VERSION,
	stackDependency,
	createVitestSpecTsConfig,
	resolvePlatformOptions,
	writeJson,
	formatWithBiome,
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

	it("resolves platform options and requires gcp for cloud-run", () => {
		assert.deepEqual(resolvePlatformOptions({}), { usesCloudRun: false, usesGcp: false });
		assert.deepEqual(resolvePlatformOptions({ platform: "gcp" }), { usesCloudRun: false, usesGcp: true });
		assert.deepEqual(resolvePlatformOptions({ deploy: "cloud-run", platform: "gcp" }), { usesCloudRun: true, usesGcp: true });
		assert.throws(
			() => resolvePlatformOptions({ deploy: "cloud-run" }),
			(error) => error.message === "--deploy=cloud-run requires --platform=gcp."
		);
	});
});

const VERSIONS = { "@orpc/server": "1.2.3", hono: "^4.0.0", zod: ">=4 <5" };
const NO_SCOPE = /Set "scope"/u;
const BAD_SCOPE = /must be an npm scope/u;
const BLOCK_ONLY = /as a block/u;
const NO_PACKAGE_JSON = /package\.json is required/u;

describe("project scope", () => {
	it("takes the config's scope before the root package name", () => {
		const tree = createWorkspaceTree();
		tree.write("package.json", '{"name":"@acme/source"}');
		assert.equal(getProjectScope(tree), "@acme");

		tree.write("gentlemans-stack.config.json", '{"scope":"@other"}');
		assert.equal(getProjectScope(tree), "@other");

		tree.write("gentlemans-stack.config.json", '{"scope":"other"}');
		assert.throws(() => getProjectScope(tree), BAD_SCOPE);
	});

	it("fails clearly when the root package name has no scope", () => {
		const tree = createWorkspaceTree();
		tree.write("package.json", '{"name":"acme"}');
		assert.throws(() => getProjectScope(tree), NO_SCOPE);
		tree.write("package.json", "{}");
		assert.throws(() => getProjectScope(tree), NO_SCOPE);
	});
});

describe("stackDependency", () => {
	it("links a workspace package and takes any other from npm", () => {
		const tree = createWorkspaceTree();
		tree.write("platforms/gcp/auth-firebase/package.json", '{"name":"@gentlemans-stack/auth-firebase"}');
		tree.write("libs/auth/package.json", '{"name":"@acme/auth"}');

		assert.deepEqual(stackDependency(tree, "@gentlemans-stack/auth-firebase"), {
			range: "workspace:*",
			references: [{ path: "../../platforms/gcp/auth-firebase/tsconfig.lib.json" }],
		});
		assert.deepEqual(stackDependency(tree, "@gentlemans-stack/auth"), { range: `^${STACK_VERSION}`, references: [] });
	});
});

describe("ensureCatalog", () => {
	const catalogAfter = (source, names) => {
		const tree = createWorkspaceTree();
		if (source !== undefined) {
			tree.write("pnpm-workspace.yaml", source);
		}
		ensureCatalog(tree, names, VERSIONS);
		return tree.read("pnpm-workspace.yaml", "utf8");
	};

	it("writes a catalog into an empty or missing workspace file", () => {
		const expected = 'catalog:\n  "@orpc/server": 1.2.3\n  zod: ">=4 <5"\n';
		assert.equal(catalogAfter("", ["zod", "@orpc/server"]), expected);
		assert.equal(catalogAfter(undefined, ["zod", "@orpc/server"]), expected);
		assert.equal(catalogAfter('packages:\n  - "models/*"\n', ["hono"]), 'packages:\n  - "models/*"\n\ncatalog:\n  hono: ^4.0.0\n');
		assert.equal(catalogAfter("catalog: {}\n", ["hono"]), "catalog:\n  hono: ^4.0.0\n");
	});

	it("adds only missing names and leaves entries, versions and comments alone", () => {
		const source = "catalog:\n  # web\n  hono: ^3.0.0 # pinned\n\n# root\noverrides:\n  qs: ^6\n";
		assert.equal(
			catalogAfter(source, ["hono", "zod"]),
			'catalog:\n  # web\n  hono: ^3.0.0 # pinned\n  zod: ">=4 <5"\n\n# root\noverrides:\n  qs: ^6\n'
		);
	});

	it("changes nothing when every name is listed or unknown", () => {
		const source = 'catalog:\n  "@orpc/server": 9.0.0\n\n\n';
		assert.equal(catalogAfter(source, ["@orpc/server", "left-pad"]), source);
	});

	it("refuses an inline catalog", () => {
		assert.throws(() => catalogAfter("catalog: { a: 1 }\n", ["zod"]), BLOCK_ONLY);
	});

	it("reads the names to add from a generated package.json", () => {
		const tree = createWorkspaceTree();
		tree.write(
			"models/a/package.json",
			'{"dependencies":{"hono":"catalog:","x":"workspace:*"},"devDependencies":{"zod":"catalog:"}}'
		);
		ensureCatalogFor(tree, "models/a/package.json", VERSIONS);
		assert.equal(tree.read("pnpm-workspace.yaml", "utf8"), 'catalog:\n  hono: ^4.0.0\n  zod: ">=4 <5"\n');
	});
});

describe("addRootDevDependencies", () => {
	it("adds what is missing and keeps what is listed", () => {
		const tree = createWorkspaceTree();
		tree.write("package.json", '{"dependencies":{"zod":"1"},"devDependencies":{"nx":"23"}}');
		addRootDevDependencies(tree, ["zod", "nx", "hono", "@gentlemans-stack/scripts", "left-pad"], VERSIONS);

		assert.deepEqual(JSON.parse(tree.read("package.json", "utf8")).devDependencies, {
			"@gentlemans-stack/scripts": `^${STACK_VERSION}`,
			hono: "^4.0.0",
			nx: "23",
		});
	});
});

describe("ensureWorkspaceRoot", () => {
	it("creates the missing root files and the package glob", () => {
		const tree = createWorkspaceTree();
		tree.delete("tsconfig.json");
		ensureWorkspaceRoot(tree, "models");

		assert.equal(tree.read("pnpm-workspace.yaml", "utf8"), 'packages:\n  - "models/*"\n');
		assert.ok(tree.exists("tsconfig.base.json"));
		assert.deepEqual(JSON.parse(tree.read("tsconfig.json", "utf8")).references, []);
	});

	it("adds a glob to an existing list once", () => {
		const tree = createWorkspaceTree();
		tree.write("pnpm-workspace.yaml", 'packages:\n  - "libs/*"\n');
		ensureWorkspaceRoot(tree, "models");
		ensureWorkspaceRoot(tree, "models");
		assert.equal(tree.read("pnpm-workspace.yaml", "utf8"), 'packages:\n  - "models/*"\n  - "libs/*"\n');
	});

	it("keeps a workspace file without a package list", () => {
		const tree = createWorkspaceTree();
		tree.write("pnpm-workspace.yaml", "allowBuilds: {}\n");
		ensureWorkspaceRoot(tree, "models");
		assert.equal(tree.read("pnpm-workspace.yaml", "utf8"), 'packages:\n  - "models/*"\n\nallowBuilds: {}\n');
	});

	it("names the missing package.json", () => {
		const tree = createWorkspaceTree();
		tree.delete("package.json");
		assert.throws(() => ensureWorkspaceRoot(tree, "models"), NO_PACKAGE_JSON);
	});
});

const CHECK_WRITE = /^check --write .*models\/a\/src\/index\.ts/u;

describe("formatWithBiome", () => {
	it("checks and writes only what the generator wrote, and does nothing without Biome", () => {
		const root = mkdtempSync(join(tmpdir(), "format-biome-"));
		try {
			const tree = createWorkspaceTree();
			tree.root = root;
			tree.write("models/a/src/index.ts", "export {};\n");
			assert.doesNotThrow(formatWithBiome(tree));

			// A stand-in that records how it was called.
			mkdirSync(join(root, "node_modules/.bin"), { recursive: true });
			writeFileSync(join(root, "node_modules/.bin/biome"), '#!/bin/sh\necho "$@" > called\nexit 1\n', { mode: 0o755 });
			formatWithBiome(tree)();

			const called = readFileSync(join(root, "called"), "utf8");
			assert.match(called, CHECK_WRITE);
		} finally {
			rmSync(root, { force: true, recursive: true });
		}
	});
});

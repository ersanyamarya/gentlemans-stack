const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const { seedStackWorkspace } = require("../shared/stack-workspace.test-helper");
const { mcpServerGenerator } = require("./generator");

const LOWERCASE_ERROR = /lowercase/u;
const ENV_PREFIX_ERROR = /envPrefix must be/u;
const CONTRACTS_ERROR = /contractsPackage must be/u;
const URL_ERROR = /defaultApiUrl must be/u;
const EXISTS_ERROR = /already exists/u;

const OPTIONS = {
	accessPolicyImport: "@gentlemans-stack/rbac-model",
	contractsPackage: "@gentlemans-stack/todo-contracts",
	envPrefix: "TODO",
	name: "todo-mcp",
	tokenPrefixImport: "@gentlemans-stack/user-model/access-token",
};

const createTree = () => {
	const tree = createTreeWithEmptyWorkspace();
	tree.write("tsconfig.json", '{"extends":"./tsconfig.base.json","files":[],"references":[]}\n');
	seedStackWorkspace(tree);
	tree.write("contracts/todo-contracts/package.json", '{"name":"@gentlemans-stack/todo-contracts"}\n');
	tree.write("models/rbac-model/package.json", '{"name":"@gentlemans-stack/rbac-model"}\n');
	return tree;
};

const readJson = (tree, path) => JSON.parse(tree.read(path, "utf8"));
const read = (tree, path) => tree.read(path, "utf8");

describe("mcpServerGenerator", () => {
	it("writes the server files and registers the project", async () => {
		const tree = createTree();
		await mcpServerGenerator(tree, OPTIONS);

		for (const file of [
			".gitignore",
			"README.md",
			"package.json",
			"scripts/build-npm.mjs",
			"src/api-client.ts",
			"src/api-client.spec.ts",
			"src/config.spec.ts",
			"src/config.ts",
			"src/errors.spec.ts",
			"src/errors.ts",
			"src/main.ts",
			"src/redact.spec.ts",
			"src/redact.ts",
			"src/server.spec.ts",
			"src/server.ts",
			"src/tools/generate.spec.ts",
			"src/tools/index.spec.ts",
			"src/tools/policy.spec.ts",
			"src/tools/generate.ts",
			"src/tools/index.ts",
			"src/tools/policy.ts",
			"src/tools/types.ts",
			"tsconfig.app.json",
			"tsconfig.json",
			"tsconfig.spec.json",
			"vitest.config.mts",
		]) {
			assert.ok(tree.exists(`tools/todo-mcp/${file}`), file);
		}

		const packageJson = readJson(tree, "tools/todo-mcp/package.json");
		assert.deepEqual(
			Object.keys(packageJson),
			["name", "version", "private", "dependencies", "devDependencies", "nx"],
			"keys are in the order Biome sorts package.json"
		);
		assert.deepEqual(Object.keys(packageJson.dependencies), Object.keys(packageJson.dependencies).sort());
		assert.ok(read(tree, "tools/todo-mcp/tsconfig.app.json").includes('"exclude": ["src/**/*.spec.ts"]'));
		assert.ok(read(tree, "tools/todo-mcp/package.json").includes('"format": [\n'), "package.json keeps arrays expanded");
		assert.equal(read(tree, "tools/todo-mcp/.gitignore"), "dist-npm\n");
		assert.equal(packageJson.name, "@gentlemans-stack/todo-mcp");
		assert.equal(packageJson.private, true);
		assert.equal(packageJson.dependencies["@modelcontextprotocol/sdk"], "catalog:");
		assert.equal(packageJson.dependencies["@gentlemans-stack/todo-contracts"], "workspace:*");
		assert.equal(packageJson.dependencies["@gentlemans-stack/rbac-model"], "workspace:*");
		assert.equal(packageJson.dependencies["@gentlemans-stack/user-model"], "workspace:*");
		assert.equal(packageJson.nx.name, "todo-mcp");
		assert.equal(packageJson.nx.targets.build.executor, "@nx/esbuild:esbuild");
		assert.equal(packageJson.nx.targets.build.options.outputPath, "tools/todo-mcp/dist");
		assert.equal(packageJson.nx.targets["build-npm"].options.command, "node tools/todo-mcp/scripts/build-npm.mjs");
		assert.equal(packageJson.nx.targets["publish-npm"].defaultConfiguration, "dry-run");
		assert.equal(packageJson.nx.targets["publish-npm"].configurations.release.command, "npm publish");

		assert.deepEqual(
			readJson(tree, "tools/todo-mcp/tsconfig.app.json").references,
			[{ path: "../../contracts/todo-contracts/tsconfig.lib.json" }, { path: "../../models/rbac-model/tsconfig.lib.json" }],
			"only workspace packages that exist are referenced"
		);
		assert.ok(readJson(tree, "tsconfig.json").references.some(({ path }) => path === "./tools/todo-mcp"));
		assert.ok(read(tree, "tools/todo-mcp/vitest.config.mts").includes("node_modules/.vite/tools/todo-mcp"));
	});

	it("substitutes the env prefix, imports and contract export", async () => {
		const tree = createTree();
		await mcpServerGenerator(tree, { ...OPTIONS, contractExport: "todoContract" });

		const config = read(tree, "tools/todo-mcp/src/config.ts");
		assert.ok(config.includes('import { ACCESS_TOKEN_PREFIX } from "@gentlemans-stack/user-model/access-token"'));
		for (const variable of ["TODO_TOKEN", "TODO_API_URL", "TODO_LOG_LEVEL", "TODO_TOKEN_SCOPE"]) {
			assert.ok(config.includes(variable), variable);
		}
		assert.ok(read(tree, "tools/todo-mcp/src/main.ts").includes("declare const TODO_MCP_VERSION"));
		assert.ok(read(tree, "tools/todo-mcp/scripts/build-npm.mjs").includes("define: { TODO_MCP_VERSION:"));
		assert.ok(read(tree, "tools/todo-mcp/scripts/build-npm.mjs").includes('outfile: join(outDir, "bin/todo-mcp.js")'));
		assert.ok(read(tree, "tools/todo-mcp/src/tools/policy.ts").includes('from "@gentlemans-stack/rbac-model"'));
		const index = read(tree, "tools/todo-mcp/src/tools/index.ts");
		assert.ok(index.includes('import { todoContract } from "@gentlemans-stack/todo-contracts"'));
		assert.ok(index.includes("router: todoContract"));
		assert.ok(read(tree, "tools/todo-mcp/src/errors.ts").includes("Set TODO_TOKEN in the MCP client config"));

		for (const file of tree.listChanges().filter(({ path }) => path.startsWith("tools/todo-mcp/"))) {
			const text = file.content.toString();
			assert.ok(!(text.includes("<%") || text.includes("replaced in")), `${file.path} has unrendered template text`);
			assert.ok(!text.includes("replaced in 2.3"), `${file.path} still has a skeleton stub`);
		}
	});

	it("generates the scope-filtered tools and the redaction the project configures", async () => {
		const tree = createTree();
		await mcpServerGenerator(tree, OPTIONS);

		const config = read(tree, "tools/todo-mcp/src/config.ts");
		assert.ok(config.includes('env.TODO_TOKEN_SCOPE?.trim() || "read"'), "the scope defaults to read");
		assert.ok(!config.includes('|| "write"'));
		assert.ok(read(tree, "tools/todo-mcp/README.md").includes("| `TODO_TOKEN_SCOPE` | no | `read` |"));

		const index = read(tree, "tools/todo-mcp/src/tools/index.ts");
		assert.ok(index.includes("export const EXCLUDED_TOOLS: readonly string[] = [];"));
		assert.ok(index.includes("export const HAND_WRITTEN_TOOLS: readonly string[] = [];"));
		assert.ok(index.includes("isIntentAllowed(tool.intent, scope)"), "hand-written tools follow the scope rule");

		const generate = read(tree, "tools/todo-mcp/src/tools/generate.ts");
		assert.ok(generate.includes('import { isIntentAllowed } from "./policy"'));
		assert.ok(generate.includes("isContractProcedure"));
		assert.ok(generate.includes('const WEB_TAG = "Web"'));
		assert.ok(generate.includes('io: "input"'));

		const policy = read(tree, "tools/todo-mcp/src/tools/policy.ts");
		assert.ok(policy.includes('import { isIntentAllowedForAccessToken } from "@gentlemans-stack/rbac-model"'));
		assert.ok(policy.includes("=== true"), "the policy fails closed");

		const redact = read(tree, "tools/todo-mcp/src/redact.ts");
		assert.ok(redact.includes("export const SECRET_FIELD_PATHS: readonly (readonly string[])[] = [];"));
		for (const name of ["collectSecrets", "redactSecrets", "scrubText"]) {
			assert.ok(redact.includes(`export const ${name} =`), name);
		}

		const server = read(tree, "tools/todo-mcp/src/server.ts");
		assert.ok(server.includes("ErrorCode.InvalidParams"), "an unknown tool name is a protocol error");
		assert.ok(read(tree, "tools/todo-mcp/src/main.ts").includes("scrubText(message"));
	});

	it("writes regular expressions that pass the generated project's lint", async () => {
		const tree = createTree();
		await mcpServerGenerator(tree, OPTIONS);

		assert.ok(read(tree, "tools/todo-mcp/src/config.ts").includes("/\\/(?:api|rpc)$/u"));
		assert.ok(read(tree, "tools/todo-mcp/src/errors.spec.ts").includes("/rate limit/iu"));
		assert.ok(read(tree, "tools/todo-mcp/src/tools/generate.ts").includes("(?<lower>[a-z0-9])(?<upper>[A-Z])/gu"));
	});

	it("renders the spec templates for the project's env prefix and API URL setting", async () => {
		const required = createTree();
		await mcpServerGenerator(required, OPTIONS);
		const requiredSpec = read(required, "tools/todo-mcp/src/config.spec.ts");
		assert.ok(requiredSpec.includes('import { ACCESS_TOKEN_PREFIX } from "@gentlemans-stack/user-model/access-token"'));
		assert.ok(requiredSpec.includes("TODO_TOKEN_SCOPE"));
		assert.ok(requiredSpec.includes("requires the API URL"));
		assert.ok(!requiredSpec.includes("DEFAULT_API_URL"));
		assert.ok(read(required, "tools/todo-mcp/src/errors.spec.ts").includes("TODO_API_URL"));
		assert.ok(read(required, "tools/todo-mcp/src/tools/generate.spec.ts").includes('vi.mock("./policy"'));

		const withDefault = createTree();
		await mcpServerGenerator(withDefault, { ...OPTIONS, defaultApiUrl: "https://api.todo.example" });
		const defaultSpec = read(withDefault, "tools/todo-mcp/src/config.spec.ts");
		assert.ok(defaultSpec.includes("DEFAULT_API_URL"));
		assert.ok(!defaultSpec.includes("requires the API URL"));
	});

	it("requires the API URL unless a default is given", async () => {
		const required = createTree();
		await mcpServerGenerator(required, OPTIONS);
		const requiredConfig = read(required, "tools/todo-mcp/src/config.ts");
		assert.ok(!requiredConfig.includes("DEFAULT_API_URL"));
		assert.ok(requiredConfig.includes("TODO_API_URL is not set"));

		const withDefault = createTree();
		await mcpServerGenerator(withDefault, { ...OPTIONS, defaultApiUrl: "https://api.todo.example/" });
		const defaultConfig = read(withDefault, "tools/todo-mcp/src/config.ts");
		assert.ok(defaultConfig.includes('export const DEFAULT_API_URL = "https://api.todo.example";'));
		assert.ok(defaultConfig.includes("env.TODO_API_URL || DEFAULT_API_URL"));
		assert.ok(read(withDefault, "tools/todo-mcp/README.md").includes("`https://api.todo.example`"));
	});

	it("rejects bad names and options", async () => {
		await assert.rejects(mcpServerGenerator(createTree(), { ...OPTIONS, name: "Bad_Name" }), LOWERCASE_ERROR);
		await assert.rejects(mcpServerGenerator(createTree(), { ...OPTIONS, envPrefix: "todo" }), ENV_PREFIX_ERROR);
		await assert.rejects(mcpServerGenerator(createTree(), { ...OPTIONS, contractsPackage: 'x"; evil' }), CONTRACTS_ERROR);
		await assert.rejects(mcpServerGenerator(createTree(), { ...OPTIONS, defaultApiUrl: 'ftp://x"' }), URL_ERROR);
	});

	it("rejects an existing project root", async () => {
		const tree = createTree();
		tree.write("tools/todo-mcp/package.json", "{}\n");
		await assert.rejects(mcpServerGenerator(tree, OPTIONS), EXISTS_ERROR);
	});
});

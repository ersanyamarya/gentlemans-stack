const path = require("node:path");
const { formatFiles, generateFiles, joinPathFragments, names } = require("@nx/devkit");
const {
	addRootTypeScriptReference,
	assertProjectRootAvailable,
	createProjectTsConfig,
	PROJECT_NAME_PATTERN,
	writeJson,
} = require("../shared/generator-utils");

// biome-ignore lint/correctness/noGlobalDirnameFilename: this generator is CommonJS, where import.meta is a syntax error
const FILES_DIR = path.join(__dirname, "files");
const ENV_PREFIX_PATTERN = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/;
const IDENTIFIER_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const MODULE_PATTERN = /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*(\/[A-Za-z0-9._-]+)*$/;
const API_URL_PATTERN = /^https?:\/\/[^\s"'`\\]+$/;
const TRAILING_SLASHES = /\/+$/;
const WORKSPACE_PARENTS = ["contracts", "models", "libs", "domains"];

const DEFAULT_CONTRACT_EXPORT = "mainServiceContract";

/** `@scope/pkg/sub/path` is the package `@scope/pkg`. */
const toPackageName = (specifier) =>
	specifier
		.split("/")
		.slice(0, specifier.startsWith("@") ? 2 : 1)
		.join("/");

/** The `contracts/x`, `models/y`, ... folder of a workspace package, so tsconfig.app.json can reference its tsconfig.lib.json. */
const findWorkspaceProject = (tree, packageName) => {
	for (const parent of WORKSPACE_PARENTS) {
		for (const child of tree.exists(parent) ? tree.children(parent) : []) {
			const packageJsonPath = `${parent}/${child}/package.json`;
			if (tree.exists(packageJsonPath) && JSON.parse(tree.read(packageJsonPath, "utf8")).name === packageName) {
				return `${parent}/${child}`;
			}
		}
	}
};

const assertMatches = (pattern, value, message) => {
	if (!pattern.test(value ?? "")) {
		throw new Error(message);
	}
};

const validate = (options) => {
	assertMatches(
		PROJECT_NAME_PATTERN,
		options.name,
		"name must use lowercase letters, numbers, and hyphens, and start with a letter."
	);
	assertMatches(ENV_PREFIX_PATTERN, options.envPrefix, "envPrefix must be UPPER_SNAKE_CASE, such as TODO or MY_APP.");
	assertMatches(
		MODULE_PATTERN,
		options.contractsPackage,
		"contractsPackage must be a package specifier such as @scope/todo-contracts."
	);
	assertMatches(
		MODULE_PATTERN,
		options.accessPolicyImport,
		"accessPolicyImport must be a module specifier such as @scope/rbac-model."
	);
	assertMatches(
		MODULE_PATTERN,
		options.tokenPrefixImport,
		"tokenPrefixImport must be a module specifier such as @scope/user-model."
	);
	assertMatches(IDENTIFIER_PATTERN, options.contractExport, "contractExport must be a valid identifier.");
	if (options.defaultApiUrl) {
		assertMatches(API_URL_PATTERN, options.defaultApiUrl, "defaultApiUrl must be an http(s) URL such as https://api.example.com.");
	}
};

const createTargets = (projectRoot) => ({
	build: {
		configurations: {
			development: {},
			production: { esbuildOptions: { outExtension: { ".js": ".js" }, sourcemap: false } },
		},
		defaultConfiguration: "production",
		executor: "@nx/esbuild:esbuild",
		options: {
			bundle: true,
			esbuildOptions: { outExtension: { ".js": ".js" }, sourcemap: true },
			format: ["cjs"],
			main: `${projectRoot}/src/main.ts`,
			outputPath: `${projectRoot}/dist`,
			platform: "node",
			tsConfig: `${projectRoot}/tsconfig.app.json`,
		},
		outputs: ["{options.outputPath}"],
	},
	"build-npm": {
		executor: "nx:run-commands",
		inputs: ["production", "^production"],
		options: { command: `node ${projectRoot}/scripts/build-npm.mjs` },
		outputs: ["{projectRoot}/dist-npm"],
	},
	"publish-npm": {
		configurations: { "dry-run": {}, release: { command: "npm publish" } },
		defaultConfiguration: "dry-run",
		dependsOn: ["build-npm"],
		executor: "nx:run-commands",
		options: { command: "npm publish --dry-run", cwd: `${projectRoot}/dist-npm` },
	},
});

const createPackageJson = ({ projectName, projectRoot, workspacePackages }) => ({
	dependencies: {
		"@modelcontextprotocol/sdk": "catalog:",
		"@orpc/client": "catalog:",
		"@orpc/contract": "catalog:",
		...Object.fromEntries([...workspacePackages].map((name) => [name, "workspace:*"])),
		evlog: "catalog:",
		zod: "catalog:",
	},
	devDependencies: { esbuild: "catalog:", vitest: "catalog:" },
	name: `@gentlemans-stack/${projectName}`,
	nx: { name: projectName, targets: createTargets(projectRoot) },
	private: true,
	version: "0.0.1",
});

const createVitestConfig = (projectName) => `import { defineConfig } from "vitest/config";

export default defineConfig({
	cacheDir: "../../node_modules/.vite/tools/${projectName}",
	root: import.meta.dirname,
	test: {
		environment: "node",
		globals: true,
		include: ["src/**/*.spec.ts"],
		name: "${projectName}",
		watch: false,
	},
});
`;

/**
 * Generates a stdio MCP server under tools/<name> that exposes an oRPC contract's procedures as tools. It authenticates with
 * a personal access token and calls the service's `/rpc` endpoint.
 */
async function mcpServerGenerator(tree, options) {
	validate({ ...options, contractExport: options.contractExport ?? DEFAULT_CONTRACT_EXPORT });
	const contractExport = options.contractExport ?? DEFAULT_CONTRACT_EXPORT;
	const defaultApiUrl = (options.defaultApiUrl ?? "").replace(TRAILING_SLASHES, "");

	const { fileName } = names(options.name);
	const projectRoot = joinPathFragments("tools", fileName);
	assertProjectRootAvailable(tree, projectRoot);

	const workspacePackages = new Set(
		[options.contractsPackage, options.accessPolicyImport, options.tokenPrefixImport].map(toPackageName)
	);
	const references = [...workspacePackages]
		.map((packageName) => findWorkspaceProject(tree, packageName))
		.filter(Boolean)
		.map((project) => ({ path: `../../${project}/tsconfig.lib.json` }));

	writeJson(tree, `${projectRoot}/package.json`, createPackageJson({ projectName: fileName, projectRoot, workspacePackages }));
	writeJson(
		tree,
		`${projectRoot}/tsconfig.json`,
		createProjectTsConfig([{ path: "./tsconfig.app.json" }, { path: "./tsconfig.spec.json" }])
	);
	writeJson(tree, `${projectRoot}/tsconfig.app.json`, {
		compilerOptions: { outDir: "dist", rootDir: "src", tsBuildInfoFile: "dist/tsconfig.app.tsbuildinfo", types: ["node"] },
		exclude: ["src/**/*.spec.ts"],
		extends: "../../tsconfig.base.json",
		include: ["src/**/*.ts"],
		references,
	});
	writeJson(tree, `${projectRoot}/tsconfig.spec.json`, {
		compilerOptions: {
			outDir: "./out-tsc/vitest",
			types: ["vitest/globals", "vitest/importMeta", "vite/client", "node", "vitest"],
		},
		extends: "../../tsconfig.base.json",
		include: ["vitest.config.mts", "src/**/*.spec.ts", "src/**/*.d.ts"],
		references: [{ path: "./tsconfig.app.json" }],
	});
	tree.write(`${projectRoot}/vitest.config.mts`, createVitestConfig(fileName));

	generateFiles(tree, FILES_DIR, projectRoot, {
		accessPolicyImport: options.accessPolicyImport,
		contractExport,
		contractsPackage: options.contractsPackage,
		defaultApiUrl,
		envPrefix: options.envPrefix,
		hasDefaultApiUrl: defaultApiUrl !== "",
		projectName: fileName,
		tokenPrefixImport: options.tokenPrefixImport,
	});

	addRootTypeScriptReference(tree, projectRoot);
	await formatFiles(tree);
}

module.exports = { mcpServerGenerator };

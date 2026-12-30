const { formatFiles, joinPathFragments, names, updateJson } = require("@nx/devkit");
const { libraryGenerator } = require("@nx/js");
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
	stackDependency,
	writeJson,
	formatWithBiome,
} = require("../shared/generator-utils");

const CONNECTOR_FACTORY = "connector-factory";
const connectorSuffixPattern = /-connector$/u;

const normalizeDependencies = (dependencies = []) => [...new Set(dependencies)].sort();

const getProjectName = (name) => {
	const { fileName } = names(name);
	if (fileName === CONNECTOR_FACTORY) {
		return fileName;
	}
	return `${fileName.replace(connectorSuffixPattern, "")}-connector`;
};

const createDependencies = (projectName, dependencies, factory) => ({
	...(projectName === CONNECTOR_FACTORY ? { evlog: "catalog:" } : { "@gentlemans-stack/connector-factory": factory.range }),
	...Object.fromEntries(normalizeDependencies(dependencies).map((dependency) => [dependency, "catalog:"])),
});

const createDevDependencies = (devDependencies) => ({
	"@types/node": "catalog:",
	...Object.fromEntries(normalizeDependencies(devDependencies).map((dependency) => [dependency, "catalog:"])),
	vitest: "catalog:",
});

const createVitestConfig = (projectName) => `import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/connectors/${projectName}",
	root: import.meta.dirname,
	test: {
		coverage: {
			enabled: true,
			exclude: ["**/*.d.ts", "**/*.spec.*"],
			include: ["src/**/*.ts"],
			provider: "v8" as const,
			reporter: ["text-summary"],
			thresholds: { branches: 80, functions: 80, lines: 80, statements: 80 },
		},
		environment: "node",
		globals: true,
		include: ["{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}"],
		name: "${projectName}",
		passWithNoTests: true,
		reporters: ["default"],
		watch: false,
	},
}));
`;

const createFactorySource = () => `import type { Log } from "evlog";

export const STATUSES = ["disconnected", "connected", "connecting", "disconnecting", "error", "reconnecting", "unknown"] as const;

export type Status = (typeof STATUSES)[number];

export type HealthCheck = {
	connected: boolean;
	details?: Record<string, unknown>;
	status: Status;
};

export type ConnectorInfo = {
	healthCheck: () => Promise<HealthCheck> | HealthCheck;
	name: string;
};

export type Connector<Connection = unknown> = {
	connect: () => Promise<ConnectorInfo> | ConnectorInfo;
	disconnect: () => Promise<void> | void;
	getConnection: () => Connection;
	getRefreshedConnection?: () => Promise<Connection>;
};

export type ConnectorFactory<ConnectorConfig = Record<string, unknown>, Connection = unknown> = (
	logger: Log,
	config: ConnectorConfig
) => Connector<Connection>;
`;

const createConnectorSource = (projectName) => {
	const connectorName = projectName.replace(connectorSuffixPattern, "");
	const { className } = names(connectorName);
	return `import type { ConnectorFactory } from "@gentlemans-stack/connector-factory";

export type ${className}Config = Record<string, unknown>;

export const create${className}Connector: ConnectorFactory<${className}Config> = () => {
	throw new Error("create${className}Connector is not implemented");
};
`;
};

// Without a spec the coverage thresholds fail on the first `nx test`; this one is replaced along with the placeholder.
const createSpecSource = (projectName) => {
	if (projectName === CONNECTOR_FACTORY) {
		return `import { describe, expect, it } from "vitest";
import { STATUSES } from "./connector-factory.js";

describe("STATUSES", () => {
	it("includes both ends of a connection's life", () => {
		expect(STATUSES).toEqual(expect.arrayContaining(["connected", "disconnected"]));
	});
});
`;
	}
	const { className } = names(projectName.replace(connectorSuffixPattern, ""));
	return `import { describe, expect, it } from "vitest";
import { create${className}Connector } from "./${projectName}.js";

describe("create${className}Connector", () => {
	it("is not implemented yet", () => {
		const logger = {} as Parameters<typeof create${className}Connector>[0];

		expect(() => create${className}Connector(logger, {})).toThrow("create${className}Connector is not implemented");
	});
});
`;
};

const createReadme = (scope, projectName) => {
	const connectorName = projectName.replace(connectorSuffixPattern, "");
	return `# ${scope}/${projectName}

Source-only ${connectorName} connector package.

Generated connector packages own one external resource lifecycle and depend on
\`@gentlemans-stack/connector-factory\` for the shared contract. Replace the generated implementation placeholder with the adapter's connect, health-check, access, and disconnect behavior.

## Commands

- \`pnpm nx typecheck ${projectName}\`
- \`pnpm nx test ${projectName}\`
`;
};

async function connectorGenerator(tree, options) {
	const projectName = getProjectName(options.name);
	const projectRoot = joinPathFragments("connectors", projectName);

	assertProjectRootAvailable(tree, projectRoot);
	ensureWorkspaceRoot(tree, "connectors");
	const scope = getProjectScope(tree);
	const packageName = `${scope}/${projectName}`;
	const factory = stackDependency(tree, "@gentlemans-stack/connector-factory");

	await libraryGenerator(tree, {
		bundler: "none",
		directory: projectRoot,
		importPath: packageName,
		linter: "none",
		name: projectName,
		skipFormat: true,
		unitTestRunner: "none",
		useProjectJson: false,
	});

	const sourceFile = `${projectRoot}/src/${projectName}.ts`;
	tree.delete(`${projectRoot}/src/index.ts`);
	tree.delete(`${projectRoot}/src/lib/${projectName}.ts`);
	tree.write(sourceFile, projectName === CONNECTOR_FACTORY ? createFactorySource() : createConnectorSource(projectName));
	tree.write(`${projectRoot}/src/${projectName}.spec.ts`, createSpecSource(projectName));
	tree.write(`${projectRoot}/README.md`, createReadme(scope, projectName));
	writeJson(
		tree,
		`${projectRoot}/tsconfig.json`,
		createProjectTsConfig([{ path: "./tsconfig.lib.json" }, { path: "./tsconfig.spec.json" }])
	);
	writeJson(
		tree,
		`${projectRoot}/tsconfig.lib.json`,
		createNodeLibraryTsConfig({
			exclude: ["src/**/*.spec.ts"],
			// A sibling connector is referenced relative to connectors/.
			references:
				projectName === CONNECTOR_FACTORY
					? []
					: factory.references.map(({ path }) => ({ path: path.replace("../../connectors/", "../") })),
		})
	);
	writeJson(
		tree,
		`${projectRoot}/tsconfig.spec.json`,
		createVitestSpecTsConfig({
			include: ["vitest.config.mts", "src/**/*.spec.ts", "src/**/*.d.ts"],
			references: [{ path: "./tsconfig.lib.json" }],
		})
	);
	tree.write(`${projectRoot}/vitest.config.mts`, createVitestConfig(projectName));

	updateJson(tree, `${projectRoot}/package.json`, (packageJson) => ({
		...packageJson,
		dependencies: createDependencies(projectName, options.dependencies, factory),
		devDependencies: createDevDependencies(options.devDependencies),
		exports: {
			".": { default: `./src/${projectName}.ts`, import: `./src/${projectName}.ts`, types: `./src/${projectName}.ts` },
			"./package.json": "./package.json",
		},
		main: `./src/${projectName}.ts`,
		name: packageName,
		nx: { name: projectName },
		types: `./src/${projectName}.ts`,
	}));

	ensureCatalogFor(tree, `${projectRoot}/package.json`);
	addRootDevDependencies(tree, ["@vitest/coverage-v8", "vitest"]);
	addRootTypeScriptReference(tree, projectRoot);
	await formatFiles(tree);
	return formatWithBiome(tree);
}

module.exports = { connectorGenerator };

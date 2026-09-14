const { formatFiles, joinPathFragments, names, updateJson } = require("@nx/devkit");
const { libraryGenerator } = require("@nx/js");

const CONNECTOR_FACTORY = "connector-factory";
const connectorSuffixPattern = /-connector$/;

const normalizeDependencies = (dependencies = []) => [...new Set(dependencies)].sort();

const getProjectName = (name) => {
	const { fileName } = names(name);
	if (fileName === CONNECTOR_FACTORY) {
		return fileName;
	}
	return `${fileName.replace(connectorSuffixPattern, "")}-connector`;
};

const createDependencies = (projectName, dependencies) => ({
	...(projectName === CONNECTOR_FACTORY ? { evlog: "catalog:" } : { "@gentlemans-stack/connector-factory": "workspace:*" }),
	...Object.fromEntries(normalizeDependencies(dependencies).map((dependency) => [dependency, "catalog:"])),
});

const createDevDependencies = (devDependencies) => ({
	"@types/node": "catalog:",
	...Object.fromEntries(normalizeDependencies(devDependencies).map((dependency) => [dependency, "catalog:"])),
	vitest: "catalog:",
});

const createTsConfig = () => ({
	extends: "../../tsconfig.base.json",
	files: [],
	include: [],
	references: [{ path: "./tsconfig.lib.json" }, { path: "./tsconfig.spec.json" }],
});

const createLibTsConfig = (projectName) => ({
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
	references: projectName === CONNECTOR_FACTORY ? [] : [{ path: "../connector-factory/tsconfig.lib.json" }],
});

const createSpecTsConfig = () => ({
	compilerOptions: {
		outDir: "./out-tsc/vitest",
		types: ["vitest/globals", "vitest/importMeta", "vite/client", "node", "vitest"],
	},
	extends: "../../tsconfig.base.json",
	include: ["vitest.config.mts", "src/**/*.spec.ts", "src/**/*.d.ts"],
	references: [{ path: "./tsconfig.lib.json" }],
});

const createVitestConfig = (projectName) => `import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/connectors/${projectName}",
	root: import.meta.dirname,
	test: {
		coverage: {
			provider: "v8" as const,
			reportsDirectory: "./test-output/vitest/coverage",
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

const createReadme = (projectName) => {
	const connectorName = projectName.replace(connectorSuffixPattern, "");
	return `# @gentlemans-stack/${projectName}

Source-only ${connectorName} connector package.

Generated connector packages own one external resource lifecycle and depend on
\`@gentlemans-stack/connector-factory\` for the shared contract. Replace the generated implementation placeholder with the adapter's connect, health-check, access, and disconnect behavior.

## Commands

- \`pnpm nx typecheck ${projectName}\`
- \`pnpm nx test ${projectName}\`
`;
};

const addRootTypeScriptReference = (tree, projectRoot) => {
	updateJson(tree, "tsconfig.json", (tsConfig) => ({
		...tsConfig,
		references: [...(tsConfig.references ?? []).filter(({ path }) => path !== `./${projectRoot}`), { path: `./${projectRoot}` }],
	}));
};

async function connectorGenerator(tree, options) {
	const projectName = getProjectName(options.name);
	const projectRoot = joinPathFragments("connectors", projectName);
	const packageName = `@gentlemans-stack/${projectName}`;

	if (tree.exists(projectRoot)) {
		throw new Error(`${projectRoot} already exists.`);
	}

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
	tree.write(`${projectRoot}/README.md`, createReadme(projectName));
	tree.write(`${projectRoot}/tsconfig.json`, `${JSON.stringify(createTsConfig(), null, 2)}\n`);
	tree.write(`${projectRoot}/tsconfig.lib.json`, `${JSON.stringify(createLibTsConfig(projectName), null, 2)}\n`);
	tree.write(`${projectRoot}/tsconfig.spec.json`, `${JSON.stringify(createSpecTsConfig(), null, 2)}\n`);
	tree.write(`${projectRoot}/vitest.config.mts`, createVitestConfig(projectName));

	updateJson(tree, `${projectRoot}/package.json`, (packageJson) => ({
		...packageJson,
		dependencies: createDependencies(projectName, options.dependencies),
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

	addRootTypeScriptReference(tree, projectRoot);
	await formatFiles(tree);
}

module.exports = { connectorGenerator };

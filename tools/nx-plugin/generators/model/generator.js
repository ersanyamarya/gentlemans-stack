const { formatFiles, joinPathFragments, names } = require("@nx/devkit");
const {
	addRootTypeScriptReference,
	assertProjectRootAvailable,
	createLibraryTsConfig,
	createProjectTsConfig,
	writeJson,
} = require("../shared/generator-utils");

const createPackageJson = (projectName) => ({
	dependencies: { zod: "catalog:" },
	devDependencies: { vitest: "catalog:" },
	exports: {
		".": { default: "./src/index.ts", import: "./src/index.ts", types: "./src/index.ts" },
		"./package.json": "./package.json",
	},
	main: "./src/index.ts",
	name: `@gentlemans-stack/${projectName}`,
	nx: { name: projectName },
	private: true,
	types: "./src/index.ts",
	version: "0.0.1",
});

const createModel = (className, propertyName) => `import { z } from "zod";

export const ${propertyName}IdSchema = z.string().min(1).meta({ id: "${className}Id" });

export const ${propertyName}Schema = z
	.object({
		id: ${propertyName}IdSchema,
	})
	.meta({ id: "${className}" });

export type ${className} = z.infer<typeof ${propertyName}Schema>;
`;

const createSpec = (className, propertyName) => `import { describe, expect, expectTypeOf, it } from "vitest";
import { type ${className}, ${propertyName}Schema } from "./${propertyName}-model";

describe("${propertyName}Schema", () => {
	it("parses the portable ${propertyName} representation", () => {
		const result = ${propertyName}Schema.parse({ id: "example-id" });

		expect(result).toEqual({ id: "example-id" });
		expectTypeOf(result).toEqualTypeOf<${className}>();
	});
});
`;

const createVitestConfig = (projectName) => `import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
	cacheDir: "../../node_modules/.vite/models/${projectName}",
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
		include: ["src/**/*.spec.ts"],
		name: "@gentlemans-stack/${projectName}",
		watch: false,
	},
}));
`;

const createReadme = (projectName, resourceName) => `# @gentlemans-stack/${projectName}

Browser-safe runtime schemas and inferred types for the portable **${resourceName}** representation.

This package may be shared by contracts, domains, services, and clients. Keep persistence, transport, and Node-only dependencies out of it.
`;

async function modelGenerator(tree, options) {
	const resourceName = names(options.name).fileName;
	const { className, propertyName } = names(resourceName);
	const projectName = `${resourceName}-model`;
	const projectRoot = joinPathFragments("models", projectName);

	assertProjectRootAvailable(tree, projectRoot);

	writeJson(tree, `${projectRoot}/package.json`, createPackageJson(projectName));
	writeJson(tree, `${projectRoot}/tsconfig.json`, createProjectTsConfig([{ path: "./tsconfig.lib.json" }]));
	writeJson(tree, `${projectRoot}/tsconfig.lib.json`, createLibraryTsConfig({ exclude: ["src/**/*.test.ts", "src/**/*.spec.ts"] }));
	tree.write(
		`${projectRoot}/src/index.ts`,
		`export { type ${className}, ${propertyName}IdSchema, ${propertyName}Schema } from "./${propertyName}-model";\n`
	);
	tree.write(`${projectRoot}/src/${propertyName}-model.ts`, createModel(className, propertyName));
	tree.write(`${projectRoot}/src/${propertyName}-model.spec.ts`, createSpec(className, propertyName));
	tree.write(`${projectRoot}/vitest.config.mts`, createVitestConfig(projectName));
	tree.write(`${projectRoot}/README.md`, createReadme(projectName, resourceName));

	addRootTypeScriptReference(tree, projectRoot);
	await formatFiles(tree);
}

module.exports = { modelGenerator };

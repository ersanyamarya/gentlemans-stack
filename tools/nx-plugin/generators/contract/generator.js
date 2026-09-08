const { formatFiles, joinPathFragments, names, updateJson } = require("@nx/devkit");

const addRootTypeScriptReference = (tree, projectRoot) => {
	updateJson(tree, "tsconfig.json", (tsConfig) => ({
		...tsConfig,
		references: [...(tsConfig.references ?? []), { path: `./${projectRoot}` }],
	}));
};

const createPackageJson = (projectName) => ({
	dependencies: {
		"@gentlemans-stack/app-errors": "workspace:*",
		"@orpc/contract": "catalog:",
		zod: "catalog:",
	},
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

const createTsConfig = () => ({
	extends: "../../tsconfig.base.json",
	files: [],
	include: [],
	references: [{ path: "./tsconfig.lib.json" }],
});

const createLibTsConfig = () => ({
	compilerOptions: {
		emitDeclarationOnly: true,
		outDir: "dist",
		rootDir: "src",
		tsBuildInfoFile: "dist/tsconfig.lib.tsbuildinfo",
		types: ["node"],
	},
	exclude: ["src/**/*.test.ts", "src/**/*.spec.ts"],
	extends: "../../tsconfig.base.json",
	include: ["src/**/*.ts"],
	references: [{ path: "../../libs/app-errors/tsconfig.lib.json" }],
});

const createContract = (
	resourceName,
	className,
	propertyName
) => `import { commonContractErrors, resourceNotFoundContractError } from "@gentlemans-stack/app-errors";
import { oc } from "@orpc/contract";
import { z } from "zod";

const ${propertyName}ZodSchema = z
	.object({
		id: z.string(),
	})
	.meta({ id: "${className}" });

const base = oc.errors(commonContractErrors);

const get = base
	.errors(resourceNotFoundContractError)
	.route({
		description: "Get a ${resourceName} by id.",
		method: "GET",
		path: "/{id}",
		summary: "Get ${resourceName}",
	})
	.input(z.object({ id: z.string() }))
	.output(${propertyName}ZodSchema);

export const ${propertyName}Contract = {
	get,
};
`;

const createReadme = (projectName, resourceName, className, propertyName) => `# @gentlemans-stack/${projectName}

oRPC contract for **${resourceName}**: the typed request/response surface a service implements and clients call against.

## What's in here

| File | Exports |
| --- | --- |
| ${resourceName}.contract.ts | ${propertyName}Contract |

The example ${className} schema and its single \`get\` procedure exist to demonstrate the pattern; replace them with the resource's real shape and procedures.

## Complete the contract

1. Model the resource with Zod schemas (mirror them into a Mongoose schema in a \`domain\` package if it needs persistence).
2. Add the remaining procedures the resource needs (create, list, update, delete, ...), each with \`.route(...)\`, \`.input(...)\`, and \`.output(...)\`.
3. Implement the contract's router in the consuming service's composition root.
`;

async function contractGenerator(tree, options) {
	const resourceName = names(options.name).fileName;
	const { className, propertyName } = names(resourceName);
	const projectName = `${resourceName}-contracts`;
	const projectRoot = joinPathFragments("libs", projectName);

	if (tree.exists(projectRoot)) {
		throw new Error(`${projectRoot} already exists.`);
	}

	tree.write(`${projectRoot}/package.json`, `${JSON.stringify(createPackageJson(projectName), null, 2)}\n`);
	tree.write(`${projectRoot}/tsconfig.json`, `${JSON.stringify(createTsConfig(), null, 2)}\n`);
	tree.write(`${projectRoot}/tsconfig.lib.json`, `${JSON.stringify(createLibTsConfig(), null, 2)}\n`);
	tree.write(
		`${projectRoot}/src/index.ts`,
		`/** biome-ignore-all lint/performance/noBarrelFile: This file exports the contract's public surface. */\n\nexport * from "./${resourceName}.contract";\n`
	);
	tree.write(`${projectRoot}/src/${resourceName}.contract.ts`, createContract(resourceName, className, propertyName));
	tree.write(`${projectRoot}/README.md`, createReadme(projectName, resourceName, className, propertyName));

	addRootTypeScriptReference(tree, projectRoot);
	await formatFiles(tree);
}

module.exports = { contractGenerator };

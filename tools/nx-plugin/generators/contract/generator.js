const { formatFiles, joinPathFragments, names } = require("@nx/devkit");
const {
	addRootTypeScriptReference,
	assertProjectRootAvailable,
	createLibraryTsConfig,
	createProjectTsConfig,
	ensureCatalogFor,
	ensureWorkspaceRoot,
	getProjectScope,
	stackDependency,
	writeJson,
} = require("../shared/generator-utils");

const createPackageJson = ({ contractKit, projectName, scope }) => ({
	dependencies: {
		"@gentlemans-stack/contract-kit": contractKit,
		"@orpc/contract": "catalog:",
		zod: "catalog:",
	},
	exports: {
		".": { default: "./src/index.ts", import: "./src/index.ts", types: "./src/index.ts" },
		"./package.json": "./package.json",
	},
	main: "./src/index.ts",
	name: `${scope}/${projectName}`,
	nx: { name: projectName },
	private: true,
	types: "./src/index.ts",
	version: "0.0.1",
});

const createContract = (
	resourceName,
	className,
	propertyName
) => `import { commonContractErrors, resourceNotFoundContractError } from "@gentlemans-stack/contract-kit/errors";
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

const createReadme = (scope, projectName, resourceName, className, propertyName) => `# ${scope}/${projectName}

oRPC contract for **${resourceName}**: the typed request/response surface a service implements and clients call against.

## What's in here

| File | Exports |
| --- | --- |
| ${resourceName}.contract.ts | ${propertyName}Contract |

The example ${className} schema and its single \`get\` procedure exist to demonstrate the pattern; replace them with the resource's real shape and procedures.

## Complete the contract

1. Generate or update \`models/${resourceName}-model\`, then compose its portable schemas into this contract.
2. Add the remaining procedures the resource needs (create, list, update, delete, ...), each with \`.route(...)\`, \`.input(...)\`, and \`.output(...)\`.
3. Implement the contract's router in the consuming service's composition root.
`;

async function contractGenerator(tree, options) {
	const resourceName = names(options.name).fileName;
	const { className, propertyName } = names(resourceName);
	const projectName = `${resourceName}-contracts`;
	const projectRoot = joinPathFragments("contracts", projectName);

	assertProjectRootAvailable(tree, projectRoot);
	ensureWorkspaceRoot(tree, "contracts");
	const scope = getProjectScope(tree);
	const contractKit = stackDependency(tree, "@gentlemans-stack/contract-kit");

	writeJson(tree, `${projectRoot}/package.json`, createPackageJson({ contractKit: contractKit.range, projectName, scope }));
	ensureCatalogFor(tree, `${projectRoot}/package.json`);
	writeJson(tree, `${projectRoot}/tsconfig.json`, createProjectTsConfig([{ path: "./tsconfig.lib.json" }]));
	writeJson(
		tree,
		`${projectRoot}/tsconfig.lib.json`,
		createLibraryTsConfig({
			exclude: ["src/**/*.test.ts", "src/**/*.spec.ts"],
			references: contractKit.references,
		})
	);
	tree.write(`${projectRoot}/src/index.ts`, `export * from "./${resourceName}.contract";\n`);
	tree.write(`${projectRoot}/src/${resourceName}.contract.ts`, createContract(resourceName, className, propertyName));
	tree.write(`${projectRoot}/README.md`, createReadme(scope, projectName, resourceName, className, propertyName));

	addRootTypeScriptReference(tree, projectRoot);
	await formatFiles(tree);
}

module.exports = { contractGenerator };

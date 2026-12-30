const { formatFiles, joinPathFragments, names } = require("@nx/devkit");
const {
	addRootTypeScriptReference,
	assertProjectRootAvailable,
	createLibraryTsConfig,
	createProjectTsConfig,
	ensureCatalogFor,
	ensureWorkspaceRoot,
	getProjectScope,
	pluralize,
	stackDependency,
	writeJson,
	formatWithBiome,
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

const createContract = (resourceName, className, propertyName, plural) => `// Generated example
import {
	commonContractErrors,
	resourceConflictContractError,
	resourceNotFoundContractError,
} from "@gentlemans-stack/contract-kit/errors";
import { oc } from "@orpc/contract";
import { z } from "zod";

export type ${className}ContractMeta = Readonly<{
	/** The procedure replays its first response when a call repeats an \`Idempotency-Key\` (\`createIdempotencyMiddleware\`). */
	idempotent?: boolean;
}>;

export const ${propertyName}Schema = z
	.object({
		id: z.string(),
		name: z.string(),
		ownerId: z.string(),
		/** Raised by every change. An update sends the version it read, and is refused when that is old. */
		version: z.number().int().min(0),
	})
	.meta({ id: "${className}" });

const idSchema = z.string().regex(/^[0-9a-fA-F]{24}$/u);
const nameSchema = z.string().trim().min(1);

export const create${className}InputSchema = z.object({ name: nameSchema }).meta({ id: "Create${className}Input" });
export const update${className}InputSchema = z
	.object({ id: idSchema, name: nameSchema, version: ${propertyName}Schema.shape.version })
	.meta({ id: "Update${className}Input" });

const base = oc.$meta<${className}ContractMeta>({}).errors(commonContractErrors);
const withNotFound = base.errors(resourceNotFoundContractError);

const create = base
	.errors(resourceConflictContractError)
	.route({
		description: "Create a ${resourceName}. Send an Idempotency-Key header to make retries safe.",
		method: "POST",
		path: "/${plural}",
		summary: "Create ${resourceName}",
	})
	.meta({ idempotent: true })
	.input(create${className}InputSchema)
	.output(${propertyName}Schema);

const get = withNotFound
	.route({
		description: "Get a ${resourceName} by id.",
		method: "GET",
		path: "/${plural}/{id}",
		summary: "Get ${resourceName}",
	})
	.input(z.object({ id: idSchema }))
	.output(${propertyName}Schema);

const update = withNotFound
	.errors(resourceConflictContractError)
	.route({
		description: "Change a ${resourceName}. Send the version that was read; an old one is refused.",
		method: "PATCH",
		path: "/${plural}/{id}",
		summary: "Update ${resourceName}",
	})
	.meta({ idempotent: true })
	.input(update${className}InputSchema)
	.output(${propertyName}Schema);

export const ${propertyName}Contract = {
	create,
	get,
	update,
};
`;

const createReadme = (scope, projectName, resourceName, className, propertyName) => `# ${scope}/${projectName}

oRPC contract for **${resourceName}**: the typed request/response surface a service implements and clients call against.

## What's in here

| File | Exports |
| --- | --- |
| ${resourceName}.contract.ts | ${propertyName}Contract, ${propertyName}Schema, create${className}InputSchema, update${className}InputSchema, ${className}ContractMeta |

The example has \`create\`, \`get\` and \`update\` for a record with \`id\`, \`name\`, \`ownerId\` and \`version\`. \`update\` takes the version
that was read, and \`create\` and \`update\` accept an \`Idempotency-Key\` header. Keep both when you replace the shape with the
resource's own.

While the comment \`Generated example\` stands at the top of this file and of the domain repository of the same name, the
\`deployable-service\` generator writes the handlers.

## Complete the contract

1. Generate or update \`models/${resourceName}-model\`, then compose its portable schemas into this contract.
2. Add the other procedures the resource needs (list, delete, ...), each with \`.route(...)\`, \`.input(...)\`, and \`.output(...)\`.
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
	tree.write(
		`${projectRoot}/src/${resourceName}.contract.ts`,
		createContract(resourceName, className, propertyName, options.plural ?? pluralize(resourceName))
	);
	tree.write(`${projectRoot}/README.md`, createReadme(scope, projectName, resourceName, className, propertyName));

	addRootTypeScriptReference(tree, projectRoot);
	await formatFiles(tree);
	return formatWithBiome(tree);
}

module.exports = { contractGenerator };

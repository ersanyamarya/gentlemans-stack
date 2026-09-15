const { updateJson } = require("@nx/devkit");

const VITEST_TYPES = ["vitest/globals", "vitest/importMeta", "vite/client", "node", "vitest"];

const assertProjectRootAvailable = (tree, projectRoot) => {
	if (tree.exists(projectRoot)) {
		throw new Error(`${projectRoot} already exists.`);
	}
};

const addRootTypeScriptReference = (tree, projectRoot) => {
	updateJson(tree, "tsconfig.json", (tsConfig) => {
		const reference = { path: `./${projectRoot}` };
		const references = tsConfig.references ?? [];
		return references.some(({ path }) => path === reference.path)
			? tsConfig
			: { ...tsConfig, references: [...references, reference] };
	});
};

const createProjectTsConfig = (references, compilerOptions) => ({
	...(compilerOptions ? { compilerOptions } : {}),
	extends: "../../tsconfig.base.json",
	files: [],
	include: [],
	references,
});

const createLibraryTsConfig = ({ exclude, references = [], types }) => ({
	compilerOptions: {
		emitDeclarationOnly: true,
		outDir: "dist",
		rootDir: "src",
		tsBuildInfoFile: "dist/tsconfig.lib.tsbuildinfo",
		...(types ? { types } : {}),
	},
	exclude,
	extends: "../../tsconfig.base.json",
	include: ["src/**/*.ts"],
	references,
});

const createNodeLibraryTsConfig = ({ exclude, references = [] }) => createLibraryTsConfig({ exclude, references, types: ["node"] });

const createVitestSpecTsConfig = ({ include, references = [] }) => ({
	compilerOptions: {
		outDir: "./out-tsc/vitest",
		types: VITEST_TYPES,
	},
	extends: "../../tsconfig.base.json",
	include,
	...(references.length > 0 ? { references } : {}),
});

const writeJson = (tree, path, value) => {
	tree.write(path, `${JSON.stringify(value, null, 2)}\n`);
};

module.exports = {
	addRootTypeScriptReference,
	assertProjectRootAvailable,
	createLibraryTsConfig,
	createNodeLibraryTsConfig,
	createProjectTsConfig,
	createVitestSpecTsConfig,
	writeJson,
};

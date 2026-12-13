const { updateJson } = require("@nx/devkit");

const PROJECT_NAME_PATTERN = /^[a-z][a-z0-9-]*$/u;
const ORG_ID_PATTERN = /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)+$/u;
const FALLOW_CONFIG = ".fallowrc.json";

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

/**
 * Validates the shared `--platform` / `--deploy` options. `--deploy=cloud-run` runs the `platforms/gcp/cloud-run` scripts,
 * so it needs `--platform=gcp`; the core stays cloud-free when both are `none`.
 */
const resolvePlatformOptions = ({ deploy = "none", platform = "none" }) => {
	if (deploy === "cloud-run" && platform !== "gcp") {
		throw new Error("--deploy=cloud-run requires --platform=gcp.");
	}
	return { usesCloudRun: deploy === "cloud-run", usesGcp: platform === "gcp" };
};

const toTitle = (fileName) =>
	fileName
		.split("-")
		.map((word) => word[0].toUpperCase() + word.slice(1))
		.join(" ");

/** Flutter apps have no package.json, so fallow's `apps/*` workspace glob needs each one listed as ignored. */
const updateFallowIgnore = (tree, { add, remove }) => {
	if (!tree.exists(FALLOW_CONFIG)) {
		return;
	}
	updateJson(tree, FALLOW_CONFIG, (config) => {
		const patterns = (config.ignorePatterns ?? []).filter((pattern) => pattern !== remove);
		return { ...config, ignorePatterns: add && !patterns.includes(add) ? [...patterns, add] : patterns };
	});
};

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
	ORG_ID_PATTERN,
	PROJECT_NAME_PATTERN,
	resolvePlatformOptions,
	toTitle,
	updateFallowIgnore,
	writeJson,
};

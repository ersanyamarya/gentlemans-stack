const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { existsSync, readFileSync } = require("node:fs");
const { updateJson } = require("@nx/devkit");

const PROJECT_NAME_PATTERN = /^[a-z][a-z0-9-]*$/u;
const ORG_ID_PATTERN = /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)+$/u;
const FALLOW_CONFIG = ".fallowrc.json";
const PROJECT_CONFIG = "gentlemans-stack.config.json";
const WORKSPACE_FILE = "pnpm-workspace.yaml";
const SCOPE_PATTERN = /^@[a-z0-9][a-z0-9._-]*$/u;
// The folders a stack package can live in when the generator runs inside a stack workspace.
const STACK_FOLDERS = ["libs", "connectors", "models", "platforms/gcp", "tools"];

// biome-ignore lint/correctness/noGlobalDirnameFilename: this file is CommonJS, where import.meta is a syntax error
const SHARED_DIR = __dirname;
/** The plugin and the stack packages are released together, so this is also their version. */
const STACK_VERSION = require("../../package.json").version;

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
		return references.some((existing) => existing.path === reference.path)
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

const writeJson = (tree, filePath, value) => {
	tree.write(filePath, `${JSON.stringify(value, null, 2)}\n`);
};

const readTreeJson = (tree, filePath) => (tree.exists(filePath) ? JSON.parse(tree.read(filePath, "utf8")) : {});

/** The npm scope new packages get, such as `@acme`: from the project's config, else from the root package name. */
const CONSONANT_Y = /[^aeiou]y$/u;
const SIBILANT_END = /(?:s|x|z|ch|sh)$/u;

/** The plural of a resource name, for route paths and collections. Irregular words are given by the caller. */
const pluralize = (name) => {
	if (CONSONANT_Y.test(name)) {
		return `${name.slice(0, -1)}ies`;
	}
	return SIBILANT_END.test(name) ? `${name}es` : `${name}s`;
};

const getProjectScope = (tree) => {
	const { scope } = readTreeJson(tree, PROJECT_CONFIG);
	if (scope !== undefined) {
		if (!SCOPE_PATTERN.test(scope)) {
			throw new Error(`"scope" in ${PROJECT_CONFIG} must be an npm scope such as "@acme".`);
		}
		return scope;
	}
	const [rootScope, rest] = (readTreeJson(tree, "package.json").name ?? "").split("/");
	if (rest && SCOPE_PATTERN.test(rootScope)) {
		return rootScope;
	}
	throw new Error(
		`Cannot tell the project's npm scope. Set "scope" (such as "@acme") in ${PROJECT_CONFIG}, or name the root package.json "@acme/source".`
	);
};

/** The folder of a package that is part of this workspace, or undefined. */
const findStackFolder = (tree, packageName) => {
	const shortName = packageName.slice(packageName.indexOf("/") + 1);
	return STACK_FOLDERS.map((folder) => `${folder}/${shortName}`).find(
		(folder) => readTreeJson(tree, `${folder}/package.json`).name === packageName
	);
};

/**
 * How a new project depends on a stack package: `workspace:*` and a tsconfig reference (from a project two folders deep)
 * when the package is in the workspace, otherwise the plugin's version from npm and no reference.
 */
const stackDependency = (tree, packageName) => {
	const folder = findStackFolder(tree, packageName);
	return folder
		? { range: "workspace:*", references: [{ path: `../../${folder}/tsconfig.lib.json` }] }
		: { range: `^${STACK_VERSION}`, references: [] };
};

/** The versions the stack uses. The package build writes them; run from source, there are none and nothing is added. */
const loadVersions = () => {
	try {
		return JSON.parse(readFileSync(path.join(SHARED_DIR, "versions.json"), "utf8"));
	} catch (error) {
		if (error.code === "ENOENT") {
			return {};
		}
		throw error;
	}
};

const CATALOG_LINE = /^catalog:\s*(?:\{\s*\}\s*)?(?:#.*)?$/u;
const CATALOG_ENTRY = /^\s+(?:"(?<quoted>[^"]+)"|'(?<single>[^']+)'|(?<bare>[^\s:'"#]+)):/u;
const INDENTED = /^\s+\S/u;
const TOP_LEVEL = /^[^\s#]/u;
const NEEDS_QUOTES = /^[*>&!%@`{[|#"'?-]/u;
const EMPTY_BLOCK = /\{\s*\}/u;
const TRAILING_NEWLINES = /\n*$/u;
const LIST_DASH = /^\s*-\s*/u;
const QUOTES = /["']/gu;

/**
 * Add the missing names to the `catalog:` of pnpm-workspace.yaml. It edits lines, so existing entries, their versions and
 * the comments stay as they are.
 */
const ensureCatalog = (tree, packageNames, versions = loadVersions()) => {
	const source = tree.exists(WORKSPACE_FILE) ? tree.read(WORKSPACE_FILE, "utf8") : "";
	const lines = source.replace(TRAILING_NEWLINES, "").split("\n");
	let start = lines.findIndex((line) => CATALOG_LINE.test(line));
	if (start === -1 && lines.some((line) => line.startsWith("catalog:"))) {
		throw new Error(`Write the "catalog:" of ${WORKSPACE_FILE} as a block, one package per line.`);
	}
	let end = lines.findIndex((line, index) => index > start && TOP_LEVEL.test(line));
	end = end === -1 ? lines.length : end;
	const block = start === -1 ? [] : lines.slice(start + 1, end);
	const present = new Set(
		block.flatMap((line) => {
			const groups = CATALOG_ENTRY.exec(line)?.groups;
			return groups ? [groups.quoted ?? groups.single ?? groups.bare] : [];
		})
	);
	const added = [...new Set(packageNames)]
		.filter((name) => versions[name] && !present.has(name))
		.sort()
		.map((name) => {
			const key = name.startsWith("@") ? JSON.stringify(name) : name;
			const version = NEEDS_QUOTES.test(versions[name]) ? JSON.stringify(versions[name]) : versions[name];
			return `  ${key}: ${version}`;
		});
	if (added.length === 0) {
		return;
	}
	if (start === -1) {
		start = lines.length === 1 && lines[0] === "" ? 0 : lines.length + 1;
		lines.splice(0, lines.length, ...(start === 0 ? [] : [...lines, ""]), "catalog:", ...added);
	} else {
		lines[start] = lines[start].replace(EMPTY_BLOCK, "").trimEnd();
		const lastEntry = block.findLastIndex((line) => INDENTED.test(line));
		lines.splice(start + 2 + lastEntry, 0, ...added);
	}
	tree.write(WORKSPACE_FILE, `${lines.join("\n")}\n`);
};

/** Every `catalog:` dependency of a generated package gets an entry in the workspace's catalog. */
const ensureCatalogFor = (tree, packageJsonPath, versions) => {
	const { dependencies = {}, devDependencies = {} } = readTreeJson(tree, packageJsonPath);
	const names = Object.entries({ ...dependencies, ...devDependencies })
		.filter(([, range]) => range === "catalog:")
		.map(([name]) => name);
	ensureCatalog(tree, names, versions);
};

/** Add the root dev dependencies that generated targets need. One that is already listed keeps its version. */
const addRootDevDependencies = (tree, packageNames, versions = loadVersions()) => {
	const { dependencies = {}, devDependencies = {} } = readTreeJson(tree, "package.json");
	const missing = packageNames.filter((name) => !(dependencies[name] || devDependencies[name]));
	const added = missing.flatMap((name) => {
		const version = name.startsWith("@gentlemans-stack/") ? `^${STACK_VERSION}` : versions[name];
		return version ? [[name, version]] : [];
	});
	if (added.length === 0) {
		return;
	}
	updateJson(tree, "package.json", (packageJson) => ({
		...packageJson,
		devDependencies: Object.fromEntries(
			Object.entries({ ...packageJson.devDependencies, ...Object.fromEntries(added) }).sort(([left], [right]) =>
				left.localeCompare(right)
			)
		),
	}));
};

const ROOT_TSCONFIG_BASE = {
	compilerOptions: {
		composite: true,
		declarationMap: true,
		emitDeclarationOnly: true,
		importHelpers: true,
		isolatedModules: true,
		lib: ["es2022"],
		module: "nodenext",
		moduleResolution: "nodenext",
		noEmitOnError: true,
		noFallthroughCasesInSwitch: true,
		noImplicitOverride: true,
		noImplicitReturns: true,
		noUnusedLocals: true,
		skipLibCheck: true,
		strict: true,
		target: "es2022",
	},
};

/** The root files a new project needs under `folder/`: create what is missing, and fail for a missing package.json. */
const ensureWorkspaceRoot = (tree, folder) => {
	if (!tree.exists("package.json")) {
		throw new Error("package.json is required at the workspace root.");
	}
	if (!tree.exists("tsconfig.base.json")) {
		writeJson(tree, "tsconfig.base.json", ROOT_TSCONFIG_BASE);
	}
	if (!tree.exists("tsconfig.json")) {
		writeJson(tree, "tsconfig.json", { compileOnSave: false, extends: "./tsconfig.base.json", files: [], references: [] });
	}
	const pattern = `${folder}/*`;
	const source = tree.exists(WORKSPACE_FILE) ? tree.read(WORKSPACE_FILE, "utf8") : "";
	const lines = source.replace(TRAILING_NEWLINES, "").split("\n");
	if (lines.some((line) => line.replace(LIST_DASH, "").replace(QUOTES, "").trim() === pattern)) {
		return;
	}
	const start = lines.indexOf("packages:");
	if (start === -1) {
		lines.splice(0, lines.length, "packages:", `  - "${pattern}"`, ...(source.trim() ? ["", ...lines] : []));
	} else {
		lines.splice(start + 1, 0, `  - "${pattern}"`);
	}
	tree.write(WORKSPACE_FILE, `${lines.join("\n")}\n`);
};

/**
 * The generator task that leaves the written files as the workspace's Biome wants them, so `pnpm verify` passes right after a
 * generator. A workspace without Biome keeps them as they are.
 */
const formatWithBiome = (tree) => {
	const files = tree
		.listChanges()
		.filter(({ path: file, type }) => type !== "DELETE" && !file.endsWith("pnpm-lock.yaml"))
		.map(({ path: file }) => file);
	return () => {
		const biome = path.join(tree.root, "node_modules/.bin/biome");
		if (!(files.length > 0 && existsSync(biome))) {
			return;
		}
		try {
			execFileSync(biome, ["check", "--write", "--files-ignore-unknown=true", "--no-errors-on-unmatched", ...files], {
				cwd: tree.root,
				stdio: "ignore",
			});
		} catch {
			// What Biome cannot fix itself is for `pnpm check` to report.
		}
	};
};

module.exports = {
	formatWithBiome,
	pluralize,
	addRootDevDependencies,
	addRootTypeScriptReference,
	assertProjectRootAvailable,
	createLibraryTsConfig,
	createNodeLibraryTsConfig,
	createProjectTsConfig,
	createVitestSpecTsConfig,
	ensureCatalog,
	ensureCatalogFor,
	ensureWorkspaceRoot,
	findStackFolder,
	getProjectScope,
	ORG_ID_PATTERN,
	PROJECT_NAME_PATTERN,
	readTreeJson,
	resolvePlatformOptions,
	STACK_VERSION,
	stackDependency,
	toTitle,
	updateFallowIgnore,
	writeJson,
};

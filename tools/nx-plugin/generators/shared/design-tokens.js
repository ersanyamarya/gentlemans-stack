/**
 * The project's `ui-libs/design-tokens`: check that it can be generated from, write a starter one (the stack's tokens and
 * fonts, which the project then owns) where there is none, and run its generator.
 */
const { execFileSync } = require("node:child_process");
const { existsSync, readFileSync } = require("node:fs");
const path = require("node:path");
const { addRootDevDependencies, ensureWorkspaceRoot, getProjectScope, readTreeJson, writeJson } = require("./generator-utils");

const TOKENS_DIR = "ui-libs/design-tokens";
const TOKENS_FILE = `${TOKENS_DIR}/src/tokens.json`;
const OWN_GENERATOR = `${TOKENS_DIR}/scripts/generate.mjs`;

// biome-ignore lint/correctness/noGlobalDirnameFilename: this file is CommonJS, where import.meta is a syntax error
const SHARED_DIR = __dirname;

/** The published plugin carries the starter files beside `generators/`; run from source they are the stack's own. */
const findStarterDir = () =>
	[path.join(SHARED_DIR, "../..", TOKENS_DIR), path.join(SHARED_DIR, "../../../..", TOKENS_DIR)].find((folder) =>
		existsSync(path.join(folder, "src/tokens.json"))
	);

/** Throws, before anything is written, when the project has design tokens that nothing here can generate from. */
const assertDesignTokens = (tree) => {
	if (!tree.exists(TOKENS_DIR)) {
		return;
	}
	if (!tree.exists(TOKENS_FILE)) {
		throw new Error(
			`Cannot generate design tokens: ${TOKENS_DIR} has no src/tokens.json. Add it, or remove the folder to get a starter one.`
		);
	}
	const { nx } = readTreeJson(tree, `${TOKENS_DIR}/package.json`);
	if (!(tree.exists(OWN_GENERATOR) || nx?.targets?.generate)) {
		throw new Error(
			`Cannot generate design tokens: ${TOKENS_DIR} has no scripts/generate.mjs and no "generate" target. Add the target "stack-scripts design-tokens" to its package.json.`
		);
	}
};

/** The project's tokens, or the starter ones it is about to get. */
const readDesignTokens = (tree) =>
	JSON.parse(
		tree.exists(TOKENS_FILE) ? tree.read(TOKENS_FILE, "utf8") : readFileSync(path.join(findStarterDir(), "src/tokens.json"), "utf8")
	);

const tokensTarget = (command, extraInputs) => ({
	cache: true,
	command,
	inputs: ["{projectRoot}/src/tokens.json", "{projectRoot}/fonts/*", "{workspaceRoot}/apps/*/pubspec.yaml", ...extraInputs],
});

/** Write a starter `ui-libs/design-tokens` unless the project has its own. */
const ensureDesignTokens = (tree) => {
	assertDesignTokens(tree);
	if (tree.exists(TOKENS_DIR)) {
		return;
	}
	const starter = findStarterDir();
	const source = readFileSync(path.join(starter, "src/tokens.json"), "utf8");
	const fontFiles = Object.values(JSON.parse(source).font).flatMap((font) => font.files.map(({ file }) => file));
	tree.write(TOKENS_FILE, source);
	for (const file of [...fontFiles, "LICENSES.txt"]) {
		tree.write(`${TOKENS_DIR}/fonts/${file}`, readFileSync(path.join(starter, "fonts", file)));
	}
	ensureWorkspaceRoot(tree, "ui-libs");
	writeJson(tree, `${TOKENS_DIR}/package.json`, {
		exports: { "./package.json": "./package.json", "./tokens.json": "./src/tokens.json" },
		name: `${getProjectScope(tree)}/design-tokens`,
		nx: {
			name: "design-tokens",
			targets: {
				generate: {
					...tokensTarget("stack-scripts design-tokens", []),
					outputs: [
						"{workspaceRoot}/ui-libs/*/src/styles/tokens.css",
						"{workspaceRoot}/docs/design-tokens.md",
						"{workspaceRoot}/apps/*/lib/core/theme/app_tokens.g.dart",
						"{workspaceRoot}/apps/*/assets/fonts",
						"{projectRoot}/fonts/*.woff2",
					],
				},
				"generate-check": tokensTarget("stack-scripts design-tokens --check", [
					"{workspaceRoot}/apps/*/lib/core/theme/app_tokens.g.dart",
					"{workspaceRoot}/ui-libs/*/src/styles/tokens.css",
					"{workspaceRoot}/docs/design-tokens.md",
				]),
			},
		},
		private: true,
		type: "module",
		version: "0.0.1",
	});
	addRootDevDependencies(tree, ["@gentlemans-stack/scripts"]);
};

/** Run the generator of a workspace on disk: its own script when it has one, otherwise the published command. */
const runTokenGenerator = (root) => {
	const own = path.join(root, OWN_GENERATOR);
	const [command, args] = existsSync(own)
		? ["node", [own]]
		: [path.join(root, "node_modules/.bin/stack-scripts"), ["design-tokens"]];
	execFileSync(command, args, { cwd: root, stdio: "inherit" });
};

module.exports = { assertDesignTokens, ensureDesignTokens, readDesignTokens, runTokenGenerator };

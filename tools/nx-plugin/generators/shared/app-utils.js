/** What the app generators share to work both in the stack's own workspace and in a project that only installs the plugin. */
const { findStackFolder, readTreeJson } = require("./generator-utils");

/** The stack's own workspace, or a project that still holds a copy of its server libraries. */
const isStackWorkspace = (tree) => findStackFolder(tree, "@gentlemans-stack/server-setup") !== undefined;

/** A target's command: the script file when the workspace has it, otherwise the command of `@gentlemans-stack/scripts`. */
const scriptCommand = (tree, { command, file, prefix = "" }) =>
	tree.exists(file) ? `node ${prefix}${file}` : `stack-scripts ${command}`;

/** `@nx/vite/plugin` infers a `dev` target; a project without it needs one written out. */
const infersViteTargets = (tree) =>
	(readTreeJson(tree, "nx.json").plugins ?? []).some((entry) => (entry.plugin ?? entry) === "@nx/vite/plugin");

/**
 * In the stack, `@nx/vite` supplies the executor of a target that only has `options.command`. Without it Nx runs nothing and
 * reports success, so a project outside gets the executor written out.
 */
const runnableTargets = (tree, targets) =>
	isStackWorkspace(tree)
		? targets
		: Object.fromEntries(
				Object.entries(targets).map(([name, target]) => [
					name,
					target.options?.command && !target.executor ? { executor: "nx:run-commands", ...target } : target,
				])
			);

module.exports = { infersViteTargets, isStackWorkspace, runnableTargets, scriptCommand };

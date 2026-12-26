/**
 * Drop dependencies nothing uses any more, after `init-project` deletes projects or files: from the root `package.json`,
 * the pnpm catalog, `allowBuilds`, patches and `.fallowrc.json`.
 *
 * Used by: `init-project.mjs`.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const REGEX_CHARS = /[.*+?^${}()|[\]\\]/gu;
const PATCH_PATH = /patches\/[^\s'"]+/u;
const TRAILING_COMMA = /,(?<closing>\s*[\]}])/gu;
// The root's own typechecks and build scripts run it, so it stays when the last project that listed it goes.
const ROOT_TOOLS = new Set(["typescript"]);

const escapeRegex = (text) => text.replace(REGEX_CHARS, "\\$&");

/** Lines of `text` that name one of `names` as a key (`name:`, `"name@1": …`) or as a list item (`- name@1`). */
const namesEntry = (names) => (line) =>
	names.some(
		(name) =>
			new RegExp(`^\\s+['"]?${escapeRegex(name)}(@[^'":]*)?['"]?:\\s`, "u").test(line) ||
			new RegExp(`^\\s*- ['"]?${escapeRegex(name)}@`, "u").test(line)
	);

/**
 * `files` are the repo's file paths, relative to `root`; ones already deleted are skipped. A candidate another workspace
 * package still lists is kept. Returns the files changed and the patch files deleted.
 */
export const dropUnusedDependencies = ({ candidates, files, root }) => {
	const read = (path) => readFileSync(join(root, path), "utf8");
	const others = files
		.filter(
			(file) =>
				file !== "package.json" && file.endsWith("/package.json") && !file.includes("node_modules") && existsSync(join(root, file))
		)
		.map((file) => JSON.parse(read(file)));
	const usedElsewhere = (name) =>
		others.some((pkg) => [pkg.dependencies, pkg.devDependencies, pkg.peerDependencies].some((group) => group && name in group));
	const dropped = [...new Set(candidates)].filter((name) => !(ROOT_TOOLS.has(name) || usedElsewhere(name)));
	const deleted = [];
	const edited = [];
	const edit = (path, change) => {
		if (!existsSync(join(root, path))) {
			return;
		}
		const before = read(path);
		const after = change(before);
		if (after !== before) {
			writeFileSync(join(root, path), after);
			edited.push(path);
		}
	};

	edit("package.json", (text) => {
		const pkg = JSON.parse(text);
		let changed = false;
		for (const group of [pkg.dependencies, pkg.devDependencies]) {
			for (const name of dropped) {
				if (group && name in group) {
					delete group[name];
					changed = true;
				}
			}
		}
		return changed ? `${JSON.stringify(pkg, null, 2)}\n` : text;
	});
	edit("pnpm-workspace.yaml", (text) => {
		const isEntry = namesEntry(dropped);
		const lines = text.split("\n");
		// An unused patch makes pnpm refuse to install, so the patch file goes with its entry.
		for (const line of lines.filter((entry) => isEntry(entry) && entry.includes("patches/"))) {
			const patch = PATCH_PATH.exec(line)?.[0];
			if (patch) {
				rmSync(join(root, patch), { force: true });
				deleted.push(patch);
			}
		}
		return lines.filter((line) => !isEntry(line)).join("\n");
	});
	edit(".fallowrc.json", (text) => {
		const lines = text.split("\n");
		const kept = lines.filter((line) => !dropped.some((name) => line.trim() === `"${name}",` || line.trim() === `"${name}"`));
		return kept.length === lines.length ? text : kept.join("\n").replace(TRAILING_COMMA, "$1");
	});
	return { deleted, edited };
};

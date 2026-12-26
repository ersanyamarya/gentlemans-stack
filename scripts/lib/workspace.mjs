/** Read the pnpm workspace: its root, its `catalog:` ranges and its packages. */
import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const OUTER_QUOTES = /^["']|["']$/gu;
const PACKAGE_PATTERN = /^\s*-\s*["']?(?<pattern>[^"'#\s]+)["']?/u;
const TOP_LEVEL_KEY = /^\S/u;
const TRAILING_COMMENT = /\s+#.*$/u;
const ENTRY = /^\s+(?:"(?<quoted>[^"]+)"|'(?<single>[^']+)'|(?<bare>[^\s:'"]+)):\s*(?<value>.+?)\s*$/u;

export const findWorkspaceRoot = (from) => {
	if (existsSync(join(from, "pnpm-workspace.yaml"))) {
		return from;
	}
	const parent = dirname(from);
	if (parent === from) {
		throw new Error("No pnpm-workspace.yaml above the package.");
	}
	return findWorkspaceRoot(parent);
};

/** The lines of one top-level block of pnpm-workspace.yaml. */
const block = (root, key) => {
	const lines = readFileSync(join(root, "pnpm-workspace.yaml"), "utf8").split("\n");
	const start = lines.indexOf(`${key}:`);
	if (start === -1) {
		return [];
	}
	const end = lines.findIndex((line, index) => index > start && TOP_LEVEL_KEY.test(line) && !line.startsWith("#"));
	return lines.slice(start + 1, end === -1 ? undefined : end);
};

export const catalogOf = (root) =>
	new Map(
		block(root, "catalog").flatMap((line) => {
			const groups = line.trimStart().startsWith("#") ? undefined : ENTRY.exec(line)?.groups;
			if (!groups) {
				return [];
			}
			const value = groups.value.replace(TRAILING_COMMENT, "").replace(OUTER_QUOTES, "");
			return [[groups.quoted ?? groups.single ?? groups.bare, value]];
		})
	);

/** Every workspace package by name, with its folder and manifest. A `!` pattern leaves its matches out. */
export const workspacePackages = (root) => {
	const patterns = block(root, "packages").flatMap((line) => PACKAGE_PATTERN.exec(line)?.groups.pattern ?? []);
	const exclude = [
		"**/node_modules/**",
		...patterns.filter((pattern) => pattern.startsWith("!")).map((pattern) => `${pattern.slice(1)}/package.json`),
	];
	const packages = new Map();
	for (const pattern of patterns.filter((entry) => !entry.startsWith("!"))) {
		for (const file of globSync(`${pattern}/package.json`, { cwd: root, exclude })) {
			const manifest = JSON.parse(readFileSync(join(root, file), "utf8"));
			packages.set(manifest.name ?? file, { dir: join(root, dirname(file)), manifest });
		}
	}
	return packages;
};

/**
 * Swap the source of the stack's published packages for the packages on npm: delete their folders, point every `workspace:`
 * range on them at the pnpm catalog, pin them there to the stack's version, and drop the root tsconfig references, workspace
 * globs and layer zones that named the folders. The tools among them become root dev dependencies, so their generators and
 * commands still run.
 *
 * Used by: `scripts/project/init-project.mjs`.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { workspacePackages } from "../../lib/workspace.mjs";
import { toCatalogRanges } from "./package-ranges.mjs";

const PUBLISH_TAG = "publish:npm";
/** Published packages a project uses without importing them: generators, brand drawing, shipped scripts and capture. */
const TOOLS = ["brand-assets", "capture", "nx-plugin", "scripts"];
const GLOB_LINE = /^\s*- ["'](?<glob>[^"']+)["']\s*$/u;
const MARKDOWN_LINK = /\]\((?<target>[^)\s]+)\)/gu;
const CODE_SPAN = /`(?<code>[^`\n]+)`/gu;
const SKIPPED_DIRS = new Set([".git", ".nx", "node_modules", "dist"]);

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

/** `{ dir, name }` of every package tagged for npm. Read it before the publish tags are removed. */
export const publishedPackages = (root) =>
	[...workspacePackages(root).values()]
		.filter(({ dir }) => existsSync(join(dir, "project.json")) && readJson(join(dir, "project.json")).tags?.includes(PUBLISH_TAG))
		.map(({ dir, manifest }) => ({ dir: relative(root, dir), name: manifest.name }))
		.sort((a, b) => a.name.localeCompare(b.name));

const isOnRegistry = (name, version) => {
	try {
		return execFileSync("npm", ["view", `${name}@${version}`, "version"], { encoding: "utf8", stdio: "pipe" }).trim() === version;
	} catch (error) {
		if (String(error.stderr).includes("E404")) {
			return false;
		}
		throw error;
	}
};

/** The names among `packages` whose `version` the npm registry in use does not have. */
export const missingFromRegistry = (packages, version) =>
	packages.map(({ name }) => name).filter((name) => !isOnRegistry(name, version));

/** Adds each name to the default catalog, at `version`. */
const addCatalogEntries = (text, names, version) =>
	text.replace("\ncatalog:\n", `\ncatalog:\n${names.map((name) => `  "${name}": ${version}\n`).join("")}`);

const hasFolders = (dir) => existsSync(dir) && readdirSync(dir, { withFileTypes: true }).some((entry) => entry.isDirectory());

/** Whether a workspace glob such as `libs/*` or `platforms/*\/*` still has a folder to match. */
const matchesFolder = (root, glob) => glob.startsWith("!") || hasFolders(join(root, glob.split("/*")[0]));

/** Drops the workspace globs whose folder no longer holds a package. */
const dropEmptyGlobs = (text, root) =>
	text
		.split("\n")
		.filter((line) => {
			const glob = GLOB_LINE.exec(line)?.groups.glob;
			return glob === undefined || !glob.includes("*") || matchesFolder(root, glob);
		})
		.join("\n");

/** Removes a folder and then each parent left without a folder of its own, such as `connectors/` with only its README. */
const removeFolder = (root, dir) => {
	rmSync(join(root, dir), { force: true, recursive: true });
	for (let parent = dirname(dir); parent !== "."; parent = dirname(parent)) {
		if (!existsSync(join(root, parent)) || hasFolders(join(root, parent))) {
			return;
		}
		rmSync(join(root, parent), { force: true, recursive: true });
	}
};

const markdownFiles = (dir) =>
	readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) {
			return SKIPPED_DIRS.has(entry.name) ? [] : markdownFiles(path);
		}
		return entry.name.endsWith(".md") ? [path] : [];
	});

/** Points links and paths into a deleted package at the package instead, so the pages still say what they mean. */
export const relinkDocs = (root, removed) => {
	const nameOf = (path) => removed.find(({ dir }) => path === dir || path.startsWith(`${dir}/`))?.name;
	for (const file of markdownFiles(root)) {
		const before = readFileSync(file, "utf8");
		const after = before
			.replace(MARKDOWN_LINK, (link, target) => {
				const name = nameOf(
					relative(root, resolve(dirname(file), target.split("#")[0]))
						.split(sep)
						.join("/")
				);
				return name ? `](https://www.npmjs.com/package/${name})` : link;
			})
			.replace(CODE_SPAN, (span, code) => {
				const name = nameOf(code);
				return name ? `\`${name}\`` : span;
			});
		if (after !== before) {
			writeFileSync(file, after);
		}
	}
};

const dropReferences = (root, removed) => {
	const file = join(root, "tsconfig.json");
	const config = readJson(file);
	config.references = config.references.filter(({ path }) => !removed.has(path.replace("./", "")));
	writeJson(file, config);
};

/** A layer zone that matches no file makes fallow warn on every run, and a rule may not name a zone that is gone. */
const dropEmptyZones = (root) => {
	const file = join(root, ".fallowrc.json");
	if (!existsSync(file)) {
		return;
	}
	const config = readJson(file);
	const { rules, zones } = config.boundaries;
	if (config.workspaces) {
		config.workspaces.patterns = config.workspaces.patterns.filter((glob) => matchesFolder(root, glob));
	}
	const empty = new Set(
		zones
			.filter(({ patterns }) => !patterns.some((pattern) => existsSync(join(root, pattern.split("*")[0]))))
			.map(({ name }) => name)
	);
	config.boundaries.zones = zones.filter(({ name }) => !empty.has(name));
	config.boundaries.rules = rules
		.filter(({ from }) => !empty.has(from))
		.map((rule) => ({ ...rule, allow: rule.allow.filter((name) => !empty.has(name)) }));
	writeJson(file, config);
};

/** `packages` is what `publishedPackages` returned. Returns the folders deleted, the names now installed from npm and, for `relinkDocs`, the packages. */
export const installFromNpm = ({ packages, root, version }) => {
	const present = packages.filter(({ dir }) => existsSync(join(root, dir)));
	for (const { dir } of present) {
		removeFolder(root, dir);
	}
	const names = new Set(present.map(({ name }) => name));
	const tools = present.map(({ name }) => name).filter((name) => TOOLS.includes(name.split("/")[1]));
	const used = new Set(tools);
	const manifests = [
		join(root, "package.json"),
		...[...workspacePackages(root).values()].map(({ dir }) => join(dir, "package.json")),
	];
	for (const file of new Set(manifests)) {
		const manifest = readJson(file);
		if (file === join(root, "package.json")) {
			const added = Object.fromEntries(tools.map((name) => [name, "catalog:"]));
			manifest.devDependencies = Object.fromEntries(
				Object.entries({ ...manifest.devDependencies, ...added }).sort(([a], [b]) => a.localeCompare(b))
			);
		}
		const next = toCatalogRanges(manifest, names);
		for (const group of [next.dependencies, next.devDependencies, next.peerDependencies, next.optionalDependencies]) {
			for (const [name, range] of Object.entries(group ?? {})) {
				if (names.has(name) && range === "catalog:") {
					used.add(name);
				}
			}
		}
		if (JSON.stringify(next) !== JSON.stringify(readJson(file))) {
			writeJson(file, next);
		}
	}
	const workspaceFile = join(root, "pnpm-workspace.yaml");
	const workspace = addCatalogEntries(readFileSync(workspaceFile, "utf8"), [...used].sort(), version);
	writeFileSync(workspaceFile, dropEmptyGlobs(workspace, root));
	dropReferences(root, new Set(present.map(({ dir }) => dir)));
	dropEmptyZones(root);
	return { deleted: present.map(({ dir }) => dir).sort(), installed: [...used].sort(), packages: present };
};

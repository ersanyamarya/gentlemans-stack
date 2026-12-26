/**
 * project-files: the files a project copies once and then owns: .editorconfig, biome.jsonc, gentlemans-stack.config.json, an
 * analysis_options.yaml for each Flutter app and the shared skills. A file that exists and differs is listed, never replaced,
 * so the generator can run again after a new app or a new release.
 */
const { readdirSync, readFileSync, statSync } = require("node:fs");
const path = require("node:path");
const { logger } = require("@nx/devkit");
const { addRootDevDependencies, getProjectScope, ORG_ID_PATTERN } = require("../shared/generator-utils");

// biome-ignore lint/correctness/noGlobalDirnameFilename: this generator is CommonJS, where import.meta is a syntax error
const FILES_DIR = path.join(__dirname, "files");
const SKILLS_DIR = path.join(FILES_DIR, "skills");
const CONFIG_FILE = "gentlemans-stack.config.json";
const TEMPLATE_SUFFIX = /\.template$/u;
const BIOME_ANCHOR = '"!apps/*/ios",\n';

const readFile = (file) => readFileSync(path.join(FILES_DIR, file), "utf8");

const listSkills = () => readdirSync(SKILLS_DIR).sort();

const parseSkills = (value = "all") => {
	const available = listSkills();
	if (value === "all") {
		return available;
	}
	if (value === "none") {
		return [];
	}
	const chosen = [...new Set(value.split(",").map((name) => name.trim()))];
	const unknown = chosen.filter((name) => !available.includes(name));
	if (unknown.length > 0) {
		throw new Error(`Unknown skill ${unknown.join(", ")}. Choose all, none or from ${available.join(", ")}.`);
	}
	return chosen;
};

const skillFiles = (skill) => {
	const root = path.join(SKILLS_DIR, skill);
	return readdirSync(root, { recursive: true })
		.filter((file) => statSync(path.join(root, file)).isFile())
		.map((file) => [
			`.claude/skills/${skill}/${file.split(path.sep).join("/").replace(TEMPLATE_SUFFIX, "")}`,
			readFileSync(path.join(root, file), "utf8"),
		]);
};

const findFlutterApps = (tree) =>
	tree.exists("apps") ? tree.children("apps").filter((name) => tree.exists(`apps/${name}/pubspec.yaml`)) : [];

/** The stack's lint settings, leaving out each Flutter app the project already has. */
const biomeConfig = (apps) =>
	readFile("biome.jsonc.template").replace(
		BIOME_ANCHOR,
		`${BIOME_ANCHOR}${apps.map((name) => `\t\t\t"!apps/${name}",\n`).join("")}`
	);

const projectConfig = ({ apps, orgId, scope }) =>
	`${JSON.stringify({ ...(apps.length > 0 ? { defaultApp: apps[0] } : {}), ...(orgId ? { orgId } : {}), scope }, null, 2)}\n`;

function projectFilesGenerator(tree, options) {
	const { orgId } = options;
	if (orgId !== undefined && !ORG_ID_PATTERN.test(orgId)) {
		throw new Error("orgId must be a reverse-domain name such as com.example.");
	}
	const skills = parseSkills(options.skills);
	const scope = getProjectScope(tree);
	const apps = findFlutterApps(tree);
	const kept = [];
	/** Write a file that is missing. Returns whether the project now has exactly this content. */
	const writeOnce = (file, content) => {
		if (!tree.exists(file)) {
			tree.write(file, content);
			return true;
		}
		const same = tree.read(file, "utf8") === content;
		if (!same) {
			kept.push(file);
		}
		return same;
	};

	writeOnce(".editorconfig", readFile("editorconfig"));
	if (writeOnce("biome.jsonc", biomeConfig(apps)) && tree.exists("package.json")) {
		addRootDevDependencies(tree, ["@biomejs/biome", "@gentlemans-stack/biome-config", "ultracite"]);
	}
	writeOnce(CONFIG_FILE, projectConfig({ apps, orgId, scope }));
	for (const app of apps) {
		writeOnce(`apps/${app}/analysis_options.yaml`, readFile("analysis_options.yaml"));
	}
	for (const [file, content] of skills.flatMap(skillFiles)) {
		writeOnce(file, content);
	}

	if (kept.length > 0) {
		logger.warn(`Left as they are, because they differ from the stack's:\n${kept.map((file) => `  ${file}`).join("\n")}`);
	}
}

module.exports = { projectFilesGenerator };

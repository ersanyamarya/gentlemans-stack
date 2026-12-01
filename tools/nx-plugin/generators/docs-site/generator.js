/**
 * docs-site: a static Fumadocs documentation site (TanStack Start, prerendered, GitHub Pages) at apps/<name>.
 *
 * Root files and keys this generator touches. `scripts/init-project.mjs` removes the stack's own docs site by this list, so keep
 * the two in step. Every edit is additive and idempotent: an existing key, line or file is left as it is.
 *
 * - package.json
 *   - scripts: `docs:build`, `docs:dev`, `docs:check-links`; with deploy=github-pages also `docs:deploy`, `docs:deploy:dry`
 *   - devDependencies (each "catalog:"): @tailwindcss/vite, @tanstack/react-router, @tanstack/react-start,
 *     @tanstack/start-static-server-functions, @types/mdast, @types/mdx, @vitejs/plugin-react, fumadocs-core, fumadocs-mdx,
 *     fumadocs-ui, react, react-dom, tailwindcss, typescript, vite, vitest, zod; with deploy=github-pages also gh-pages
 * - pnpm-workspace.yaml (skipped when the file is absent)
 *   - catalog: fumadocs-core, fumadocs-mdx, fumadocs-ui, gh-pages, @tanstack/start-static-server-functions, @types/mdast,
 *     @types/mdx (only the entries that are missing)
 *   - patchedDependencies: @tanstack/start-static-server-functions (only when the site is served under a non-root base)
 *   - minimumReleaseAgeExclude: fumadocs-core and fumadocs-ui, only when that key already exists
 * - patches/@tanstack__start-static-server-functions@<version>.patch (only for a non-root base)
 * - tsconfig.json: references gets ./apps/<name>
 * - .gitignore: `**\/.source/`
 * - biome.jsonc: files.includes gets `!apps/<name>/.source` (a text edit, so its comments survive)
 * - .fallowrc.json: ignoreDependencies gets fumadocs-ui and @tanstack/start-static-server-functions
 * - scripts/serve-static.mjs, scripts/check-built-links.mjs, scripts/lib/built-links.mjs, scripts/lib/help.mjs (only when missing)
 * - <docsPath>/meta.json, and <docsPath>/index.md when the folder has no page with a title (only when missing)
 *
 * It does not touch nx.json (the Vite and Vitest plugins infer the dev and test targets) or the root README.
 */
const fs = require("node:fs");
const path = require("node:path");
const { formatFiles, generateFiles, joinPathFragments, names, updateJson } = require("@nx/devkit");
const {
	addRootTypeScriptReference,
	assertProjectRootAvailable,
	createProjectTsConfig,
	toTitle,
	writeJson,
} = require("../shared/generator-utils");

// biome-ignore lint/correctness/noGlobalDirnameFilename: this generator is CommonJS, where import.meta is a syntax error
const FILES_DIR = path.join(__dirname, "files");
const START_STATIC = "@tanstack/start-static-server-functions";
const START_STATIC_VERSION = "1.167.33";
const PATCH_PATH = `patches/@tanstack__start-static-server-functions@${START_STATIC_VERSION}.patch`;
const SORTED_GENERATED_IGNORES = ["fumadocs-ui", START_STATIC];
const DEFAULT_DESIGN_SYSTEM = "design-system";
const EXCLUDED_DOCS = new Set(["DOC_TEMPLATE.md", "README.md"]);

const projectNamePattern = /^[a-z][a-z0-9-]*$/;
const docsPathPattern = /^(?!.*\.\.)[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;
const domainPattern = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;
const repoPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const packageScopePattern = /^@gentlemans-stack\//;
const commentLinePattern = /^\s*#/;
const indentedLinePattern = /^\s/;
const catalogLinePattern = /^ {2}"?([^":\s]+)"?:/;
const biomeIncludesPattern = /"files":\s*\{\s*"includes":\s*\[/;
const trailingSlashPattern = /\/$/;
const markdownExtensionPattern = /\.md$/;
const trailingNewlinesPattern = /\n*$/;
const frontmatterTitlePattern = /^---\r?\n(?:[\s\S]*?\r?\n)?title:\s*\S/;

/** Dependencies of the site; the docs-specific ones carry the version a missing catalog entry is created with. */
const SITE_DEPENDENCIES = {
	"@tailwindcss/vite": undefined,
	"@tanstack/react-router": undefined,
	"@tanstack/react-start": undefined,
	[START_STATIC]: START_STATIC_VERSION,
	"@types/mdast": "^4.0.4",
	"@types/mdx": "^2.0.14",
	"@vitejs/plugin-react": undefined,
	"fumadocs-core": "16.19.8",
	"fumadocs-mdx": "15.6.4",
	"fumadocs-ui": "16.19.8",
	react: undefined,
	"react-dom": undefined,
	tailwindcss: undefined,
	typescript: undefined,
	vite: undefined,
	vitest: undefined,
	zod: undefined,
};
const DEPLOY_DEPENDENCIES = { "gh-pages": "6.3.0" };
const AGE_EXCLUDED = ["fumadocs-core", "fumadocs-ui"];

const readTemplate = (relativePath) => fs.readFileSync(path.join(FILES_DIR, "root", `${relativePath}.template`), "utf8");

const resolveDesignSystem = (tree, designSystem) => {
	const requested = designSystem ?? (tree.exists(`ui-libs/${DEFAULT_DESIGN_SYSTEM}/package.json`) ? DEFAULT_DESIGN_SYSTEM : "none");
	if (requested === "none") {
		return;
	}
	const projectName = requested.replace(packageScopePattern, "");
	const projectRoot = joinPathFragments("ui-libs", projectName);
	const packagePath = joinPathFragments(projectRoot, "package.json");
	if (!tree.exists(packagePath)) {
		throw new Error(`Design system ${requested} was not found at ${packagePath}.`);
	}
	return { packageName: JSON.parse(tree.read(packagePath, "utf8")).name, projectName, projectRoot };
};

const normalizeOptions = (tree, options) => {
	const projectName = names(options.name ?? "docs").fileName;
	const { deploy = "github-pages", docsPath = "docs", domain, landing = "simple", repo, search = true } = options;
	if (!projectNamePattern.test(projectName)) {
		throw new Error("name must use lowercase letters, numbers, and hyphens.");
	}
	if (!docsPathPattern.test(docsPath)) {
		throw new Error("docsPath must be a relative folder such as docs, without '..'.");
	}
	if (domain && !domainPattern.test(domain)) {
		throw new Error("domain must be a host name such as docs.example.com.");
	}
	if (repo && !repoPattern.test(repo)) {
		throw new Error("repo must look like owner/name.");
	}
	if (!["simple", "none"].includes(landing)) {
		throw new Error("landing must be simple or none.");
	}
	if (!["github-pages", "none"].includes(deploy)) {
		throw new Error("deploy must be github-pages or none.");
	}
	const title = options.title ?? toTitle(projectName);
	const base = !domain && repo ? `/${repo.split("/")[1]}/` : "/";

	return {
		base,
		deploy,
		description: options.description ?? "Documentation for this project.",
		designSystem: resolveDesignSystem(tree, options.designSystem),
		docsPath: docsPath.replace(trailingSlashPattern, ""),
		domain,
		isRootBase: base === "/",
		landing,
		projectName,
		projectRoot: joinPathFragments("apps", projectName),
		repo,
		search,
		title,
	};
};

const createAppPackage = ({ base, designSystem, docsPath, projectName, projectRoot }) => ({
	dependencies: {
		...(designSystem ? { [designSystem.packageName]: "workspace:*" } : {}),
		"@tanstack/react-router": "catalog:",
		"@tanstack/react-start": "catalog:",
		[START_STATIC]: "catalog:",
		"fumadocs-core": "catalog:",
		"fumadocs-mdx": "catalog:",
		"fumadocs-ui": "catalog:",
		react: "catalog:",
		"react-dom": "catalog:",
		zod: "catalog:",
	},
	devDependencies: {
		"@tailwindcss/vite": "catalog:",
		"@types/mdast": "catalog:",
		"@types/mdx": "catalog:",
		"@vitejs/plugin-react": "catalog:",
		tailwindcss: "catalog:",
		typescript: "catalog:",
		vite: "catalog:",
		vitest: "catalog:",
	},
	name: `@gentlemans-stack/${projectName}`,
	nx: {
		name: projectName,
		targets: {
			build: {
				dependsOn: ["generate-source", "^build"],
				inputs: ["production", "^production", `{workspaceRoot}/${docsPath}/**/*.md`, { externalDependencies: ["vite"] }],
				options: { command: "NODE_ENV=production vite build", cwd: projectRoot },
			},
			"generate-source": {
				cache: true,
				executor: "nx:run-commands",
				inputs: [
					"{projectRoot}/source.config.ts",
					"{projectRoot}/site-pages.json",
					`{workspaceRoot}/${docsPath}/**/*.md`,
					{ externalDependencies: ["fumadocs-mdx"] },
				],
				options: { command: "fumadocs-mdx", cwd: projectRoot },
				outputs: ["{projectRoot}/.source"],
			},
			"serve-pages": {
				continuous: true,
				dependsOn: ["build"],
				executor: "nx:run-commands",
				options: { command: `node ../../scripts/serve-static.mjs dist/client ${base}`, cwd: projectRoot },
			},
			test: { options: { command: "vitest run --passWithNoTests", cwd: projectRoot } },
			typecheck: {
				dependsOn: ["generate-source", "^typecheck"],
				options: { command: "tsc --build tsconfig.app.json --emitDeclarationOnly", cwd: projectRoot },
			},
		},
	},
	private: true,
	type: "module",
	version: "0.0.1",
});

const createTsConfig = (designSystem) => ({
	compilerOptions: {
		jsx: "react-jsx",
		lib: ["dom", "es2023"],
		module: "esnext",
		moduleResolution: "bundler",
		outDir: "dist",
		rootDir: ".",
		tsBuildInfoFile: "dist/tsconfig.app.tsbuildinfo",
		types: ["mdx", "node", "vite/client"],
	},
	exclude: ["dist", "out-tsc", "src/**/*.spec.*", "src/**/*.test.*", "vite.config.mts", "vitest.config.mts"],
	extends: "../../tsconfig.base.json",
	include: [".source/**/*.ts", "site-pages.json", "source.config.ts", "src/**/*.ts", "src/**/*.tsx"],
	references: designSystem ? [{ path: `../../${designSystem.projectRoot}/tsconfig.lib.json` }] : [],
});

/** The pages of the docs folder that have a `title` in their frontmatter, in name order. The docs map and the template stay off. */
const findSitePages = (tree, docsPath) =>
	tree.exists(docsPath)
		? tree
				.children(docsPath)
				.filter((child) => child.endsWith(".md") && !EXCLUDED_DOCS.has(child) && tree.isFile(`${docsPath}/${child}`))
				.filter((child) => frontmatterTitlePattern.test(tree.read(`${docsPath}/${child}`, "utf8")))
				.sort()
		: [];

const writeDocsContent = (tree, { description, docsPath, title }) => {
	let pages = findSitePages(tree, docsPath);
	if (pages.length === 0) {
		const indexPath = `${docsPath}/index.md`;
		if (!tree.exists(indexPath)) {
			tree.write(
				indexPath,
				`---\ntitle: ${JSON.stringify(title)}\ndescription: ${JSON.stringify(description)}\n---\n\n# ${title}\n\n${description}\n`
			);
		}
		pages = ["index.md"];
	}
	const metaPath = `${docsPath}/meta.json`;
	if (!tree.exists(metaPath)) {
		writeJson(tree, metaPath, { pages: pages.map((page) => page.replace(markdownExtensionPattern, "")), title: "Docs" });
	}
	return pages;
};

const createApp = (tree, options) => {
	const { designSystem, projectRoot, search } = options;
	assertProjectRootAvailable(tree, projectRoot);
	const pages = writeDocsContent(tree, options);

	writeJson(tree, `${projectRoot}/package.json`, createAppPackage(options));
	writeJson(tree, `${projectRoot}/tsconfig.json`, createProjectTsConfig([{ path: "./tsconfig.app.json" }]));
	writeJson(tree, `${projectRoot}/tsconfig.app.json`, createTsConfig(designSystem));
	writeJson(tree, `${projectRoot}/site-pages.json`, pages);
	tree.write(
		`${projectRoot}/vitest.config.mts`,
		`import { defineConfig } from "vitest/config";\n\nexport default defineConfig({ cacheDir: "../../node_modules/.vite/apps/${options.projectName}/test", root: import.meta.dirname, test: { environment: "node", include: ["src/**/*.spec.ts"] } });\n`
	);
	generateFiles(tree, path.join(FILES_DIR, "app"), projectRoot, options);
	if (!search) {
		tree.delete(`${projectRoot}/src/routes/api`);
	}
	addRootTypeScriptReference(tree, projectRoot);
};

// ---- root edits, each idempotent ----

const compareKeys = (a, b) => {
	if (a === b) {
		return 0;
	}
	return a < b ? -1 : 1;
};

const sortKeys = (record) => Object.fromEntries(Object.entries(record).sort(([a], [b]) => compareKeys(a, b)));

const cnameFlag = (domain) => (domain ? ` --cname ${domain}` : "");

const rootScripts = (options) => {
	const { base, deploy, domain, projectName, projectRoot } = options;
	const publish = (dry) =>
		`pnpm docs:build && gh-pages --dist ${projectRoot}/dist/client${cnameFlag(domain)} --dotfiles --remove "{**/*,**/.*,**/.*/**,**/.*/**/.*}" --nojekyll --no-history${dry ? " --no-push" : ""} --message "Update docs site"`;
	return {
		"docs:build": `pnpm nx run ${projectName}:build`,
		"docs:check-links": `pnpm docs:build && node scripts/check-built-links.mjs ${projectRoot}/dist/client ${base}`,
		...(deploy === "github-pages" ? { "docs:deploy": publish(false), "docs:deploy:dry": publish(true) } : {}),
		"docs:dev": `pnpm nx run ${projectName}:dev`,
	};
};

const updateRootPackageJson = (tree, options) => {
	if (!tree.exists("package.json")) {
		return;
	}
	const dependencies = { ...SITE_DEPENDENCIES, ...(options.deploy === "github-pages" ? DEPLOY_DEPENDENCIES : {}) };
	updateJson(tree, "package.json", (packageJson) => {
		const scripts = { ...packageJson.scripts };
		for (const [key, value] of Object.entries(rootScripts(options))) {
			scripts[key] ??= value;
		}
		const devDependencies = { ...packageJson.devDependencies };
		for (const name of Object.keys(dependencies)) {
			devDependencies[name] ??= "catalog:";
		}
		return { ...packageJson, devDependencies: sortKeys(devDependencies), scripts: sortKeys(scripts) };
	});
};

const yamlKey = (name) => (name.startsWith("@") ? `"${name}"` : name);

/** Index of the line after the last entry of a top-level YAML block, or -1 when the block does not exist. */
const blockEnd = (lines, key) => {
	const start = lines.findIndex((line) => line.trimEnd() === `${key}:`);
	if (start === -1) {
		return { end: -1, start };
	}
	let end = start + 1;
	for (let index = start + 1; index < lines.length; index += 1) {
		const line = lines[index];
		if (line.trim() === "" || commentLinePattern.test(line)) {
			continue;
		}
		if (!indentedLinePattern.test(line)) {
			break;
		}
		end = index + 1;
	}
	return { end, start };
};

const updateWorkspaceYaml = (tree, options, dependencies) => {
	const file = "pnpm-workspace.yaml";
	if (!tree.exists(file)) {
		return;
	}
	const lines = tree.read(file, "utf8").split("\n");
	const hasLine = (line) => lines.some((existing) => existing.trim() === line.trim());
	const insert = (key, entries) => {
		const missing = entries.filter((entry) => !hasLine(entry));
		if (missing.length === 0) {
			return;
		}
		const { end } = blockEnd(lines, key);
		if (end === -1) {
			const trailing = lines.at(-1) === "" ? lines.pop() : undefined;
			lines.push(`${key}:`, ...missing);
			if (trailing !== undefined) {
				lines.push(trailing);
			}
			return;
		}
		lines.splice(end, 0, ...missing);
	};

	const catalogKeys = new Set(
		lines
			.slice(blockEnd(lines, "catalog").start + 1)
			.map((line) => catalogLinePattern.exec(line)?.[1])
			.filter(Boolean)
	);
	const missingCatalog = Object.entries(dependencies).filter(([name]) => !catalogKeys.has(name));
	const unversioned = missingCatalog.filter(([, version]) => version === undefined).map(([name]) => name);
	if (unversioned.length > 0) {
		throw new Error(`pnpm-workspace.yaml has no catalog entry for ${unversioned.join(", ")}.`);
	}
	insert(
		"catalog",
		missingCatalog.map(([name, version]) => `  ${yamlKey(name)}: ${version}`)
	);
	if (!options.isRootBase) {
		insert("patchedDependencies", [`  '${START_STATIC}@${START_STATIC_VERSION}': ${PATCH_PATH}`]);
	}
	if (lines.some((line) => line.trimEnd() === "minimumReleaseAgeExclude:")) {
		insert(
			"minimumReleaseAgeExclude",
			AGE_EXCLUDED.map((name) => `  - ${name}@${SITE_DEPENDENCIES[name]}`)
		);
	}
	tree.write(file, lines.join("\n"));
};

const copyIfMissing = (tree, target, templatePath) => {
	if (!tree.exists(target)) {
		tree.write(target, readTemplate(templatePath));
	}
};

const insertTextOnce = (tree, file, anchor, line) => {
	if (!tree.exists(file)) {
		return;
	}
	const content = tree.read(file, "utf8");
	if (!content.includes(line)) {
		tree.write(
			file,
			content.replace(anchor, (match) => `${match}\n\t\t${line}`)
		);
	}
};

const updateRootFiles = (tree, options) => {
	const { isRootBase, projectRoot } = options;
	const dependencies = { ...SITE_DEPENDENCIES, ...(options.deploy === "github-pages" ? DEPLOY_DEPENDENCIES : {}) };

	updateRootPackageJson(tree, options);
	updateWorkspaceYaml(tree, options, dependencies);
	if (!isRootBase) {
		copyIfMissing(tree, PATCH_PATH, "patches/start-static-server-functions.patch");
	}
	for (const script of ["serve-static.mjs", "check-built-links.mjs", "lib/built-links.mjs", "lib/help.mjs"]) {
		copyIfMissing(tree, `scripts/${script}`, `scripts/${script}`);
	}
	if (tree.exists(".gitignore") && !tree.read(".gitignore", "utf8").split("\n").includes("**/.source/")) {
		tree.write(
			".gitignore",
			`${tree.read(".gitignore", "utf8").replace(trailingNewlinesPattern, "\n")}\n# Fumadocs MDX generated collections (docs site)\n**/.source/\n`
		);
	}
	insertTextOnce(tree, "biome.jsonc", biomeIncludesPattern, `"!${projectRoot}/.source",`);
	if (tree.exists(".fallowrc.json")) {
		updateJson(tree, ".fallowrc.json", (config) => ({
			...config,
			ignoreDependencies: [...new Set([...(config.ignoreDependencies ?? []), ...SORTED_GENERATED_IGNORES])].sort(),
		}));
	}
};

async function docsSiteGenerator(tree, rawOptions) {
	const options = normalizeOptions(tree, rawOptions);
	createApp(tree, options);
	updateRootFiles(tree, options);
	await formatFiles(tree);
}

module.exports = { docsSiteGenerator };

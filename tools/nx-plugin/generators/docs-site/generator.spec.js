const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const { docsSiteGenerator } = require("./generator");

const APP_EXISTS = /apps\/docs already exists/u;
const DOCS_PATH = /docsPath/u;
const OWNER_NAME = /owner\/name/u;
const DOMAIN = /domain/u;
const MISSING_DS = /Design system missing was not found/u;
const PATCH = "patches/@tanstack__start-static-server-functions@1.167.45.patch";

const WORKSPACE_YAML = `packages:
  - "apps/*"

catalog:
  react: ^19.0.0
  zod: ^4.0.0
  vite: ^8.0.0
  vitest: ^4.0.0
  tailwindcss: ^4.0.0
  typescript: ~6.0.0
  "@tailwindcss/vite": ^4.0.0
  "@tanstack/react-router": ^1.0.0
  "@tanstack/react-start": ^1.0.0
  "@vitejs/plugin-react": ^6.0.0
  react-dom: ^19.0.0
`;

const BIOME = `{
  // keep this comment
  "files": {
    "includes": [
      "!LOCAL_INFRA"
    ]
  }
}
`;

const createWorkspaceTree = ({ withDesignSystem = true } = {}) => {
	const tree = createTreeWithEmptyWorkspace();
	tree.write("tsconfig.json", '{"extends":"./tsconfig.base.json","files":[],"references":[]}\n');
	tree.write("package.json", '{"name":"root","scripts":{"fix":"ultracite fix"},"devDependencies":{"react":"catalog:"}}\n');
	tree.write("pnpm-workspace.yaml", WORKSPACE_YAML);
	tree.write("biome.jsonc", BIOME);
	tree.write(".gitignore", "node_modules\n");
	tree.write(".fallowrc.json", '{"ignoreDependencies":["zod"]}\n');
	tree.write("docs/architecture.md", "---\ntitle: Architecture\ndescription: How it fits.\n---\n\n# Architecture\n");
	tree.write("docs/notes.md", "# Notes without frontmatter\n");
	tree.write("docs/README.md", "---\ntitle: Map\n---\n");
	if (withDesignSystem) {
		tree.write("ui-libs/design-system/package.json", '{"name":"@gentlemans-stack/design-system","nx":{"name":"design-system"}}\n');
		tree.write("ui-libs/design-system/tsconfig.lib.json", "{}\n");
	}
	return tree;
};

const readJson = (tree, path) => JSON.parse(tree.read(path, "utf8"));
const read = (tree, path) => tree.read(path, "utf8");
const countOf = (text, needle) => text.split(needle).length - 1;

describe("docsSiteGenerator", () => {
	it("creates a root-based site named docs with search, a simple home page and the design system by default", async () => {
		const tree = createWorkspaceTree();
		await docsSiteGenerator(tree, { name: "docs" });
		const packageJson = readJson(tree, "apps/docs/package.json");
		const vite = read(tree, "apps/docs/vite.config.mts");

		assert.equal(packageJson.type, "module");
		assert.equal(packageJson.name, "@gentlemans-stack/docs");
		assert.equal(packageJson.dependencies["@gentlemans-stack/design-system"], "workspace:*");
		assert.equal(packageJson.dependencies["fumadocs-ui"], "catalog:");
		assert.equal(packageJson.nx.targets["serve-pages"].executor, "nx:run-commands");
		assert.ok(packageJson.nx.targets["serve-pages"].options.command.endsWith("dist/client /"));
		assert.ok(vite.includes('base: "/"'));
		assert.ok(vite.includes("crawlLinks: true") && vite.includes('path: "/?home"') && vite.includes("/api/search.json"));
		assert.ok(vite.includes('"../../ui-libs/design-system/src"'));
		assert.ok(tree.exists("apps/docs/src/routes/api/search[.]json.ts"));
		assert.ok(read(tree, "apps/docs/src/routes/index.tsx").includes("HomeLayout"));
		assert.ok(read(tree, "apps/docs/src/routeTree.gen.ts").includes("/api/search.json"));
		assert.ok(read(tree, "apps/docs/src/styles/app.css").includes('@import "@gentlemans-stack/design-system/styles.css"'));
		assert.ok(
			readJson(tree, "apps/docs/tsconfig.app.json").references.some(
				({ path }) => path === "../../ui-libs/design-system/tsconfig.lib.json"
			)
		);
		assert.ok(readJson(tree, "tsconfig.json").references.some(({ path }) => path === "./apps/docs"));
		assert.ok(tree.exists("apps/docs/src/lib/remark-repo-links.spec.ts"));
	});

	it("writes the page list as literals for the Fumadocs macros, with no generate-source step", async () => {
		const tree = createWorkspaceTree();
		await docsSiteGenerator(tree, { name: "docs" });
		const collections = read(tree, "apps/docs/src/lib/collections.ts");
		const { targets } = readJson(tree, "apps/docs/package.json").nx;

		assert.ok(collections.includes('import { defineDocs } from "fumadocs-mdx/macro";'));
		for (const page of readJson(tree, "apps/docs/site-pages.json")) {
			assert.ok(collections.includes(`"${page}",`), page);
		}
		assert.ok(tree.exists("apps/docs/src/lib/collections.spec.ts"));
		assert.equal(targets["generate-source"], undefined);
		assert.deepEqual(targets.build.dependsOn, ["^build"]);
		assert.ok(!read(tree, "apps/docs/tsconfig.app.json").includes(".source"));
	});

	it("lists only the docs pages that have a title, skipping the docs map", async () => {
		const tree = createWorkspaceTree();
		await docsSiteGenerator(tree, { name: "docs" });

		assert.deepEqual(readJson(tree, "apps/docs/site-pages.json"), ["architecture.md"]);
		assert.deepEqual(readJson(tree, "docs/meta.json").pages, ["architecture"]);
		assert.ok(!tree.exists("docs/index.md"));
	});

	it("seeds an index page when the docs folder has none", async () => {
		const tree = createTreeWithEmptyWorkspace();
		tree.write("tsconfig.json", '{"references":[]}\n');
		await docsSiteGenerator(tree, { description: "All about it.", name: "handbook", title: "Handbook" });

		assert.deepEqual(readJson(tree, "apps/handbook/site-pages.json"), ["index.md"]);
		assert.ok(read(tree, "docs/index.md").includes('title: "Handbook"'));
		assert.ok(read(tree, "docs/index.md").includes('description: "All about it."'));
	});

	it("uses the title and description in the pages and the metadata", async () => {
		const tree = createWorkspaceTree();
		await docsSiteGenerator(tree, { description: 'Say "hi"', name: "docs", title: "Acme Docs" });

		assert.ok(read(tree, "apps/docs/src/routes/__root.tsx").includes('{ title: "Acme Docs" }'));
		assert.ok(read(tree, "apps/docs/src/routes/__root.tsx").includes('content: "Say \\"hi\\""'));
		assert.ok(read(tree, "apps/docs/src/routes/docs/$.tsx").includes('const SITE_TITLE = "Acme Docs"'));
		assert.ok(read(tree, "apps/docs/src/routes/index.tsx").includes('const DESCRIPTION = "Say \\"hi\\""'));
	});

	it("serves a custom domain from the root", async () => {
		const tree = createWorkspaceTree();
		await docsSiteGenerator(tree, { domain: "docs.example.dev", name: "mysite", repo: "me/mysite" });
		const { scripts } = readJson(tree, "package.json");

		assert.ok(read(tree, "apps/mysite/vite.config.mts").includes('base: "/"'));
		assert.ok(scripts["docs:check-links"].endsWith("apps/mysite/dist/client /"));
		assert.equal(scripts["docs:build"], "pnpm nx run mysite:build");
		assert.equal(scripts["docs:dev"], "pnpm nx run mysite:dev");
		assert.ok(read(tree, "apps/mysite/source.config.ts").includes("https://github.com/me/mysite/blob/main"));
		assert.ok(read(tree, "apps/mysite/source.config.ts").includes("https://github.com/me/mysite/blob/main"));
		// Images are bundled from the repo; a raw GitHub URL fails the build when GitHub cannot serve the file yet.
		assert.ok(!read(tree, "apps/mysite/source.config.ts").includes("raw.githubusercontent.com"));
		assert.ok(!read(tree, "apps/mysite/src/lib/remark-repo-links.ts").includes("githubRawUrl"));
		// The generated project's lint rejects a regex without the u flag or with an unnamed group.
		assert.ok(read(tree, "apps/mysite/src/lib/remark-repo-links.ts").includes("]*:/iu;"));
		assert.ok(read(tree, "apps/mysite/src/lib/collections.spec.ts").includes("(?<value>"));
		assert.ok(!tree.exists(PATCH));
		assert.ok(!read(tree, "pnpm-workspace.yaml").includes("patchedDependencies"));
	});

	it("derives the project-pages base from the repo and installs the base-path patch", async () => {
		const tree = createWorkspaceTree();
		await docsSiteGenerator(tree, { name: "docs", repo: "me/handbook" });
		const { scripts } = readJson(tree, "package.json");

		assert.ok(read(tree, "apps/docs/vite.config.mts").includes('base: "/handbook/"'));
		assert.ok(scripts["docs:check-links"].endsWith("apps/docs/dist/client /handbook/"));
		assert.ok(
			readJson(tree, "apps/docs/package.json").nx.targets["serve-pages"].options.command.endsWith("dist/client /handbook/")
		);
		assert.ok(tree.exists(PATCH));
		assert.ok(
			read(tree, "pnpm-workspace.yaml").includes(
				`patchedDependencies:\n  '@tanstack/start-static-server-functions@1.167.45': ${PATCH}`
			)
		);
	});

	it("serves from the root without a domain or repo, and sends unresolved repo links nowhere", async () => {
		const tree = createWorkspaceTree();
		await docsSiteGenerator(tree, { name: "docs" });

		assert.ok(read(tree, "apps/docs/vite.config.mts").includes('base: "/"'));
		assert.ok(!read(tree, "apps/docs/source.config.ts").includes("githubBlobUrl"));
		assert.ok(read(tree, "apps/docs/README.md").includes("--repo owner/name"));
	});

	it("leaves out search with search=false", async () => {
		const tree = createWorkspaceTree();
		await docsSiteGenerator(tree, { name: "docs", search: false });
		const rootRoute = read(tree, "apps/docs/src/routes/__root.tsx");

		assert.ok(!tree.exists("apps/docs/src/routes/api/search[.]json.ts"));
		assert.ok(!tree.exists("apps/docs/src/routes/api"));
		assert.ok(!read(tree, "apps/docs/vite.config.mts").includes("search.json"));
		assert.ok(!read(tree, "apps/docs/src/routeTree.gen.ts").includes("search"));
		assert.ok(rootRoute.includes("search={{ enabled: false }}") && !rootRoute.includes("SEARCH_OPTIONS"));
	});

	it("redirects the home page to the docs with landing=none", async () => {
		const tree = createWorkspaceTree();
		await docsSiteGenerator(tree, { landing: "none", name: "docs" });
		const index = read(tree, "apps/docs/src/routes/index.tsx");

		assert.ok(index.includes("redirect") && !index.includes("HomeLayout"));
	});

	it("uses the Fumadocs theme without a design system, and honours a named one", async () => {
		const plain = createWorkspaceTree({ withDesignSystem: false });
		await docsSiteGenerator(plain, { name: "docs" });
		assert.equal(readJson(plain, "apps/docs/package.json").dependencies["@gentlemans-stack/design-system"], undefined);
		assert.ok(!read(plain, "apps/docs/vite.config.mts").includes("resolve:"));
		assert.ok(read(plain, "apps/docs/src/styles/app.css").startsWith('@import "tailwindcss"'));

		const none = createWorkspaceTree();
		await docsSiteGenerator(none, { designSystem: "none", name: "docs" });
		assert.ok(!read(none, "apps/docs/src/styles/app.css").includes("design-system"));

		const named = createWorkspaceTree();
		named.write("ui-libs/brand-kit/package.json", '{"name":"@gentlemans-stack/brand-kit"}\n');
		named.write("ui-libs/brand-kit/tsconfig.lib.json", "{}\n");
		await docsSiteGenerator(named, { designSystem: "brand-kit", name: "docs" });
		assert.equal(readJson(named, "apps/docs/package.json").dependencies["@gentlemans-stack/brand-kit"], "workspace:*");
		assert.ok(read(named, "apps/docs/vite.config.mts").includes("ui-libs/brand-kit/src"));
	});

	it("reads the docs from docsPath", async () => {
		const tree = createWorkspaceTree();
		tree.write("handbook/intro.md", "---\ntitle: Intro\n---\n");
		await docsSiteGenerator(tree, { docsPath: "handbook", name: "docs" });

		assert.deepEqual(readJson(tree, "apps/docs/site-pages.json"), ["intro.md"]);
		assert.ok(read(tree, "apps/docs/source.config.ts").includes('const DOCS_DIR = "handbook"'));
		assert.ok(readJson(tree, "apps/docs/package.json").nx.targets.build.inputs.includes("{workspaceRoot}/handbook/**/*.md"));
		assert.ok(tree.exists("handbook/meta.json"));
	});

	it("adds the root dependencies, catalog entries, ignores and helper scripts", async () => {
		const tree = createWorkspaceTree();
		await docsSiteGenerator(tree, { name: "docs" });
		const { devDependencies } = readJson(tree, "package.json");
		const yaml = read(tree, "pnpm-workspace.yaml");

		for (const name of ["fumadocs-core", "fumadocs-mdx", "fumadocs-ui", "zod", "@types/mdx", "@types/mdast", "vite"]) {
			assert.equal(devDependencies[name], "catalog:", name);
		}
		assert.deepEqual(Object.keys(devDependencies), Object.keys(devDependencies).sort());
		assert.ok(yaml.includes("  fumadocs-ui: 16.20.4\n"));
		assert.ok(yaml.includes('  "@types/mdx": ^2.0.14\n'));
		assert.ok(yaml.includes('  "@tanstack/start-static-server-functions": 1.167.45\n'));
		assert.ok(read(tree, "biome.jsonc").includes("// keep this comment"));
		assert.deepEqual(readJson(tree, ".fallowrc.json").ignoreDependencies, [
			"@tanstack/start-static-server-functions",
			"fumadocs-ui",
			"zod",
		]);
		for (const script of ["checks/serve-static.mjs", "checks/check-built-links.mjs", "lib/built-links.mjs", "lib/help.mjs"]) {
			assert.ok(tree.exists(`scripts/${script}`), script);
		}
	});

	it("adds the age exclusions only when pnpm-workspace.yaml already has the key", async () => {
		const tree = createWorkspaceTree();
		tree.write("pnpm-workspace.yaml", `${WORKSPACE_YAML}minimumReleaseAgeExclude:\n  - other@1.0.0\n`);
		await docsSiteGenerator(tree, { name: "docs" });

		assert.ok(
			read(tree, "pnpm-workspace.yaml").includes(
				"minimumReleaseAgeExclude:\n  - other@1.0.0\n  - fumadocs-core@16.20.4\n  - fumadocs-ui@16.20.4"
			)
		);
		const without = createWorkspaceTree();
		await docsSiteGenerator(without, { name: "docs" });
		assert.ok(!read(without, "pnpm-workspace.yaml").includes("minimumReleaseAgeExclude"));
	});

	it("is idempotent for the root: a second site adds nothing twice and keeps what exists", async () => {
		const tree = createWorkspaceTree();
		await docsSiteGenerator(tree, { name: "docs", repo: "me/handbook" });
		const snapshot = {
			biome: read(tree, "biome.jsonc"),
			fallow: read(tree, ".fallowrc.json"),
			gitignore: read(tree, ".gitignore"),
			packageJson: read(tree, "package.json"),
			yaml: read(tree, "pnpm-workspace.yaml"),
		};
		tree.write("scripts/checks/serve-static.mjs", "// local edit\n");
		await docsSiteGenerator(tree, { name: "guide", repo: "me/handbook" });

		assert.equal(read(tree, "package.json"), snapshot.packageJson);
		assert.equal(read(tree, "pnpm-workspace.yaml"), snapshot.yaml);
		assert.equal(read(tree, ".gitignore"), snapshot.gitignore);
		assert.equal(read(tree, ".fallowrc.json"), snapshot.fallow);
		assert.equal(read(tree, "scripts/checks/serve-static.mjs"), "// local edit\n");
		assert.equal(readJson(tree, "package.json").scripts["docs:build"], "pnpm nx run docs:build");
		assert.equal(countOf(read(tree, "pnpm-workspace.yaml"), "patchedDependencies:"), 1);
		assert.equal(readJson(tree, "tsconfig.json").references.filter(({ path }) => path === "./apps/guide").length, 1);
	});

	it("does not repeat the base-path patch entry when a formatter changed its quotes", async () => {
		const tree = createWorkspaceTree();
		tree.write(
			"pnpm-workspace.yaml",
			`${WORKSPACE_YAML}patchedDependencies:\n  "@tanstack/start-static-server-functions@1.167.45": patches/@tanstack__start-static-server-functions@1.167.45.patch\n`
		);
		await docsSiteGenerator(tree, { name: "docs", repo: "me/handbook" });

		const yaml = read(tree, "pnpm-workspace.yaml");
		assert.equal(
			countOf(yaml, 'start-static-server-functions@1.167.45"') + countOf(yaml, "start-static-server-functions@1.167.45'"),
			1
		);
	});

	it("does not overwrite a root script that already exists", async () => {
		const tree = createWorkspaceTree();
		tree.write("package.json", '{"scripts":{"docs:build":"custom"},"devDependencies":{}}\n');
		await docsSiteGenerator(tree, { name: "docs" });

		assert.equal(readJson(tree, "package.json").scripts["docs:build"], "custom");
	});

	it("rejects an occupied project root and bad options", async () => {
		const tree = createWorkspaceTree();
		tree.write("apps/docs/README.md", "existing");

		await assert.rejects(() => docsSiteGenerator(tree, { name: "docs" }), APP_EXISTS);
		await assert.rejects(() => docsSiteGenerator(createWorkspaceTree(), { docsPath: "../x", name: "docs" }), DOCS_PATH);
		await assert.rejects(() => docsSiteGenerator(createWorkspaceTree(), { name: "docs", repo: "nope" }), OWNER_NAME);
		await assert.rejects(() => docsSiteGenerator(createWorkspaceTree(), { domain: "not a host", name: "docs" }), DOMAIN);
		await assert.rejects(() => docsSiteGenerator(createWorkspaceTree(), { designSystem: "missing", name: "docs" }), MISSING_DS);
	});
});

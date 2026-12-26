const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const { deployableWebAppGenerator } = require("../deployable-web-app/generator");
const { docsSiteGenerator } = require("../docs-site/generator");
const { mobileAppGenerator } = require("../mobile-app/generator");
const { mobileAppRenameGenerator } = require("../mobile-app-rename/generator");

const NO_ORG_ID = /pass --orgId/u;
const NO_TOKENS_FILE = /has no src\/tokens\.json/u;
const NO_GENERATOR = /no "generate" target/u;
const STACK_PATH = /scripts\/|workspace:|libs\/|@gentlemans-stack\/(?:snap|demo|docs|ui)\b|todo-/u;

const CATALOG = [
	"@tailwindcss/vite",
	"@tanstack/react-router",
	"@tanstack/react-start",
	"@vitejs/plugin-react",
	"react",
	"react-dom",
	"tailwindcss",
	"typescript",
	"vite",
	"vitest",
	"zod",
]
	.map((name) => `  "${name}": ^1.0.0\n`)
	.join("");

/** A workspace that only installed the plugin. */
const createOutsideTree = () => {
	const tree = createTreeWithEmptyWorkspace();
	tree.write("package.json", '{"name":"@acme/source","devDependencies":{}}\n');
	return tree;
};
const read = (tree, file) => tree.read(file, "utf8");
const readJson = (tree, file) => JSON.parse(read(tree, file));
const changed = (tree) => tree.listChanges().map((change) => change.path);
const assertNothingStack = (tree, folder) => {
	const hits = changed(tree)
		.filter((file) => file.startsWith(folder) && !file.endsWith(".ttf"))
		.filter((file) => STACK_PATH.test(read(tree, file) ?? ""));
	assert.deepEqual(hits, []);
};

describe("app generators outside the stack", () => {
	it("makes a web app that takes the scripts and the observability package from npm", async () => {
		const tree = createOutsideTree();
		await deployableWebAppGenerator(tree, { designSystem: "none", name: "snap" });

		const manifest = readJson(tree, "apps/snap/package.json");
		assert.equal(manifest.name, "@acme/snap");
		assert.equal(manifest.dependencies["@gentlemans-stack/observability"].startsWith("^"), true);
		assert.equal(manifest.nx.targets["docker:build"].command, "stack-scripts docker-build snap");
		assert.equal(manifest.nx.targets.dev.options.command, "vite");
		assert.ok(manifest.nx.targets.build.options.command.endsWith("&& stack-scripts keep-source-maps ."));
		assert.deepEqual(readJson(tree, "apps/snap/tsconfig.app.json").references, []);
		assert.ok(readJson(tree, "package.json").devDependencies["@gentlemans-stack/scripts"]);
		assertNothingStack(tree, "apps/");
	});

	it("writes starter design tokens and fonts with a new design system", async () => {
		const tree = createOutsideTree();
		const callback = await deployableWebAppGenerator(tree, { createDesignSystem: "ui", name: "snap" });

		assert.equal(typeof callback, "function");
		assert.equal(readJson(tree, "ui-libs/ui/package.json").name, "@acme/ui");
		const tokens = readJson(tree, "ui-libs/design-tokens/package.json");
		assert.equal(tokens.name, "@acme/design-tokens");
		assert.equal(tokens.nx.targets.generate.command, "stack-scripts design-tokens");
		assert.ok(tree.exists("ui-libs/design-tokens/fonts/LICENSES.txt"));
		assert.ok(tree.read("ui-libs/design-tokens/fonts/Inter-Medium.ttf").length > 10_000);
		assert.ok(read(tree, "pnpm-workspace.yaml").includes('"ui-libs/*"'));
	});

	it("makes a docs site that runs the checks as commands", async () => {
		const tree = createOutsideTree();
		// The published plugin fills the catalog; run from source it has no versions to write.
		tree.write("pnpm-workspace.yaml", `packages:\n  - "apps/*"\n\ncatalog:\n${CATALOG}`);
		await docsSiteGenerator(tree, { designSystem: "none", name: "docs" });

		const { targets } = readJson(tree, "apps/docs/package.json").nx;
		assert.equal(targets["serve-pages"].options.command, "stack-scripts serve-static dist/client /");
		assert.equal(targets.dev.options.command, "vite");
		assert.ok(readJson(tree, "package.json").scripts["docs:check-links"].includes("stack-scripts check-built-links "));
		assert.ok(!changed(tree).some((file) => file.startsWith("scripts/")));
		assert.ok(!read(tree, "apps/docs/source.config.ts").includes("docs-lint"));
	});

	it("makes a mobile app that runs the Flutter scripts and brand-assets as commands", async () => {
		const tree = createOutsideTree();
		tree.write("gentlemans-stack.config.json", '{"orgId":"com.acme"}\n');
		await mobileAppGenerator(tree, { name: "demo", skipFlutter: true, syncApi: true });

		const { targets } = readJson(tree, "apps/demo/project.json");
		assert.equal(targets["build-check"].command, "stack-scripts flutter-build-check {projectName} {args}");
		assert.equal(targets["sync-api"].command, "stack-scripts flutter-sync-api-schema {projectName} {args}");
		assert.equal(targets.capture.command, "brand-assets capture --app={projectName} {args}");
		const { devDependencies } = readJson(tree, "package.json");
		assert.ok(devDependencies["@gentlemans-stack/brand-assets"]);
		assert.ok(tree.exists("ui-libs/design-tokens/src/tokens.json"));
		assert.ok(read(tree, "apps/demo/pubspec.yaml").includes("assets/fonts/Inter-Bold.ttf"));
		assert.ok(!read(tree, "apps/demo/analysis_options.yaml").includes("sync-from-stack"));
		assert.ok(!read(tree, "apps/demo/README.md").includes("todo-ui"));
	});

	it("declares the fonts of the project's own tokens and leaves them alone", async () => {
		const tree = createOutsideTree();
		const tokens = JSON.stringify({
			font: {
				emoji: { family: "Noto Emoji", files: [{ file: "Emoji.ttf" }] },
				sans: { family: "Open Sans", files: [{ file: "OpenSans.ttf", weight: 400 }] },
			},
		});
		tree.write("ui-libs/design-tokens/src/tokens.json", tokens);
		tree.write("ui-libs/design-tokens/scripts/generate.mjs", "");
		await mobileAppGenerator(tree, { name: "demo", orgId: "com.acme", skipFlutter: true });

		assert.ok(read(tree, "apps/demo/pubspec.yaml").includes("- family: OpenSans"));
		assert.equal(read(tree, "ui-libs/design-tokens/src/tokens.json"), tokens);
		assert.ok(!tree.exists("ui-libs/design-tokens/fonts"));
	});

	it("stops before writing without an organization ID or with tokens nothing can generate", async () => {
		const cases = [
			[{}, {}, NO_ORG_ID],
			[{ "ui-libs/design-tokens/README.md": "" }, { orgId: "com.acme" }, NO_TOKENS_FILE],
			[{ "ui-libs/design-tokens/src/tokens.json": "{}" }, { orgId: "com.acme" }, NO_GENERATOR],
		];
		for (const [files, options, error] of cases) {
			const tree = createOutsideTree();
			for (const [file, content] of Object.entries(files)) {
				tree.write(file, content);
			}
			const before = changed(tree);
			// biome-ignore lint/performance/noAwaitInLoops: one tree per case
			await assert.rejects(mobileAppGenerator(tree, { name: "demo", skipFlutter: true, ...options }), error);
			assert.deepEqual(changed(tree), before);
		}
		const tree = createOutsideTree();
		tree.write("ui-libs/design-tokens/README.md", "");
		const before = changed(tree);
		await assert.rejects(deployableWebAppGenerator(tree, { createDesignSystem: "ui", name: "snap" }), NO_TOKENS_FILE);
		assert.deepEqual(changed(tree), before);
		await assert.rejects(mobileAppRenameGenerator(tree, { name: "missing" }));
	});
});

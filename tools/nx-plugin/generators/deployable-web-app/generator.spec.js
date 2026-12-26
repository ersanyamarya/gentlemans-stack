const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const { deployableWebAppGenerator } = require("./generator");
const { seedStackWorkspace } = require("../shared/stack-workspace.test-helper");

const SERVICE_NAME = /serviceName: ["']customer-portal["']/u;
const WEB_IMPORT = /import\(["']@[\w-]+\/observability\/web["']\)/u;

const createWorkspaceTree = () => {
	const tree = createStackTree();
	tree.write("tsconfig.json", '{"extends":"./tsconfig.base.json","files":[],"references":[]}\n');
	return tree;
};

const readJson = (tree, path) => JSON.parse(tree.read(path, "utf8"));
const ERROR_SCREEN = "src/features/errors/error-screen.tsx";
const ERROR_MESSAGE_KEYS = ["error_screen_title", "error_screen_description", "error_screen_retry", "error_screen_home"];

const filesUnder = (tree, dir) =>
	tree.children(dir).flatMap((name) => {
		const path = `${dir}/${name}`;
		return tree.isFile(path) ? [path] : filesUnder(tree, path);
	});
const isMissingDesignSystemNameError = (error) => error instanceof Error && error.message.includes("--createDesignSystem=<name>");

const addExistingDesignSystem = (tree) => {
	tree.write("ui-libs/design-system/package.json", '{"name":"@gentlemans-stack/design-system","nx":{"name":"design-system"}}\n');
	tree.write("ui-libs/design-system/tsconfig.lib.json", "{}\n");
};

const createStackTree = () => seedStackWorkspace(createTreeWithEmptyWorkspace());

describe("deployableWebAppGenerator", () => {
	it("creates a localized standalone app with neutral local styles by default", async () => {
		const tree = createWorkspaceTree();
		await deployableWebAppGenerator(tree, { name: "customer-portal" });
		const packageJson = readJson(tree, "apps/customer-portal/package.json");
		const settings = readJson(tree, "apps/customer-portal/project.inlang/settings.json");
		const viteConfig = tree.read("apps/customer-portal/vite.config.mts", "utf8");

		assert.deepEqual(settings.locales, ["en", "de"]);
		assert.equal(settings.baseLocale, "en");
		assert.equal(packageJson.dependencies["@tanstack/react-start"], "catalog:");
		assert.ok(viteConfig.includes("nitro") && viteConfig.includes("node-server"));
		assert.ok(viteConfig.includes("paraglideVitePlugin"));
		// A layout other than the CLI's lets a build delete files a typecheck running beside it is reading.
		assert.ok(viteConfig.includes('outputStructure: "message-modules"'));
		assert.ok(tree.exists("apps/customer-portal/src/styles.css"));
		assert.ok(tree.exists("apps/customer-portal/messages/de.json"));
		assert.ok(tree.read("apps/customer-portal/Dockerfile", "utf8").includes('CMD [ "node", "server/index.mjs" ]'));
	});

	it("starts browser observability from the root route by default", async () => {
		const tree = createWorkspaceTree();
		await deployableWebAppGenerator(tree, { name: "customer-portal" });
		const root = "apps/customer-portal";
		const rootRoute = tree.read(`${root}/src/routes/__root.tsx`, "utf8");
		const observability = tree.read(`${root}/src/lib/observability.ts`, "utf8");

		assert.equal(readJson(tree, `${root}/package.json`).dependencies["@gentlemans-stack/observability"], "workspace:*");
		assert.ok(
			readJson(tree, `${root}/tsconfig.app.json`).references.some(
				({ path }) => path === "../../libs/observability/tsconfig.lib.json"
			)
		);
		assert.ok(rootRoute.includes("startBrowserObservability().catch"));
		assert.ok(rootRoute.includes("useEffect"));
		assert.ok(observability.includes("VITE_OTEL_COLLECTOR_URL") && observability.includes("VITE_API_ORIGINS"));
		assert.match(observability, SERVICE_NAME);
		assert.match(observability, WEB_IMPORT);
		assert.ok(tree.read(`${root}/README.md`, "utf8").includes("VITE_OTEL_COLLECTOR_URL"));
	});

	it("leaves the app uninstrumented with --observability=none", async () => {
		const tree = createWorkspaceTree();
		await deployableWebAppGenerator(tree, { name: "customer-portal", observability: "none" });
		const root = "apps/customer-portal";
		const rootRoute = tree.read(`${root}/src/routes/__root.tsx`, "utf8");

		assert.ok(!tree.exists(`${root}/src/lib/observability.ts`));
		assert.equal(readJson(tree, `${root}/package.json`).dependencies["@gentlemans-stack/observability"], undefined);
		assert.ok(!readJson(tree, `${root}/tsconfig.app.json`).references.some(({ path }) => path.includes("observability")));
		assert.ok(!(rootRoute.includes("observability") || rootRoute.includes("useEffect")));
		assert.ok(!tree.read(`${root}/README.md`, "utf8").includes("VITE_OTEL"));
	});

	it("adds the error screen, error queue, release and source-map wiring with --observability=otel", async () => {
		const tree = createWorkspaceTree();
		await deployableWebAppGenerator(tree, { name: "customer-portal" });
		const root = "apps/customer-portal";
		const rootRoute = tree.read(`${root}/src/routes/__root.tsx`, "utf8");
		const router = tree.read(`${root}/src/router.tsx`, "utf8");
		const viteConfig = tree.read(`${root}/vite.config.mts`, "utf8");
		const { build } = readJson(tree, `${root}/package.json`).nx.targets;
		const observability = tree.read(`${root}/src/lib/observability.ts`, "utf8");

		assert.ok(tree.exists(`${root}/${ERROR_SCREEN}`));
		assert.ok(rootRoute.includes("shellComponent") && rootRoute.includes("ERROR_QUEUE_SCRIPT"));
		assert.ok(router.includes("defaultErrorComponent") && router.includes("defaultOnCatch"));
		assert.ok(viteConfig.includes('sourcemap: "hidden"') && viteConfig.includes("VITE_RELEASE"));
		assert.ok(build.options.command.includes("keep-source-maps.mjs"));
		assert.ok(build.outputs.includes("{projectRoot}/.source-maps"));
		assert.ok(observability.includes("serviceVersion: import.meta.env.VITE_RELEASE"));
	});

	it("ships the error screen without telemetry with --observability=none", async () => {
		const tree = createWorkspaceTree();
		await deployableWebAppGenerator(tree, { name: "customer-portal", observability: "none" });
		const root = "apps/customer-portal";
		const rootRoute = tree.read(`${root}/src/routes/__root.tsx`, "utf8");
		const router = tree.read(`${root}/src/router.tsx`, "utf8");
		const viteConfig = tree.read(`${root}/vite.config.mts`, "utf8");
		const { build } = readJson(tree, `${root}/package.json`).nx.targets;

		assert.ok(tree.exists(`${root}/${ERROR_SCREEN}`));
		assert.ok(rootRoute.includes("shellComponent"));
		assert.ok(router.includes("defaultErrorComponent"));
		assert.ok(!filesUnder(tree, root).some((file) => tree.read(file, "utf8").includes("@gentlemans-stack/observability")));
		assert.ok(!router.includes("defaultOnCatch"));
		assert.ok(!rootRoute.includes("ERROR_QUEUE_SCRIPT"));
		assert.ok(!viteConfig.includes("sourcemap"));
		assert.equal(build.options.command, "NODE_ENV=production vite build");
		assert.equal(build.outputs, undefined);
	});

	it("gives both router templates and every locale the error screen messages", async () => {
		const localized = createWorkspaceTree();
		addExistingDesignSystem(localized);
		localized.write(
			"ui-libs/design-system/src/index.ts",
			'export { createLocalizedRouter } from "./router/create-localized-router";\n'
		);
		await deployableWebAppGenerator(localized, { designSystem: "design-system", name: "localized-app" });
		const plain = createWorkspaceTree();
		await deployableWebAppGenerator(plain, { name: "plain-app" });

		for (const [tree, root] of [
			[localized, "apps/localized-app"],
			[plain, "apps/plain-app"],
		]) {
			const router = tree.read(`${root}/src/router.tsx`, "utf8");
			assert.ok(router.includes("defaultErrorComponent"));
			for (const locale of readJson(tree, `${root}/project.inlang/settings.json`).locales) {
				const messages = readJson(tree, `${root}/messages/${locale}.json`);
				for (const key of ERROR_MESSAGE_KEYS) {
					assert.equal(typeof messages[key], "string", `${root} ${locale} is missing ${key}`);
				}
			}
		}
		assert.ok(localized.read("apps/localized-app/src/router.tsx", "utf8").includes("createLocalizedRouter"));
		assert.ok(!plain.read("apps/plain-app/src/router.tsx", "utf8").includes("createLocalizedRouter"));
	});

	it("does not fail the test target before any spec exists", async () => {
		const tree = createWorkspaceTree();
		await deployableWebAppGenerator(tree, { name: "customer-portal" });

		assert.equal(
			readJson(tree, "apps/customer-portal/package.json").nx.targets.test.options.command,
			"vitest run --passWithNoTests"
		);
	});

	it("links an existing design system and configures its source alias", async () => {
		const tree = createWorkspaceTree();
		addExistingDesignSystem(tree);
		await deployableWebAppGenerator(tree, { designSystem: "design-system", name: "docs-portal" });
		const packageJson = readJson(tree, "apps/docs-portal/package.json");
		const tsConfig = readJson(tree, "apps/docs-portal/tsconfig.app.json");
		const rootRoute = tree.read("apps/docs-portal/src/routes/__root.tsx", "utf8");
		const viteConfig = tree.read("apps/docs-portal/vite.config.mts", "utf8");

		assert.equal(packageJson.dependencies["@gentlemans-stack/design-system"], "workspace:*");
		assert.ok(tsConfig.references.some(({ path }) => path.includes("design-system")));
		assert.ok(rootRoute.includes("@gentlemans-stack/design-system/styles.css"));
		assert.ok(viteConfig.includes("../../ui-libs/design-system/src"));
		assert.ok(!tree.exists("apps/docs-portal/src/styles.css"));
	});

	it("wires up the shared app-shell helpers when the linked design system exports them", async () => {
		const tree = createWorkspaceTree();
		addExistingDesignSystem(tree);
		tree.write(
			"ui-libs/design-system/src/index.ts",
			'export { createLocalizedRouter } from "./router/create-localized-router";\nexport { getLocaleLinks } from "./i18n/locale-links";\nexport { ThemeToggle } from "./components/ui/theme-toggle";\nexport { createThemeInitScript, ThemeProvider } from "./theme";\n'
		);
		await deployableWebAppGenerator(tree, { designSystem: "design-system", name: "shell-app" });
		const router = tree.read("apps/shell-app/src/router.tsx", "utf8");
		const rootRoute = tree.read("apps/shell-app/src/routes/__root.tsx", "utf8");
		const indexRoute = tree.read("apps/shell-app/src/routes/index.tsx", "utf8");

		assert.ok(router.includes("createLocalizedRouter"));
		assert.ok(rootRoute.includes("ThemeProvider"));
		assert.ok(rootRoute.includes("createThemeInitScript"));
		assert.ok(indexRoute.includes("getLocaleLinks"));
		assert.ok(indexRoute.includes("ThemeToggle"));
	});

	it("falls back to inline templates when the linked design system exports none of the shared helpers", async () => {
		const tree = createWorkspaceTree();
		addExistingDesignSystem(tree);
		await deployableWebAppGenerator(tree, { designSystem: "design-system", name: "plain-app" });
		const router = tree.read("apps/plain-app/src/router.tsx", "utf8");
		const rootRoute = tree.read("apps/plain-app/src/routes/__root.tsx", "utf8");

		assert.ok(router.includes("createRouter") && !router.includes("createLocalizedRouter"));
		assert.ok(!rootRoute.includes("ThemeProvider"));
	});

	it("creates and links a shadcn-ready design system", async () => {
		const tree = createWorkspaceTree();
		await deployableWebAppGenerator(tree, {
			createDesignSystem: "customer-design-system",
			designSystem: "create-new",
			localization: "de,en",
			name: "customer-app",
		});
		const appPackage = readJson(tree, "apps/customer-app/package.json");
		const designPackage = readJson(tree, "ui-libs/customer-design-system/package.json");
		const shadcnConfig = readJson(tree, "ui-libs/customer-design-system/components.json");
		const rootTsConfig = readJson(tree, "tsconfig.json");

		assert.equal(appPackage.dependencies["@gentlemans-stack/customer-design-system"], "workspace:*");
		assert.equal(designPackage.exports["./styles.css"], "./src/styles/globals.css");
		assert.equal(shadcnConfig.tailwind.css, "src/styles/globals.css");
		assert.equal(shadcnConfig.rsc, false);
		const styles = tree.read("ui-libs/customer-design-system/src/styles/globals.css", "utf8");
		assert.ok(styles.includes('@import "./tokens.css";'));
		assert.ok(!styles.includes("oklch"));
		assert.ok(tree.exists("ui-libs/customer-design-system/src/lib/utils.ts"));
		assert.ok(rootTsConfig.references.some(({ path }) => path === "./ui-libs/customer-design-system"));
		assert.ok(rootTsConfig.references.some(({ path }) => path === "./apps/customer-app"));
	});

	it("rejects invalid localization and design-system combinations", async () => {
		const invalidLocalizationTree = createWorkspaceTree();
		await assert.rejects(
			deployableWebAppGenerator(invalidLocalizationTree, { localization: "english,de", name: "invalid-app" }),
			(error) => error.message.startsWith("localization must contain")
		);

		const conflictingDesignSystemTree = createWorkspaceTree();
		await assert.rejects(
			deployableWebAppGenerator(conflictingDesignSystemTree, {
				createDesignSystem: "new-design-system",
				designSystem: "design-system",
				name: "invalid-app",
			}),
			(error) => error.message === "Use either designSystem or createDesignSystem, not both."
		);
	});

	it("requires an explicit new design-system name when non-interactive", async () => {
		const tree = createWorkspaceTree();
		const previousInteractive = process.env.NX_INTERACTIVE;
		process.env.NX_INTERACTIVE = "false";

		try {
			await assert.rejects(
				deployableWebAppGenerator(tree, { designSystem: "create-new", name: "invalid-app" }),
				isMissingDesignSystemNameError
			);
		} finally {
			if (previousInteractive === undefined) {
				delete process.env.NX_INTERACTIVE;
			} else {
				process.env.NX_INTERACTIVE = previousInteractive;
			}
		}
	});
});

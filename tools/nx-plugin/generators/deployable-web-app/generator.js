const { createInterface } = require("node:readline/promises");
const { formatFiles, installPackagesTask, joinPathFragments, names, workspaceRoot } = require("@nx/devkit");
const { infersViteTargets, isStackWorkspace, runnableTargets, scriptCommand } = require("../shared/app-utils");
const { assertDesignTokens, ensureDesignTokens, runTokenGenerator } = require("../shared/design-tokens");
const {
	addRootDevDependencies,
	addRootTypeScriptReference,
	assertProjectRootAvailable,
	createProjectTsConfig,
	ensureCatalogFor,
	ensureWorkspaceRoot,
	getProjectScope,
	stackDependency,
	writeJson,
} = require("../shared/generator-utils");

const SHARED_APP_SHELL_EXPORTS = [
	"createLocalizedRouter",
	"createThemeInitScript",
	"getLocaleLinks",
	"ThemeProvider",
	"ThemeToggle",
];

const localePattern = /^[a-z]{2}(?:-[A-Z]{2})?$/u;
const packageScopePattern = /^@[^/]+\//u;
const projectNamePattern = /^[a-z][a-z0-9-]*$/u;

const parseLocalization = (options) => {
	if (options.localization && (options.baseLocale || options.locales)) {
		throw new Error("Use localization instead of combining locales and baseLocale.");
	}

	const locales = options.localization
		? [...new Set(options.localization.split(",").map((locale) => locale.trim()))]
		: [...new Set(options.locales ?? ["en", "de"])];
	const baseLocale = options.localization ? locales[0] : (options.baseLocale ?? "en");

	if (locales.length === 0 || locales.some((locale) => !localePattern.test(locale))) {
		throw new Error("localization must contain one or more comma-separated locale codes such as en,de or de,en.");
	}
	if (!locales.includes(baseLocale)) {
		throw new Error(`baseLocale (${baseLocale}) must be included in locales.`);
	}

	return { baseLocale, locales };
};

const promptForDesignSystemName = async () => {
	if (process.env.NX_INTERACTIVE === "false" || !process.stdin.isTTY) {
		throw new Error("create-new requires --createDesignSystem=<name> when running non-interactively.");
	}

	const prompt = createInterface({ input: process.stdin, output: process.stdout });
	try {
		const answer = (await prompt.question("What should the new design system be named? ")).trim();
		if (!projectNamePattern.test(answer)) {
			throw new Error("The design system name must use lowercase letters, numbers, and hyphens.");
		}
		return names(answer).fileName;
	} finally {
		prompt.close();
	}
};

/** Discovers every existing `ui-libs/*` package so the design-system prompt never hardcodes a name. */
const listExistingDesignSystems = (tree) => {
	if (!tree.exists("ui-libs")) {
		return [];
	}
	return tree
		.children("ui-libs")
		.filter((projectName) => tree.exists(joinPathFragments("ui-libs", projectName, "package.json")))
		.map((projectName) => {
			const packageJson = JSON.parse(tree.read(joinPathFragments("ui-libs", projectName, "package.json"), "utf8"));
			return { packageName: packageJson.name, projectName, projectRoot: joinPathFragments("ui-libs", projectName) };
		});
};

const promptForExistingDesignSystem = async (tree) => {
	if (process.env.NX_INTERACTIVE === "false" || !process.stdin.isTTY) {
		return "none";
	}
	const existing = listExistingDesignSystems(tree);
	const choices = ["none", ...existing.map((designSystem) => designSystem.projectName), "create-new"];
	const prompt = createInterface({ input: process.stdin, output: process.stdout });
	try {
		const answer = (await prompt.question(`Which design system should this app use? (${choices.join(" / ")}) [none] `)).trim();
		return answer || "none";
	} finally {
		prompt.close();
	}
};

const normalizeOptions = async (tree, options) => {
	const projectName = names(options.name).fileName;
	const { baseLocale, locales } = parseLocalization(options);
	let existingDesignSystem = options.designSystem ?? (await promptForExistingDesignSystem(tree));
	let createDesignSystem = options.createDesignSystem ? names(options.createDesignSystem).fileName : undefined;

	if (existingDesignSystem === "create-new") {
		createDesignSystem ??= await promptForDesignSystemName();
		existingDesignSystem = "none";
	}
	if (createDesignSystem && existingDesignSystem !== "none") {
		throw new Error("Use either designSystem or createDesignSystem, not both.");
	}

	return {
		baseLocale,
		createDesignSystem,
		existingDesignSystem,
		locales,
		observability: options.observability ?? "otel",
		projectName,
		projectRoot: joinPathFragments("apps", projectName),
	};
};

const resolveExistingDesignSystem = (tree, designSystem) => {
	if (designSystem === "none") {
		return;
	}
	const projectName = designSystem.replace(packageScopePattern, "");
	const projectRoot = joinPathFragments("ui-libs", projectName);
	const packagePath = joinPathFragments(projectRoot, "package.json");
	if (!tree.exists(packagePath)) {
		throw new Error(`Design system ${designSystem} was not found at ${packagePath}.`);
	}
	const packageJson = JSON.parse(tree.read(packagePath, "utf8"));
	return { packageName: packageJson.name, projectName, projectRoot };
};

/** Which shared app-shell helpers a resolved design system actually exports, so generated apps only wire up what's there. */
const designSystemShellExports = (tree, designSystem) => {
	if (!designSystem) {
		return new Set();
	}
	const indexPath = joinPathFragments(designSystem.projectRoot, "src/index.ts");
	if (!tree.exists(indexPath)) {
		return new Set();
	}
	const content = tree.read(indexPath, "utf8");
	return new Set(SHARED_APP_SHELL_EXPORTS.filter((exportName) => content.includes(exportName)));
};

const createDesignSystemPackage = (tree, designSystemName) => {
	const projectName = names(designSystemName).fileName;
	const projectRoot = joinPathFragments("ui-libs", projectName);
	assertProjectRootAvailable(tree, projectRoot);

	const packageName = `${getProjectScope(tree)}/${projectName}`;
	ensureDesignTokens(tree);
	ensureWorkspaceRoot(tree, "ui-libs");
	tree.write(
		`${projectRoot}/package.json`,
		`${JSON.stringify(
			{
				dependencies: {
					"class-variance-authority": "catalog:",
					clsx: "catalog:",
					"lucide-react": "catalog:",
					"radix-ui": "catalog:",
					react: "catalog:",
					"react-dom": "catalog:",
					"tailwind-merge": "catalog:",
					"tw-animate-css": "catalog:",
				},
				devDependencies: {
					"@babel/core": "catalog:",
					"@babel/preset-react": "catalog:",
					"@tailwindcss/vite": "catalog:",
					tailwindcss: "catalog:",
				},
				exports: {
					".": { default: "./src/index.ts", import: "./src/index.ts", types: "./src/index.ts" },
					"./package.json": "./package.json",
					"./styles.css": "./src/styles/globals.css",
				},
				main: "./src/index.ts",
				name: packageName,
				nx: { name: projectName },
				private: true,
				types: "./src/index.ts",
				version: "0.0.1",
			},
			null,
			2
		)}\n`
	);
	writeJson(
		tree,
		`${projectRoot}/tsconfig.json`,
		createProjectTsConfig([{ path: "./tsconfig.lib.json" }], { paths: { "@/*": ["./src/*"] } })
	);
	tree.write(
		`${projectRoot}/tsconfig.lib.json`,
		`${JSON.stringify(
			{
				compilerOptions: {
					emitDeclarationOnly: true,
					jsx: "react-jsx",
					lib: ["dom", "dom.iterable", "es2022"],
					module: "esnext",
					moduleResolution: "bundler",
					outDir: "dist",
					paths: { "@/*": ["./src/*"] },
					rootDir: "src",
					tsBuildInfoFile: "dist/tsconfig.lib.tsbuildinfo",
					types: ["node"],
				},
				exclude: ["dist", "out-tsc", "src/**/*.spec.*", "src/**/*.test.*"],
				extends: "../../tsconfig.base.json",
				include: ["src/**/*.ts", "src/**/*.tsx"],
			},
			null,
			2
		)}\n`
	);
	tree.write(
		`${projectRoot}/components.json`,
		`${JSON.stringify(
			{
				$schema: "https://ui.shadcn.com/schema.json",
				aliases: {
					components: "@/components",
					hooks: "@/hooks",
					lib: "@/lib",
					ui: "@/components/ui",
					utils: "@/lib/utils",
				},
				iconLibrary: "lucide",
				registries: {},
				rsc: false,
				style: "new-york",
				tailwind: { baseColor: "neutral", config: "", css: "src/styles/globals.css", cssVariables: true, prefix: "" },
				tsx: true,
			},
			null,
			2
		)}\n`
	);
	tree.write(
		`${projectRoot}/.babelrc`,
		`${JSON.stringify({ presets: [["@babel/preset-react", { runtime: "automatic" }]] }, null, 2)}\n`
	);
	tree.write(
		`${projectRoot}/src/lib/utils.ts`,
		'import { clsx, type ClassValue } from "clsx";\nimport { twMerge } from "tailwind-merge";\n\nexport const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));\n'
	);
	tree.write(`${projectRoot}/src/index.ts`, 'export { cn } from "./lib/utils";\n');
	tree.write(`${projectRoot}/src/styles/globals.css`, createStyles(true));
	tree.write(
		`${projectRoot}/README.md`,
		`# ${packageName}\n\nSource-only shadcn/ui design system generated for this workspace.\n\nAdd components with \`pnpm dlx shadcn@latest add <component> -c ${projectRoot}\`, then export them from \`src/index.ts\`. Consuming Vite apps must alias \`@\` to this package's \`src\` directory because generated shadcn components use the scoped \`@/*\` imports.\n`
	);
	addRootTypeScriptReference(tree, projectRoot);
	ensureCatalogFor(tree, `${projectRoot}/package.json`);
	return { packageName, projectName, projectRoot };
};

const createStyles = (forDesignSystem) => `@import "tailwindcss";
${forDesignSystem ? '@import "tw-animate-css";\n@import "./tokens.css";\n\n@source "../components";\n@source "../lib";\n' : ""}
@custom-variant dark (&:is(.dark *));

@theme inline {
	--color-background: var(--background);
	--color-foreground: var(--foreground);
	--color-card: var(--card);
	--color-card-foreground: var(--card-foreground);
	--color-primary: var(--primary);
	--color-primary-foreground: var(--primary-foreground);
	--color-muted: var(--muted);
	--color-muted-foreground: var(--muted-foreground);
	--color-border: var(--border);
	--color-ring: var(--ring);
${forDesignSystem ? "\t--font-sans: var(--font-sans);\n" : ""}	--radius-sm: calc(var(--radius) - 4px);
	--radius-md: calc(var(--radius) - 2px);
	--radius-lg: var(--radius);
	--radius-xl: calc(var(--radius) + 4px);
}

${
	forDesignSystem
		? ""
		: `:root {
	--background: oklch(1 0 0);
	--foreground: oklch(0.145 0 0);
	--card: oklch(1 0 0);
	--card-foreground: oklch(0.145 0 0);
	--primary: oklch(0.205 0 0);
	--primary-foreground: oklch(0.985 0 0);
	--muted: oklch(0.97 0 0);
	--muted-foreground: oklch(0.556 0 0);
	--border: oklch(0.922 0 0);
	--ring: oklch(0.708 0 0);
	--radius: 0.625rem;
	color-scheme: light;
}

.dark {
	--background: oklch(0.145 0 0);
	--foreground: oklch(0.985 0 0);
	--card: oklch(0.205 0 0);
	--card-foreground: oklch(0.985 0 0);
	--primary: oklch(0.922 0 0);
	--primary-foreground: oklch(0.205 0 0);
	--muted: oklch(0.269 0 0);
	--muted-foreground: oklch(0.708 0 0);
	--border: oklch(1 0 0 / 10%);
	--ring: oklch(0.556 0 0);
	color-scheme: dark;
}

`
}@layer base {
	* {
		@apply border-border outline-ring/50;
	}

	body {
		@apply bg-background text-foreground;
${forDesignSystem ? "\t\tfont-family: var(--font-sans);\n" : ""}		margin: 0;
	}
}
`;

// With telemetry, the build also moves its source maps out of the public folder, and the values it bakes into the bundle
// are cache inputs, so a new one rebuilds.
const DOCKER_SCRIPT = "scripts/docker/build-docker-image.mjs";
const SOURCE_MAPS_SCRIPT = "scripts/observability/keep-source-maps.mjs";

const createBuildTarget = (tree, projectRoot, usesOtel) => ({
	dependsOn: ["generate-i18n", "^build"],
	...(usesOtel
		? {
				inputs: [
					"production",
					"^production",
					{ externalDependencies: ["vite"] },
					{ dependentTasksOutputFiles: "**/*", transitive: true },
					{ env: "VITE_API_ORIGINS" },
					{ env: "VITE_OTEL_COLLECTOR_URL" },
					{ env: "VITE_RELEASE" },
					tree.exists(SOURCE_MAPS_SCRIPT)
						? `{workspaceRoot}/${SOURCE_MAPS_SCRIPT}`
						: { externalDependencies: ["@gentlemans-stack/scripts"] },
				],
				outputs: ["{projectRoot}/.output", "{projectRoot}/.source-maps"],
			}
		: {}),
	options: {
		command: `NODE_ENV=production vite build${
			usesOtel ? ` && ${scriptCommand(tree, { command: "keep-source-maps", file: SOURCE_MAPS_SCRIPT, prefix: "../../" })} .` : ""
		}`,
		cwd: projectRoot,
	},
});

const createAppPackage = (tree, { designSystem, projectName, projectRoot, usesOtel }) => ({
	dependencies: {
		...(designSystem ? { [designSystem.packageName]: "workspace:*" } : {}),
		...(usesOtel ? { "@gentlemans-stack/observability": stackDependency(tree, "@gentlemans-stack/observability").range } : {}),
		"@tanstack/react-router": "catalog:",
		"@tanstack/react-start": "catalog:",
		react: "catalog:",
		"react-dom": "catalog:",
	},
	devDependencies: {
		"@inlang/paraglide-js": "catalog:",
		"@tailwindcss/vite": "catalog:",
		"@vitejs/plugin-react": "catalog:",
		nitro: "catalog:",
		tailwindcss: "catalog:",
		typescript: "catalog:",
		vite: "catalog:",
		vitest: "catalog:",
	},
	name: `${getProjectScope(tree)}/${projectName}`,
	nx: {
		name: projectName,
		targets: runnableTargets(tree, {
			build: createBuildTarget(tree, projectRoot, usesOtel),
			// Without `@nx/vite` nothing infers it.
			...(isStackWorkspace(tree) || infersViteTargets(tree)
				? {}
				: { dev: { continuous: true, dependsOn: ["generate-i18n"], options: { command: "vite", cwd: projectRoot } } }),
			"docker:build": {
				command: `${scriptCommand(tree, { command: "docker-build", file: DOCKER_SCRIPT, prefix: "../../" })} ${projectName}`,
				dependsOn: ["build"],
				options: { cwd: projectRoot },
			},
			"docker:run": {
				command: `${scriptCommand(tree, { command: "docker-run", file: "scripts/docker/run-docker-image.mjs", prefix: "../../" })} ${projectName}`,
				options: { cwd: projectRoot },
			},
			"generate-i18n": {
				cache: true,
				executor: "nx:run-commands",
				inputs: [
					"{projectRoot}/messages/**/*",
					"{projectRoot}/project.inlang/**/*",
					{ externalDependencies: ["@inlang/paraglide-js"] },
				],
				options: {
					command:
						"paraglide-js compile --project ./project.inlang --outdir ./src/paraglide --strategy url baseLocale --emit-ts-declarations --silent",
					cwd: projectRoot,
				},
				outputs: ["{projectRoot}/src/paraglide"],
			},
			test: {
				dependsOn: ["generate-i18n"],
				options: { command: "vitest run --passWithNoTests", cwd: projectRoot },
			},
			typecheck: {
				dependsOn: ["generate-i18n", "^typecheck"],
				options: { command: "tsc --build tsconfig.app.json --emitDeclarationOnly", cwd: projectRoot },
			},
		}),
	},
	private: true,
	version: "0.0.1",
});

const createViteConfig = ({ baseLocale, designSystem, locales, projectName, usesOtel }) => {
	const localized = locales
		.filter((locale) => locale !== baseLocale)
		.map((locale) => `["${locale}", "/${locale}/:path(.*)?"]`)
		.join(", ");
	const aliasImport = designSystem ? 'import { fileURLToPath } from "node:url";\n' : "";
	const alias = designSystem
		? `
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("../../${designSystem.projectRoot}/src", import.meta.url)),
		},
	},`
		: "";
	return `${aliasImport}import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
${
	usesOtel
		? `import packageJson from "./package.json" with { type: "json" };

// Which release an error report came from. A deploy sets it to the commit SHA; otherwise it is the package version.
process.env.VITE_RELEASE ||= packageJson.version;
`
		: ""
}
export default defineConfig({
	cacheDir: "../../node_modules/.vite/apps/${projectName}",
	plugins: [
		tanstackStart(),
		paraglideVitePlugin({
			emitTsDeclarations: true,
			outdir: "./src/paraglide",
			// The layout the CLI (generate-i18n) writes. The Vite default differs, and its build deletes files a typecheck is reading.
			outputStructure: "message-modules",
			project: "./project.inlang",
			strategy: ["url", "baseLocale"],${
				localized
					? `
			urlPatterns: [{ localized: [${localized}], pattern: "/:path(.*)?" }],`
					: ""
			}
		}),
		viteReact(),
		tailwindcss(),
		nitro({ preset: "node-server" }),
	],${
		usesOtel
			? `
	// Hidden maps decode production stacks. The build moves them out of the public folder (keep-source-maps.mjs).
	environments: { client: { build: { sourcemap: "hidden" } } },`
			: ""
	}${alias}
	root: import.meta.dirname,
	server: { host: "localhost", port: 4200 },
});
`;
};

const createRootRoute = (designSystem, shellExports, projectName, usesOtel) => {
	const hasTheme = shellExports.has("ThemeProvider") && shellExports.has("createThemeInitScript");
	const themeImport = hasTheme ? `import { createThemeInitScript, ThemeProvider } from "${designSystem.packageName}";\n` : "";
	const themeConstants = hasTheme
		? `\nconst THEME_STORAGE_KEY = "${projectName}-theme";\nconst THEME_INIT_SCRIPT = createThemeInitScript(THEME_STORAGE_KEY);\n`
		: "";
	const themeHead = hasTheme
		? "\n\t\t\t{/* biome-ignore lint/security/noDangerouslySetInnerHtml: fixed first-party script constant, never user input */}\n\t\t\t<script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />"
		: "";
	const bodyChildren = hasTheme
		? "\n\t\t\t<ThemeProvider storageKey={THEME_STORAGE_KEY}>\n\t\t\t\t{children}\n\t\t\t</ThemeProvider>\n\t\t\t<Scripts />\n\t\t"
		: "\n\t\t\t{children}\n\t\t\t<Scripts />\n\t\t";
	const errorQueueImport = usesOtel ? 'import { ERROR_QUEUE_SCRIPT } from "@gentlemans-stack/observability/web-errors";\n' : "";
	const errorQueueHead = usesOtel
		? "\n\t\t\t{/* First, so an error thrown before any module runs is kept until OpenTelemetry loads. */}\n\t\t\t{/* biome-ignore lint/security/noDangerouslySetInnerHtml: fixed first-party script constant, never user input */}\n\t\t\t<script dangerouslySetInnerHTML={{ __html: ERROR_QUEUE_SCRIPT }} />"
		: "";

	return `/// <reference types="vite/client" />
import "${designSystem ? `${designSystem.packageName}/styles.css` : "../styles.css"}";
${themeImport}${errorQueueImport}import { createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import type { ReactNode } from "react";${usesOtel ? '\nimport { useEffect } from "react";' : ""}
${usesOtel ? 'import { startBrowserObservability } from "../lib/observability";\n' : ""}import { getLocale } from "../paraglide/runtime.js";
${themeConstants}
// The document is the shell, not the root route's component: an error screen replaces the component, and it still needs
// \`<html>\`, the styles and the scripts.
const RootDocument = ({ children }: { children: ReactNode }) ${usesOtel ? "=> {\n\tuseEffect(() => {\n\t\tstartBrowserObservability().catch(() => undefined);\n\t}, []);\n\n\treturn (" : "=> ("}
	<html lang={getLocale()}${hasTheme ? " suppressHydrationWarning" : ""}>
		<head>${errorQueueHead}
			<HeadContent />${themeHead}
		</head>
		<body>${bodyChildren}</body>
	</html>
${usesOtel ? "\t);\n};" : ");"}

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ content: "width=device-width, initial-scale=1", name: "viewport" },
			{ content: "A generated multilingual TanStack Start application.", name: "description" },
			{ title: "Generated web app" },
		],
	}),
	shellComponent: RootDocument,
});
`;
};

/** Plain Tailwind, so it works with and without a design system. The error is reported, never shown. */
const createErrorScreen = () => `import type { ErrorComponentProps } from "@tanstack/react-router";
import { Link, useRouter } from "@tanstack/react-router";
import { m } from "../../paraglide/messages.js";

export const ErrorScreen = ({ reset }: ErrorComponentProps) => {
	const router = useRouter();
	const retry = () => {
		reset();
		router.invalidate();
	};

	return (
		<main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-16">
			<h1 className="text-3xl font-bold tracking-tight">{m.error_screen_title()}</h1>
			<p>{m.error_screen_description()}</p>
			<div className="flex gap-4">
				<button className="rounded-md border px-4 py-2" onClick={retry} type="button">
					{m.error_screen_retry()}
				</button>
				<Link className="px-4 py-2 underline" to="/">
					{m.error_screen_home()}
				</Link>
			</div>
		</main>
	);
};
`;

const createObservability = (
	projectName,
	collectorHint
) => `/** The local Collector${collectorHint}. Development uses it unless told otherwise. */
const DEV_COLLECTOR_URL = "http://localhost:4318";

/** Origins of this app's own APIs, comma separated. Only these get a \`traceparent\` header. */
const API_ORIGINS = String(import.meta.env.VITE_API_ORIGINS ?? "")
	.split(",")
	.map((origin) => origin.trim())
	.filter(Boolean);

/**
 * Starts browser tracing, web vitals and error reporting once the page is live. \`VITE_OTEL_COLLECTOR_URL\` sets the Collector
 * (empty turns it off); when unset, development uses the local Collector and a production build sends nothing.
 * Loaded on demand so OpenTelemetry stays out of the server render and the first bundle.
 */
export const startBrowserObservability = async (): Promise<void> => {
	const collectorUrl = import.meta.env.VITE_OTEL_COLLECTOR_URL ?? (import.meta.env.DEV ? DEV_COLLECTOR_URL : undefined);
	if (typeof window === "undefined" || !collectorUrl) {
		return;
	}
	const { initWebObservability } = await import("@gentlemans-stack/observability/web");
	initWebObservability({
		apiOrigins: API_ORIGINS,
		collectorUrl,
		dev: import.meta.env.DEV,
		serviceName: "${projectName}",
		serviceVersion: import.meta.env.VITE_RELEASE,
	});
};
`;

const createIndexRoute = (locales, designSystem, shellExports) => {
	const hasLocaleLinks = shellExports.has("getLocaleLinks");
	const hasThemeToggle = shellExports.has("ThemeToggle");
	const designSystemImports = [...(hasLocaleLinks ? ["getLocaleLinks"] : []), ...(hasThemeToggle ? ["ThemeToggle"] : [])];
	const designSystemImport =
		designSystemImports.length > 0 ? `import { ${designSystemImports.join(", ")} } from "${designSystem.packageName}";\n` : "";

	const nav = hasLocaleLinks
		? `const localeLinks = getLocaleLinks({ currentLocale: getLocale(), deLocalizeHref, locales, localizeHref, path: pathname });

	return (
		<main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-8 px-6 py-16">
			<div className="flex flex-col gap-3">
				<p className="font-medium text-muted-foreground text-sm uppercase tracking-widest">{m.home_eyebrow()}</p>
				<h1 className="text-balance font-bold text-4xl tracking-tight sm:text-6xl">{m.home_title()}</h1>
				<p className="max-w-2xl text-pretty text-lg text-muted-foreground leading-8">{m.home_description()}</p>
			</div>
			<nav aria-label={m.locale_navigation()} className="flex flex-wrap items-center gap-3">
				{localeLinks.map((link) => (
					<a
						aria-current={link.active ? "page" : undefined}
						className="rounded-lg border px-4 py-2 font-medium text-sm hover:bg-muted"
						href={link.href}
						key={link.locale}
					>
						{link.locale}
					</a>
				))}${hasThemeToggle ? "\n\t\t\t\t<ThemeToggle />" : ""}
			</nav>
		</main>
	);`
		: `return (
		<main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-8 px-6 py-16">
			<div className="flex flex-col gap-3">
				<p className="font-medium text-muted-foreground text-sm uppercase tracking-widest">{m.home_eyebrow()}</p>
				<h1 className="text-balance font-bold text-4xl tracking-tight sm:text-6xl">{m.home_title()}</h1>
				<p className="max-w-2xl text-pretty text-lg text-muted-foreground leading-8">{m.home_description()}</p>
			</div>
			<nav aria-label={m.locale_navigation()} className="flex flex-wrap items-center gap-3">
				${locales
					.map(
						(locale) => `<a
					className="rounded-lg border px-4 py-2 font-medium text-sm hover:bg-muted"
					href={localizeHref(pathname, { locale: "${locale}" })}
					aria-current={getLocale() === "${locale}" ? "page" : undefined}
				>
					${locale}
				</a>`
					)
					.join("\n\t\t\t\t")}${hasThemeToggle ? "\n\t\t\t\t<ThemeToggle />" : ""}
			</nav>
		</main>
	);`;

	return `import { createFileRoute } from "@tanstack/react-router";
${designSystemImport}import { m } from "../paraglide/messages.js";
import { deLocalizeHref, getLocale, localizeHref${hasLocaleLinks ? ", locales" : ""} } from "../paraglide/runtime.js";

const HomePage = () => {
	const pathname = deLocalizeHref("/");

	${nav}
};

export const Route = createFileRoute("/")({ component: HomePage });
`;
};

const createRouter = (designSystem, shellExports, usesOtel) => {
	const reportImport = usesOtel ? 'import { reportBrowserError } from "@gentlemans-stack/observability/web-errors";\n' : "";
	// The router calls `defaultOnCatch` only where there is an error component, so the two go together.
	const errorOptions = `defaultErrorComponent: ErrorScreen,${
		usesOtel ? '\n\t\tdefaultOnCatch: (error) => reportBrowserError(error, { kind: "render" }),' : ""
	}`;
	if (shellExports.has("createLocalizedRouter")) {
		return `import { createLocalizedRouter } from "${designSystem.packageName}";
${reportImport}import { ErrorScreen } from "./features/errors/error-screen";
import { deLocalizeUrl, localizeUrl } from "./paraglide/runtime.js";
import { routeTree } from "./routeTree.gen";

export const getRouter = () =>
	createLocalizedRouter({
		${errorOptions}
		defaultPreload: "intent",
		deLocalizeUrl,
		localizeUrl,
		routeTree,
		scrollRestoration: true,
	});

declare module "@tanstack/react-router" {
	// biome-ignore lint/style/useConsistentTypeDefinitions: declaration merging requires an interface
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
`;
	}

	return `${reportImport}import { createRouter } from "@tanstack/react-router";
import { ErrorScreen } from "./features/errors/error-screen";
import { deLocalizeUrl, localizeUrl } from "./paraglide/runtime.js";
import { routeTree } from "./routeTree.gen";

export const getRouter = () =>
	createRouter({
		${errorOptions}
		defaultPreload: "intent",
		rewrite: {
			input: ({ url }) => deLocalizeUrl(url),
			output: ({ url }) => localizeUrl(url),
		},
		routeTree,
		scrollRestoration: true,
	});

declare module "@tanstack/react-router" {
	// biome-ignore lint/style/useConsistentTypeDefinitions: declaration merging requires an interface
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
`;
};

const createRouteTree = () => `/* eslint-disable */
// @ts-nocheck
// This file is generated by TanStack Router and will be overwritten when routes change.

import { Route as rootRouteImport } from './routes/__root'
import { Route as IndexRouteImport } from './routes/index'

const IndexRoute = IndexRouteImport.update({
  id: '/',
  path: '/',
  getParentRoute: () => rootRouteImport,
} as any)

export interface FileRoutesByFullPath { '/': typeof IndexRoute }
export interface FileRoutesByTo { '/': typeof IndexRoute }
export interface FileRoutesById { __root__: typeof rootRouteImport; '/': typeof IndexRoute }
export interface FileRouteTypes {
  fileRoutesByFullPath: FileRoutesByFullPath
  fullPaths: '/'
  fileRoutesByTo: FileRoutesByTo
  to: '/'
  id: '__root__' | '/'
  fileRoutesById: FileRoutesById
}
export interface RootRouteChildren { IndexRoute: typeof IndexRoute }

declare module '@tanstack/react-router' {
  interface FileRoutesByPath {
    '/': {
      id: '/'
      path: '/'
      fullPath: '/'
      preLoaderRoute: typeof IndexRouteImport
      parentRoute: typeof rootRouteImport
    }
  }
}

const rootRouteChildren: RootRouteChildren = { IndexRoute }
export const routeTree = rootRouteImport._addFileChildren(rootRouteChildren)._addFileTypes<FileRouteTypes>()

import type { getRouter } from './router.tsx'
import type { createStart } from '@tanstack/react-start'
declare module '@tanstack/react-start' {
  interface Register {
    ssr: true
    router: Awaited<ReturnType<typeof getRouter>>
  }
}
`;

const createSettings = (baseLocale, locales) => ({
	$schema: "https://inlang.com/schema/project-settings",
	baseLocale,
	locales,
	modules: [
		"https://cdn.jsdelivr.net/npm/@inlang/plugin-message-format@4.4.0/dist/index.js",
		"https://cdn.jsdelivr.net/npm/@inlang/plugin-m-function-matcher@2.2.6/dist/index.js",
	],
	"plugin.inlang.messageFormat": { pathPattern: "./messages/{locale}.json" },
});

const localeMessages = (locale) => {
	const translations = {
		de: {
			error_screen_description: "Diese Seite konnte nicht angezeigt werden. Versuche es erneut oder geh zurück zur Startseite.",
			error_screen_home: "Zur Startseite",
			error_screen_retry: "Erneut versuchen",
			error_screen_title: "Etwas ist schiefgelaufen",
			home_description: "Routing, serverseitiges Rendering, Tailwind CSS und Paraglide sind einsatzbereit.",
			home_eyebrow: "Bereit zum Entwickeln",
			home_title: "Deine neue Web-App startet hier.",
			locale_navigation: "Sprache auswählen",
		},
		en: {
			error_screen_description: "This page could not be shown. Try again, or go back to the start.",
			error_screen_home: "Go to the start page",
			error_screen_retry: "Try again",
			error_screen_title: "Something went wrong",
			home_description: "Routing, server rendering, Tailwind CSS, and Paraglide are ready for your product.",
			home_eyebrow: "Ready to build",
			home_title: "Your new web app starts here.",
			locale_navigation: "Choose language",
		},
	};
	return translations[locale] ?? translations.en;
};

const createTsConfig = (designSystem, observabilityReferences) => ({
	compilerOptions: {
		jsx: "react-jsx",
		lib: ["dom"],
		module: "esnext",
		moduleResolution: "bundler",
		outDir: "dist",
		rootDir: "src",
		tsBuildInfoFile: "dist/tsconfig.app.tsbuildinfo",
		types: ["node", "vite/client"],
	},
	exclude: ["dist", "out-tsc", "src/**/*.spec.*", "src/**/*.test.*", "vite.config.mts", "vitest.config.mts"],
	extends: "../../tsconfig.base.json",
	include: ["src/**/*.ts", "src/**/*.tsx"],
	references: [
		...(designSystem ? [{ path: `../../${designSystem.projectRoot}/tsconfig.lib.json` }] : []),
		...observabilityReferences,
	],
});

const createWebApp = (tree, options, designSystem) => {
	const { baseLocale, locales, observability, projectName, projectRoot } = options;
	const usesOtel = observability === "otel";
	assertProjectRootAvailable(tree, projectRoot);

	ensureWorkspaceRoot(tree, "apps");
	writeJson(tree, `${projectRoot}/package.json`, createAppPackage(tree, { designSystem, projectName, projectRoot, usesOtel }));
	writeJson(tree, `${projectRoot}/tsconfig.json`, createProjectTsConfig([{ path: "./tsconfig.app.json" }]));
	const observabilityReferences = usesOtel ? stackDependency(tree, "@gentlemans-stack/observability").references : [];
	writeJson(tree, `${projectRoot}/tsconfig.app.json`, createTsConfig(designSystem, observabilityReferences));
	tree.write(`${projectRoot}/vite.config.mts`, createViteConfig({ baseLocale, designSystem, locales, projectName, usesOtel }));
	tree.write(
		`${projectRoot}/vitest.config.mts`,
		`import { defineConfig } from "vitest/config";\n\nexport default defineConfig({ cacheDir: "../../node_modules/.vite/apps/${projectName}/test", root: import.meta.dirname, test: { environment: "node", include: ["src/**/*.spec.ts"] } });\n`
	);
	const shellExports = designSystemShellExports(tree, designSystem);
	tree.write(`${projectRoot}/src/router.tsx`, createRouter(designSystem, shellExports, usesOtel));
	tree.write(`${projectRoot}/src/features/errors/error-screen.tsx`, createErrorScreen());
	tree.write(
		`${projectRoot}/src/server.ts`,
		'import handler from "@tanstack/react-start/server-entry";\nimport { paraglideMiddleware } from "./paraglide/server.js";\n\nexport default { fetch: (request: Request): Promise<Response> => paraglideMiddleware(request, () => handler.fetch(request)) };\n'
	);
	tree.write(`${projectRoot}/src/routeTree.gen.ts`, createRouteTree());
	tree.write(`${projectRoot}/src/routes/__root.tsx`, createRootRoute(designSystem, shellExports, projectName, usesOtel));
	if (usesOtel) {
		tree.write(
			`${projectRoot}/src/lib/observability.ts`,
			createObservability(projectName, isStackWorkspace(tree) ? " (`pnpm infra:up`)" : "")
		);
	}
	tree.write(`${projectRoot}/src/routes/index.tsx`, createIndexRoute(locales, designSystem, shellExports));
	if (!designSystem) {
		tree.write(`${projectRoot}/src/styles.css`, createStyles(false));
	}
	writeJson(tree, `${projectRoot}/project.inlang/settings.json`, createSettings(baseLocale, locales));
	for (const locale of locales) {
		writeJson(tree, `${projectRoot}/messages/${locale}.json`, localeMessages(locale));
	}
	tree.write(
		`${projectRoot}/Dockerfile`,
		'# syntax=docker/dockerfile:1\n\nFROM docker.io/node:26-alpine AS runner\n\nWORKDIR /app\n\nCOPY --chown=node:node .output .\n\nUSER node\n\nENV NODE_ENV=production\n\nEXPOSE 3000\n\nHEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:3000/ || exit 1\n\nCMD [ "node", "server/index.mjs" ]\n'
	);
	tree.write(`${projectRoot}/.dockerignore`, "dist\nnode_modules\nout-tsc\n");
	const decodeScript = "scripts/observability/decode-stack.mjs";
	const decodeCommand = tree.exists(decodeScript) ? decodeScript : "stack-scripts decode-stack";
	tree.write(
		`${projectRoot}/README.md`,
		`# ${getProjectScope(tree)}/${projectName}\n\nGenerated TanStack Start SSR application with Paraglide URL localization, Tailwind CSS v4, Vitest, and Nitro's standalone Node server output.\n\n- Locales: ${locales.join(", ")} (base: ${baseLocale})\n- Design system: ${designSystem?.packageName ?? "app-local neutral theme"}\n${usesOtel ? `- Telemetry: browser traces, web vitals and errors (as log records) go to \`VITE_OTEL_COLLECTOR_URL\` (development defaults to \`http://localhost:4318\`; set it empty to turn off). Add this app's origin to the Collector's CORS list. List your API origins in \`VITE_API_ORIGINS\` (comma separated) so only they get a \`traceparent\` header. \`VITE_RELEASE\` names the release in error reports; the build keeps source maps in \`.source-maps/<release>/\` for \`${decodeCommand}\`.\\n` : ""}\n## Commands\n\n- \`pnpm nx dev ${projectName}\` — run locally.\n- \`pnpm nx test ${projectName}\` — run tests.\n- \`pnpm nx typecheck ${projectName}\` — type-check the app.\n- \`pnpm nx build ${projectName}\` — build the Nitro output.\n- \`pnpm nx docker:build ${projectName}\` — build the runtime image.\n`
	);
	addRootTypeScriptReference(tree, projectRoot);
	ensureCatalogFor(tree, `${projectRoot}/package.json`);
	addRootDevDependencies(tree, [
		"@types/node",
		"@types/react",
		"@types/react-dom",
		"@vitest/coverage-v8",
		"typescript",
		"vite",
		"vitest",
		...(tree.exists(DOCKER_SCRIPT) ? [] : ["@gentlemans-stack/scripts"]),
	]);
};

/** A new design system imports ./tokens.css, which only exists once the token generator has written it. */
const generateDesignTokens = async (tree) => {
	await installPackagesTask(tree);
	try {
		runTokenGenerator(workspaceRoot);
	} catch (error) {
		console.warn(`Could not run design-tokens:generate (${error.message}); run it before building the app.`);
	}
};

async function deployableWebAppGenerator(tree, rawOptions) {
	const options = await normalizeOptions(tree, rawOptions);
	// Everything that can stop the generator does so before it writes.
	getProjectScope(tree);
	assertProjectRootAvailable(tree, options.projectRoot);
	if (options.createDesignSystem) {
		assertDesignTokens(tree);
	}
	const designSystem = options.createDesignSystem
		? createDesignSystemPackage(tree, options.createDesignSystem)
		: resolveExistingDesignSystem(tree, options.existingDesignSystem);
	createWebApp(tree, options, designSystem);
	await formatFiles(tree);
	if (options.createDesignSystem) {
		return () => generateDesignTokens(tree);
	}
}

module.exports = { deployableWebAppGenerator };

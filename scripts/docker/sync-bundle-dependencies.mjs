/**
 * Keep a deployable project's `package.json` dependencies equal to what its build output actually requires.
 *
 * Reads the external modules the build output requires and writes any that are missing to `package.json`. `--check` exits
 * non-zero instead of writing; `--skip-build` uses the existing build output instead of running `nx build`.
 *
 * Used by: `pnpm sync:deploy-deps <project>`, and the `sync-deploy-deps` target of the services, which `pnpm verify` runs.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { join } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { findProjectRoot } from "../lib/project.mjs";

const HELP = {
	description: "Sync an Nx project's package.json dependencies with the external modules its build output actually requires.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Exit non-zero instead of writing package.json when deps are missing.", flag: "--check" },
		{ description: "Skip the `nx build` step and use the existing build output.", flag: "--skip-build" },
	],
	usage: "pnpm sync:deploy-deps <nx-project-name> [--check] [--skip-build]",
};

const args = process.argv.slice(2);

if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const check = args.includes("--check");
const skipBuild = args.includes("--skip-build");
const projectName = args.find((argument) => !argument.startsWith("--"));
const catalogEntryPattern = /^ {2}(?:"(?<quoted>[^"]+)"|(?<bare>[^:\s]+)):\s*.+$/u;
const requirePattern = /require\(["'](?<name>[^"']+)["']\)/gu;

if (!projectName) {
	throw new Error("Usage: pnpm sync:deploy-deps <nx-project-name> [--check] [--skip-build]");
}

// Every path below is relative to the project root.
process.chdir(findProjectRoot());

const runPnpm = (commandArgs) => execFileSync("pnpm", commandArgs, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

const getPackageRoot = () => {
	const project = JSON.parse(runPnpm(["nx", "show", "project", projectName, "--json"]));
	return project.root;
};

const getCatalogDependencies = () => {
	const workspaceConfig = readFileSync("pnpm-workspace.yaml", "utf8");
	const catalog = new Set();
	let inCatalog = false;

	for (const line of workspaceConfig.split("\n")) {
		if (line === "catalog:") {
			inCatalog = true;
			continue;
		}

		if (inCatalog && line.length > 0 && !line.startsWith(" ")) {
			break;
		}

		const match = inCatalog ? line.match(catalogEntryPattern) : undefined;
		if (match) {
			catalog.add(match[1] ?? match[2]);
		}
	}

	return catalog;
};

const getPackageRootName = (specifier) =>
	specifier.startsWith("@") ? specifier.split("/").slice(0, 2).join("/") : specifier.split("/")[0];

// Every top-level .js of the output counts: besides main.js a service can build entries like instrument.js (`node --require`).
const getExternalBundleDependencies = (outputPath) => {
	const bundle = readdirSync(outputPath)
		.filter((file) => file.endsWith(".js"))
		.map((file) => readFileSync(join(outputPath, file), "utf8"))
		.join("\n");
	const builtins = new Set(builtinModules.flatMap((moduleName) => [moduleName, `node:${moduleName}`]));
	const specifiers = [...bundle.matchAll(requirePattern)].map((match) => match[1]);

	return [
		...new Set(
			specifiers
				.filter((specifier) => !(specifier.startsWith(".") || specifier.startsWith("/") || builtins.has(specifier)))
				.map(getPackageRootName)
		),
	].sort();
};

if (!skipBuild) {
	runPnpm(["nx", "build", projectName]);
}

const projectRoot = getPackageRoot();
const packageJsonPath = join(projectRoot, "package.json");
const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));
const buildOptions = packageJson.nx?.targets?.build?.options;

if (!(buildOptions?.main && buildOptions.outputPath)) {
	throw new Error(`${projectName} must define nx.targets.build.options.main and outputPath.`);
}

const catalogDependencies = getCatalogDependencies();
const externalDependencies = getExternalBundleDependencies(buildOptions.outputPath);
const missingCatalogEntries = externalDependencies.filter((dependency) => !catalogDependencies.has(dependency));

if (missingCatalogEntries.length > 0) {
	throw new Error(
		`The bundle retains dependencies missing from pnpm-workspace.yaml catalog: ${missingCatalogEntries.join(", ")}. Add them with pnpm add <package> --save-prod --save-catalog.`
	);
}

const dependencies = packageJson.dependencies ?? {};
const missingDependencies = externalDependencies.filter((dependency) => !(dependency in dependencies));

if (missingDependencies.length === 0) {
	console.log(`${projectName}: deployment dependencies are already synchronized.`);
	process.exit(0);
}

if (check) {
	console.error(`${projectName}: missing deployment dependencies: ${missingDependencies.join(", ")}`);
	process.exit(1);
}

packageJson.dependencies = Object.fromEntries(
	Object.entries({
		...dependencies,
		...Object.fromEntries(missingDependencies.map((dependency) => [dependency, "catalog:"])),
	}).sort(([left], [right]) => left.localeCompare(right))
);
writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, "\t")}\n`);
runPnpm(["install", "--lockfile-only"]);
console.log(`${projectName}: added ${missingDependencies.join(", ")} and refreshed pnpm-lock.yaml.`);

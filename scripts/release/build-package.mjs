/**
 * Build one workspace package into its `dist-npm/` folder, ready to publish to npm.
 *
 * The package keeps exporting `./src/*.ts` inside the monorepo. This compiles `src` (without specs) to JavaScript and
 * declarations, adds the file extensions Node needs to relative imports, and writes a `package.json` with concrete version
 * ranges in place of `catalog:` and `workspace:*`. Publish from `dist-npm/`.
 *
 * A package with no TypeScript (config, scripts, the CommonJS Nx plugin) lists its files in `npmCopy` instead:
 * `[{ from, files }]`, with `from` relative to the package. They are copied as they are, keeping their paths under `from`. A
 * file with `*` is a glob and one starting with `!` leaves matches out. `npmCatalog` names a JSON file to write the stack's
 * catalog versions into, and `npmType` sets the
 * published `type` (default: module).
 *
 * A compiled package lists folders it ships next to `dist/`, such as schemas, in `npmAssets`.
 *
 * Used by: the `build` target of each publishable library, and `scripts/release/pack-smoke.mjs`.
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { catalogOf, findWorkspaceRoot, workspacePackages } from "../lib/workspace.mjs";

const HELP = {
	description: "Build one package into <package-dir>/dist-npm: compiled JavaScript, declarations and a publishable package.json.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Publish as this version, for the package and its ranges on other workspace packages.", flag: "--version <x>" },
	],
	usage: "node scripts/release/build-package.mjs <package-dir> [--version <x>]",
};

const REPOSITORY = "https://github.com/ersanyamarya/gentlemans-stack";
const EXACT_VERSION = /^\d/u;
const BARE_SPECIFIER =
	/(?:^\s*(?:import|export)\b[^"'\n]*?\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+|^\}\s*from\s*)["'](?<spec>[^."'][^"']*)["']/gmu;
const LOADABLE = /\.(?:js|json)$/u;
const REQUIRE_SPECIFIER = /\brequire\(\s*["'](?<spec>[^."'][^"']*)["']\s*\)/gu;
const TRAILING_SLASH = /\/$/u;
const TS_EXTENSION = /\.tsx?$/u;

// The product must share one copy of these with the package, or owns their version.
const PEERS = new Set([
	"@biomejs/biome",
	"@gentlemans-stack/app-errors",
	"@hono/node-server",
	"@nx/devkit",
	"@nx/js",
	"@nx/node",
	"@opentelemetry/api",
	"@orpc/openapi",
	"@orpc/otel",
	"@orpc/server",
	"@orpc/zod",
	"@types/react",
	"bullmq",
	"evlog",
	"firebase-admin",
	"hono",
	"ioredis",
	"mongoose",
	"react",
	"vitest",
	"zod",
]);
const OPTIONAL_PEERS = new Set(["@types/react", "firebase-admin"]);
// These only use the ioredis types, so a product without Redis does not need it.
const TYPE_ONLY_IOREDIS = new Set(["@gentlemans-stack/cache", "@gentlemans-stack/idempotency", "@gentlemans-stack/rate-limit"]);

// Only the types of mongoose, so a product on Redis does not need it.
const TYPE_ONLY_MONGOOSE = new Set(["@gentlemans-stack/idempotency"]);

// `(?<!@)`: a CSS `@import` named in a script is not a module.
const SPECIFIER = /(?<!@)(?<lead>\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(?<quote>["'])(?<spec>\.{1,2}(?:\/[^"']*)?)\k<quote>/gu;

/** The specifier Node can load from `file`, or an error when it points at nothing that was emitted. */
const resolveSpecifier = (file, spec) => {
	const base = resolve(dirname(file), spec);
	if (LOADABLE.test(spec) && existsSync(base)) {
		return spec;
	}
	const bare = spec.replace(TS_EXTENSION, "");
	const target = resolve(dirname(file), bare);
	if (existsSync(`${target}.js`)) {
		return `${bare}.js`;
	}
	if (existsSync(join(target, "index.js"))) {
		return `${bare.replace(TRAILING_SLASH, "")}/index.js`;
	}
	throw new Error(`${file} imports ${spec}, which resolves to nothing in the build output.`);
};

const addExtensions = (dist) => {
	for (const name of globSync("**/*.{js,d.ts}", { cwd: dist })) {
		const file = join(dist, name);
		const text = readFileSync(file, "utf8");
		const fixed = text.replace(SPECIFIER, (...match) => {
			const { lead, quote, spec } = match.at(-1);
			return `${lead}${quote}${resolveSpecifier(file, spec)}${quote}`;
		});
		if (fixed !== text) {
			writeFileSync(file, fixed);
		}
	}
};

/** The package a bare specifier belongs to: `hono/cors` is `hono`, `@s/lib/sub` is `@s/lib`. */
const packageOf = (spec) =>
	spec
		.split("/")
		.slice(0, spec.startsWith("@") ? 2 : 1)
		.join("/");

/** A dependency left out of the manifest can still resolve by luck after install, so it is caught here. */
const checkImports = ({ commonJs = false, dist, listed }) => {
	for (const name of globSync("**/*.{js,mjs,d.ts}", { cwd: dist })) {
		// CommonJS loads with require(). Its `import` lines are templates of the files a generator writes.
		for (const match of readFileSync(join(dist, name), "utf8").matchAll(commonJs ? REQUIRE_SPECIFIER : BARE_SPECIFIER)) {
			const { spec } = match.groups;
			if (!(isBuiltin(spec) || listed.has(packageOf(spec)))) {
				throw new Error(`${name} imports ${spec}, but package.json lists no such dependency.`);
			}
		}
	}
};

/** Published declarations need the `@types` of what they import, though the source lists those as dev dependencies. */
const addTypePackages = ({ catalog, dist, manifest, ranges }) => {
	for (const name of globSync("**/*.d.ts", { cwd: dist })) {
		for (const match of readFileSync(join(dist, name), "utf8").matchAll(BARE_SPECIFIER)) {
			const imported = packageOf(match.groups.spec);
			const types = `@types/${imported.replace("@", "").replace("/", "__")}`;
			const range = imported !== "node" && manifest.devDependencies?.[types];
			if (!range) {
				continue;
			}
			const published = range.startsWith("catalog:") ? catalog.get(types) : range;
			if (PEERS.has(types)) {
				ranges.peerDependencies[types] = published;
				ranges.peerDependenciesMeta[types] = { optional: true };
			} else {
				ranges.dependencies[types] = published;
			}
		}
	}
};

const compile = ({ manifest, out, packageDir, root }) => {
	const temp = mkdtempSync(join(tmpdir(), "build-package-"));
	const config = join(packageDir, "tsconfig.npm-build.tmp.json");
	const hasNodeTypes = Boolean({ ...manifest.dependencies, ...manifest.devDependencies }["@types/node"]);
	writeFileSync(
		config,
		JSON.stringify({
			compilerOptions: {
				composite: false,
				declaration: true,
				declarationMap: false,
				emitDeclarationOnly: false,
				importHelpers: false,
				module: "esnext",
				moduleResolution: "bundler",
				outDir: temp,
				rootDir: root,
				types: hasNodeTypes ? ["node"] : [],
			},
			exclude: ["src/**/*.spec.ts", "src/**/*.spec.tsx", "src/**/*.test.ts", "src/**/*.test.tsx"],
			// The package's own config carries what its sources need, such as the DOM lib or JSX.
			extends: existsSync(join(packageDir, "tsconfig.lib.json"))
				? join(packageDir, "tsconfig.lib.json")
				: join(root, "tsconfig.base.json"),
			include: ["src/**/*.ts", "src/**/*.tsx"],
		})
	);
	try {
		const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
		const result = spawnSync(process.execPath, [tsc, "-p", config], { cwd: packageDir, encoding: "utf8" });
		if (result.status !== 0) {
			throw new Error(`tsc failed:\n${result.stdout}${result.stderr}`);
		}
		// Imported workspace sources are emitted too; only this package's own files are published.
		cpSync(join(temp, packageDir.slice(root.length + 1), "src"), out, { recursive: true });
	} finally {
		rmSync(config, { force: true });
		rmSync(temp, { force: true, recursive: true });
	}
};

/** The files of one `npmCopy` entry: names as they are, globs expanded, `!` entries left out. */
const filesOf = ({ cwd, files }) => {
	const left = files.filter((file) => file.startsWith("!")).map((file) => file.slice(1));
	return files
		.filter((file) => !file.startsWith("!"))
		.flatMap((file) =>
			file.includes("*") ? globSync(file, { cwd, exclude: left }).filter((match) => statSync(join(cwd, match)).isFile()) : [file]
		)
		.sort();
};

/** Copy the `npmCopy` files, and fail when a copied module imports a file that was left behind. */
const copyFiles = ({ outDir, packageDir, spec }) => {
	const copied = spec.flatMap(({ files, from }) =>
		filesOf({ cwd: join(packageDir, from), files }).map((file) => {
			cpSync(join(packageDir, from, file), join(outDir, file));
			return file;
		})
	);
	for (const file of copied.filter((name) => name.endsWith(".mjs"))) {
		for (const match of readFileSync(join(outDir, file), "utf8").matchAll(SPECIFIER)) {
			const { spec: imported } = match.groups;
			if (!existsSync(resolve(outDir, dirname(file), imported))) {
				throw new Error(`${file} imports ${imported}, which is not in "npmCopy".`);
			}
		}
	}
	return copied;
};

const publishedTarget = (name, target) => {
	const source = typeof target === "string" ? target : (target.default ?? target.import ?? target.types);
	if (source === "./package.json") {
		return source;
	}
	if (!(source?.startsWith("./src/") && TS_EXTENSION.test(source))) {
		throw new Error(`Export "${name}" points at ${source}; only TypeScript files under ./src can be published.`);
	}
	const path = source.replace("./src/", "./dist/").replace(TS_EXTENSION, "");
	return { types: `${path}.d.ts`, default: `${path}.js` };
};

/** The published range of one dependency, in place of `catalog:` or `workspace:*`. */
const concreteRange = ({ catalog, name, packages, range, version }) => {
	if (range.startsWith("workspace:")) {
		const internal = packages.get(name);
		if (!internal) {
			throw new Error(`${name} is "${range}" but is not a workspace package.`);
		}
		return `^${version ?? internal.manifest.version}`;
	}
	if (!range.startsWith("catalog:")) {
		return range;
	}
	const listed = catalog.get(name);
	if (!listed) {
		throw new Error(`${name} is "catalog:" but has no entry in pnpm-workspace.yaml.`);
	}
	return listed;
};

const rangesOf = ({ catalog, manifest, packages, version }) => {
	const dependencies = {};
	const peerDependencies = {};
	const peerDependenciesMeta = {};
	const source = { ...manifest.peerDependencies, ...manifest.dependencies };
	for (const name of Object.keys(source).sort()) {
		const range = concreteRange({ catalog, name, packages, range: source[name], version });
		if (PEERS.has(name)) {
			// The plugin runs inside the project's own Nx, so any later release of the same major will do.
			peerDependencies[name] = name.startsWith("@nx/") && EXACT_VERSION.test(range) ? `^${range}` : range;
			if (
				OPTIONAL_PEERS.has(name) ||
				(name === "ioredis" && TYPE_ONLY_IOREDIS.has(manifest.name)) ||
				(name === "mongoose" && TYPE_ONLY_MONGOOSE.has(manifest.name))
			) {
				peerDependenciesMeta[name] = { optional: true };
			}
		} else {
			dependencies[name] = range;
		}
	}
	// The types of @orpc/* import this optional peer of theirs, so a consumer that checks library types needs it.
	const usesOrpcTypes = peerDependencies["@orpc/server"] || dependencies["@orpc/contract"];
	if (usesOrpcTypes && !peerDependencies["@opentelemetry/api"]) {
		peerDependencies["@opentelemetry/api"] = catalog.get("@opentelemetry/api");
		peerDependenciesMeta["@opentelemetry/api"] = { optional: true };
	}
	return { dependencies, peerDependencies, peerDependenciesMeta };
};

export const buildPackage = ({ dir, version }) => {
	const packageDir = resolve(dir);
	const root = findWorkspaceRoot(packageDir);
	const manifest = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8"));
	if (!manifest.description) {
		throw new Error(`${manifest.name} needs a "description" in its package.json.`);
	}
	const directory = packageDir.slice(root.length + 1);
	const { bin, npmAssets = [], npmCopy } = manifest;
	// Copied files are published under their own paths, so their exports need no rewriting.
	const exports = npmCopy
		? manifest.exports
		: Object.fromEntries(Object.entries(manifest.exports ?? {}).map(([name, target]) => [name, publishedTarget(name, target)]));
	if (Object.keys(exports ?? {}).length === 0 && !bin) {
		throw new Error(`${manifest.name} has no "exports" or "bin", so nothing could be used from it.`);
	}
	const catalog = catalogOf(root);
	const ranges = rangesOf({ catalog, manifest, packages: workspacePackages(root), version });
	const listed = () => new Set([manifest.name, ...Object.keys(ranges.dependencies), ...Object.keys(ranges.peerDependencies)]);
	const outDir = join(packageDir, "dist-npm");
	rmSync(outDir, { force: true, recursive: true });
	mkdirSync(outDir, { recursive: true });
	let files = ["dist"];
	if (npmCopy) {
		const copied = copyFiles({ outDir, packageDir, spec: npmCopy });
		files = [...new Set(copied.map((file) => file.split("/")[0]))].sort();
		checkImports({ commonJs: manifest.npmType === "commonjs", dist: outDir, listed: listed() });
	} else {
		compile({ manifest, out: join(outDir, "dist"), packageDir, root });
		addExtensions(join(outDir, "dist"));
		addTypePackages({ catalog, dist: join(outDir, "dist"), manifest, ranges });
		checkImports({ dist: join(outDir, "dist"), listed: listed() });
		for (const folder of npmAssets) {
			cpSync(join(packageDir, folder), join(outDir, folder), { recursive: true });
		}
		files = [...files, ...npmAssets];
	}
	for (const file of ["README.md", "CHANGELOG.md"]) {
		cpSync(join(packageDir, file), join(outDir, file));
	}
	cpSync(join(root, "LICENSE"), join(outDir, "LICENSE"));
	if (manifest.npmCatalog) {
		const versions = Object.fromEntries([...catalog].sort(([left], [right]) => left.localeCompare(right)));
		writeFileSync(join(outDir, manifest.npmCatalog), `${JSON.stringify(versions, null, 2)}\n`);
	}
	const published = {
		...(bin ? { bin } : {}),
		bugs: { url: `${REPOSITORY}/issues` },
		...Object.fromEntries(Object.entries(ranges).filter(([, value]) => Object.keys(value).length > 0)),
		description: manifest.description,
		engines: manifest.engines ?? { node: ">=22.18" },
		...(exports ? { exports } : {}),
		files: [...files, "CHANGELOG.md", "LICENSE", "README.md"],
		...(manifest.generators ? { generators: manifest.generators } : {}),
		homepage: `${REPOSITORY}/tree/main/${directory}#readme`,
		license: "MIT",
		name: manifest.name,
		publishConfig: { access: "public" },
		repository: { directory, type: "git", url: `git+${REPOSITORY}.git` },
		// Only copied files can be CommonJS; compiled packages are always ES modules.
		type: (npmCopy && manifest.npmType) || "module",
		version: version ?? manifest.version,
	};
	writeFileSync(join(outDir, "package.json"), `${JSON.stringify(published, null, 2)}\n`);
	return outDir;
};

if (import.meta.main) {
	const args = process.argv.slice(2);
	if (isHelpRequested(args)) {
		printHelp(HELP);
		process.exit(0);
	}
	const flag = args.indexOf("--version");
	const version = flag === -1 ? undefined : args[flag + 1];
	const [dir] = args.filter((arg, index) => !arg.startsWith("--") && (flag === -1 || index !== flag + 1));
	if (!dir || (flag !== -1 && !version)) {
		printHelp(HELP);
		process.exit(1);
	}
	console.log(`built ${buildPackage({ dir, version })}`);
}

// Builds the publishable npm package in tools/brand-assets/dist-npm: the compiled JavaScript (tsc keeps the lib/ and
// assets/ layout so `new URL("../assets/...", import.meta.url)` still resolves), the schemas, README and a generated
// package.json with concrete dependency versions. Publish from that folder.
//
// The package has two entry points: the `brand-assets` bin and the `./kit` export (`dist-npm/lib/kit.js` with its type
// declarations). The `exports` map lists only those, so a deep import such as `lib/render.js` fails with
// ERR_PACKAGE_PATH_NOT_EXPORTED. tsc rewrites `.ts` import specifiers to `.js` in the JavaScript it emits but not in the
// `.d.ts` files, so this script rewrites those too. A folder `examples/` is copied when it exists.
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(packageDir, "dist-npm");
const manifest = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8"));

/** The installed version of a dependency, so the manifest names a real range. */
const installed = (name) => {
	const file = join(packageDir, "node_modules", name, "package.json");
	if (!existsSync(file)) {
		throw new Error(`Cannot find ${name} in ${join(packageDir, "node_modules")}. Run pnpm install.`);
	}
	return JSON.parse(readFileSync(file, "utf8")).version;
};

// The runtime dependencies are the package.json `dependencies`; dev-only tools stay out of the published manifest.
const RUNTIME = Object.keys(manifest.dependencies ?? {});
if (RUNTIME.length === 0) {
	throw new Error("package.json lists no dependencies, so the published package would not run.");
}

rmSync(outDir, { force: true, recursive: true });
mkdirSync(outDir, { recursive: true });

// `-b` first: it writes the declarations of the workspace packages this one imports, which a clean checkout lacks.
for (const args of [
	["-b", "tsconfig.json"],
	["-p", "tsconfig.build.json"],
]) {
	const tsc = spawnSync("pnpm", ["exec", "tsc", ...args], { cwd: packageDir, stdio: "inherit" });
	if (tsc.status !== 0) {
		process.exit(tsc.status ?? 1);
	}
}

// tsc leaves `.ts` specifiers in declaration files; a consumer's compiler would not find them.
for (const entry of readdirSync(outDir, { recursive: true, withFileTypes: true })) {
	if (entry.isFile() && entry.name.endsWith(".d.ts")) {
		const file = join(entry.parentPath, entry.name);
		const text = readFileSync(file, "utf8");
		const fixed = text.replaceAll(/(?<specifier>from "\.{1,2}\/[^"]+)\.ts"/gu, '$<specifier>.js"');
		if (fixed !== text) {
			writeFileSync(file, fixed);
		}
	}
}
// Compiled lib/device-frame.js resolves ../assets/ from dist-npm/lib -> dist-npm/assets.
cpSync(join(packageDir, "assets"), join(outDir, "assets"), { recursive: true });
cpSync(join(packageDir, "schemas"), join(outDir, "schemas"), { recursive: true });
if (existsSync(join(packageDir, "examples"))) {
	cpSync(join(packageDir, "examples"), join(outDir, "examples"), { recursive: true });
}
cpSync(join(packageDir, "README.md"), join(outDir, "README.md"));
cpSync(join(packageDir, "..", "..", "LICENSE"), join(outDir, "LICENSE"));

const entry = join(outDir, "brand-assets.js");
chmodSync(entry, 0o755);

const publishManifest = {
	bin: { "brand-assets": "brand-assets.js" },
	bugs: { url: "https://github.com/ersanyamarya/gentlemans-stack/issues" },
	// Exact versions: the generated SVGs come from opentype.js glyph paths, and `brand --check` compares them byte for byte.
	dependencies: Object.fromEntries(RUNTIME.map((name) => [name, installed(name)])),
	description: "Generates brand files, Flutter icons and store, website and YouTube images from docs/brand and each app's config",
	engines: { node: ">=22.18" },
	exports: { "./kit": { default: "./lib/kit.js", types: "./lib/kit.d.ts" } },
	files: ["*.js", "assets", "examples", "lib", "schemas", "README.md", "LICENSE"],
	homepage: "https://github.com/ersanyamarya/gentlemans-stack/tree/main/tools/brand-assets#readme",
	keywords: ["brand", "images", "app-store", "screenshots", "flutter"],
	license: "MIT",
	name: manifest.name,
	publishConfig: { access: "public" },
	repository: {
		directory: "tools/brand-assets",
		type: "git",
		url: "git+https://github.com/ersanyamarya/gentlemans-stack.git",
	},
	type: "module",
	version: manifest.version,
};

writeFileSync(join(outDir, "package.json"), `${JSON.stringify(publishManifest, null, 2)}\n`);
console.log(`built ${outDir}`);

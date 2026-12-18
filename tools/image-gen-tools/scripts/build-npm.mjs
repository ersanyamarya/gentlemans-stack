// Builds the publishable npm package in tools/image-gen-tools/dist-npm: the compiled JavaScript (tsc keeps the lib/ and
// assets/ layout so `new URL("../assets/...", import.meta.url)` still resolves), the schemas, README and a generated
// package.json with concrete dependency versions. Publish from that folder.
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

const tsc = spawnSync("pnpm", ["exec", "tsc", "-p", "tsconfig.build.json"], { cwd: packageDir, stdio: "inherit" });
if (tsc.status !== 0) {
	process.exit(tsc.status ?? 1);
}

// Compiled lib/device-frame.js resolves ../assets/ from dist-npm/lib -> dist-npm/assets.
cpSync(join(packageDir, "assets"), join(outDir, "assets"), { recursive: true });
cpSync(join(packageDir, "schemas"), join(outDir, "schemas"), { recursive: true });
cpSync(join(packageDir, "README.md"), join(outDir, "README.md"));
cpSync(join(packageDir, "..", "..", "LICENSE"), join(outDir, "LICENSE"));

const entry = join(outDir, "image-gen.js");
chmodSync(entry, 0o755);

const publishManifest = {
	bin: { "image-gen": "image-gen.js" },
	bugs: { url: "https://github.com/ersanyamarya/gentlemans-stack/issues" },
	// Exact versions: the generated SVGs come from opentype.js glyph paths, and `brand --check` compares them byte for byte.
	dependencies: Object.fromEntries(RUNTIME.map((name) => [name, installed(name)])),
	description: "Generates brand files, Flutter icons and store, website and YouTube images from docs/brand and each app's config",
	engines: { node: ">=22.18" },
	files: ["*.js", "assets", "lib", "schemas", "README.md", "LICENSE"],
	homepage: "https://github.com/ersanyamarya/gentlemans-stack/tree/main/tools/image-gen-tools#readme",
	keywords: ["brand", "images", "app-store", "screenshots", "flutter"],
	license: "MIT",
	name: manifest.name,
	publishConfig: { access: "public" },
	repository: {
		directory: "tools/image-gen-tools",
		type: "git",
		url: "git+https://github.com/ersanyamarya/gentlemans-stack.git",
	},
	type: "module",
	version: manifest.version,
};

writeFileSync(join(outDir, "package.json"), `${JSON.stringify(publishManifest, null, 2)}\n`);
console.log(`built ${outDir}`);

/**
 * Moves a web build's source maps out of the public folder, so they are never served.
 *
 * Takes the app folder. Every `.map` under `.output/public` goes to `.source-maps/<release>/`, where the release is
 * `VITE_RELEASE` or the app's `package.json` version (the same one its error reports carry). It fails when the build made
 * no maps, or when one is left anywhere under `.output`.
 *
 * Used by: the `build` target of a web app.
 */
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HELP = {
	description: "Moves a web build's source maps out of the public folder.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Env var. The release the maps belong to. Unset: the package version.", flag: "VITE_RELEASE" },
	],
	usage: "node scripts/observability/keep-source-maps.mjs <app-dir>",
};

if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

const [, , appDir] = process.argv;

if (!appDir) {
	throw new Error("Usage: node scripts/observability/keep-source-maps.mjs <app-dir>");
}

const app = resolve(appDir);
const release = process.env.VITE_RELEASE || JSON.parse(readFileSync(join(app, "package.json"), "utf8")).version;

// The release names a folder that is deleted first, so it must not be a path.
if (!/^[\w.+-]+$/u.test(release) || release.startsWith(".")) {
	throw new Error(`VITE_RELEASE must be a plain name, such as a version or a commit SHA: ${release}`);
}

const mapsUnder = (dir) =>
	readdirSync(dir, { recursive: true })
		.filter((file) => file.endsWith(".map"))
		.map((file) => join(dir, file));

const maps = mapsUnder(join(app, ".output/public"));

if (maps.length === 0) {
	throw new Error('The build made no source maps. Set `build.sourcemap: "hidden"` for the client build.');
}

// The decoder finds a map by its file name alone, so two with one name cannot both be kept. Checked before anything moves.
const kept = new Set();
for (const map of maps) {
	if (kept.has(basename(map))) {
		throw new Error(`Two source maps are named ${basename(map)}.`);
	}
	kept.add(basename(map));
}

const target = join(app, ".source-maps", release);
rmSync(target, { force: true, recursive: true });
mkdirSync(target, { recursive: true });

for (const map of maps) {
	renameSync(map, join(target, basename(map)));
}

const left = mapsUnder(join(app, ".output"));
if (left.length > 0) {
	throw new Error(`Source maps are still in the build output: ${left.join(", ")}`);
}

console.log(`Kept ${kept.size} source maps in ${target}`);

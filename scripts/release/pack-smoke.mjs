/**
 * Install a built package from tarballs in an empty project, to prove it works outside the monorepo.
 *
 * It packs the package's `dist-npm/` and that of every workspace package it needs, installs them with their peers in a temp
 * folder, imports every export with plain `node` and type-checks a strict `nodenext` consumer. A `smoke.mjs` in the package
 * folder then runs inside that project, to check behaviour. `--with` adds packages the smoke needs beyond the package's own
 * dependencies. Build the packages first.
 *
 * Used by: the `pack-smoke` target of each publishable library.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { catalogOf, findWorkspaceRoot, workspacePackages } from "../lib/workspace.mjs";

const HELP = {
	description: "Install a built package and its workspace dependencies from tarballs, then import and type-check every export.",
	options: [{ description: "Show this help message.", flag: "--help, -h" }],
	usage: "node scripts/release/pack-smoke.mjs <package-dir> [--with <package-dir>...]",
};

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

const MODULE = /\.m?js$/u;
const UNRESOLVED_RANGE = /"(?:workspace|catalog):/u;

/** The package's folder and those of every workspace package it needs, directly or not. */
const closureOf = (dir, packages, found = new Set()) => {
	found.add(dir);
	const manifest = readJson(join(dir, "package.json"));
	for (const name of Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies })) {
		const internal = packages.get(name);
		if (internal && !found.has(internal.dir)) {
			closureOf(internal.dir, packages, found);
		}
	}
	return found;
};

/** Every import path a manifest offers, with `*` exports expanded against the built files. */
const importsOf = (outDir, { exports, name }) =>
	Object.entries(exports ?? {}).flatMap(([key, target]) => {
		// A config file such as biome.shared.jsonc is not a module; the package's smoke.mjs checks it.
		if (key === "./package.json" || (typeof target === "string" && !MODULE.test(target))) {
			return [];
		}
		const path = `${name}${key.slice(1)}`;
		if (!key.includes("*")) {
			return [path];
		}
		const [before, after] = target.default.replace("./", "").split("*");
		return globSync(`${before}**/*${after}`, { cwd: outDir }).map((file) =>
			path.replace("*", file.slice(before.length, file.length - after.length))
		);
	});

export const packSmoke = (dir, extras = []) => {
	const packageDir = resolve(dir);
	const root = findWorkspaceRoot(packageDir);
	const packages = workspacePackages(root);
	const found = closureOf(packageDir, packages);
	for (const extra of extras) {
		closureOf(resolve(extra), packages, found);
	}
	const outDirs = [...found].map((folder) => {
		const outDir = join(folder, "dist-npm");
		if (!existsSync(join(outDir, "package.json"))) {
			throw new Error(`${outDir} is not built. Build it first.`);
		}
		return outDir;
	});
	const project = mkdtempSync(join(tmpdir(), "pack-smoke-"));
	const run = (command, args) => {
		try {
			return execFileSync(command, args, { cwd: project, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
		} catch (error) {
			throw new Error(`${command} ${args.join(" ")} failed:\n${error.stdout}${error.stderr}`, { cause: error });
		}
	};
	try {
		const manifests = outDirs.map((outDir) => readJson(join(outDir, "package.json")));
		const tarballs = outDirs.map((outDir) => run("npm", ["pack", outDir, "--silent"]).trim().split("\n").at(-1));
		const own = new Set(manifests.map(({ name }) => name));
		// Optional peers are installed too, so the exports that need them can be imported.
		const peers = manifests.flatMap(({ peerDependencies }) =>
			Object.entries(peerDependencies ?? {})
				.filter(([name]) => !own.has(name))
				.map(([name, range]) => `${name}@${range}`)
		);
		const nodeTypes = catalogOf(root).get("@types/node");
		writeFileSync(join(project, "package.json"), JSON.stringify({ name: "consumer", private: true, type: "module" }));
		run("npm", [
			"install",
			"--no-audit",
			"--no-fund",
			...tarballs.map((file) => `./${file}`),
			...new Set(peers),
			...(nodeTypes ? [`@types/node@${nodeTypes}`] : []),
		]);
		for (const { name } of manifests) {
			const installed = readFileSync(join(project, "node_modules", name, "package.json"), "utf8");
			const leftover = UNRESOLVED_RANGE.exec(installed);
			if (leftover) {
				throw new Error(`${name} still has ${leftover[0].slice(1)} in its published package.json.`);
			}
		}
		const paths = importsOf(outDirs[0], manifests[0]);
		if (paths.length > 0) {
			writeFileSync(join(project, "consumer.mjs"), paths.map((path) => `await import("${path}");\n`).join(""));
			run(process.execPath, ["consumer.mjs"]);
			writeFileSync(
				join(project, "consumer.ts"),
				`${paths.map((path, index) => `import * as m${index} from "${path}";`).join("\n")}\nexport const all = [${paths.map((_, index) => `m${index}`).join(", ")}];\n`
			);
			const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
			run(process.execPath, [
				tsc,
				"--noEmit",
				"--strict",
				"--skipLibCheck",
				"false",
				"--module",
				"nodenext",
				"--target",
				"es2023",
				"--types",
				nodeTypes ? "node" : "",
				"consumer.ts",
			]);
		}
		const smoke = join(packageDir, "smoke.mjs");
		if (existsSync(smoke)) {
			copyFileSync(smoke, join(project, "smoke.mjs"));
			run(process.execPath, ["smoke.mjs"]);
		}
		return paths;
	} finally {
		rmSync(project, { force: true, recursive: true });
	}
};

if (import.meta.main) {
	const args = process.argv.slice(2);
	if (isHelpRequested(args)) {
		printHelp(HELP);
		process.exit(0);
	}
	const [dir, ...rest] = args;
	const extras = rest.filter((arg) => arg !== "--with");
	if (!dir) {
		printHelp(HELP);
		process.exit(1);
	}
	const paths = packSmoke(dir, extras);
	console.log(`ok: installed from tarballs${paths.length > 0 ? `, imported and type-checked ${paths.join(", ")}` : ""}`);
}

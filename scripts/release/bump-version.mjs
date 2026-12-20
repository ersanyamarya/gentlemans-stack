/**
 * Bump one version across the monorepo in lockstep.
 *
 * Updates every Flutter app's `pubspec.yaml` (`x.y.z+build`, the build number goes up by one) and the root and every workspace
 * `package.json` (`x.y.z`). The Flutter apps are the source of truth for the current version.
 *
 * Used by: `pnpm bump`, the first step of a release (see `docs/ci-cd.md`).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const VERSION_FIELD = /"version":\s*"/u;
const PUBSPEC_LINE = /^version:.*$/mu;
const PACKAGE_VERSION = /(?<before>"version":\s*")[^"]*(?<after>")/u;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const LEVELS = ["major", "minor", "patch"];
const PUBSPEC_VERSION = /^version:\s*(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)\+(?<build>\d+)\s*$/mu;

const HELP = {
	description:
		"Bump one version across the monorepo in lockstep: every Flutter app pubspec (x.y.z+build, the build number goes up by one) and the root and every workspace package.json (x.y.z). The Flutter apps are the source of truth for the current version.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Show the plan and write nothing.", flag: "--dry-run" },
		{ description: "Write without asking.", flag: "--yes, -y" },
		{ description: "Bump the major, minor or patch part (asks when omitted). Lower parts reset to 0.", flag: "major|minor|patch" },
	],
	usage: "pnpm bump [major|minor|patch] [--dry-run] [--yes]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const flags = new Set(args.filter((arg) => arg.startsWith("-")));
for (const flag of flags) {
	if (!["--dry-run", "--yes", "-y"].includes(flag)) {
		throw new Error(`Unknown option: ${flag}`);
	}
}
const positional = args.filter((arg) => !arg.startsWith("-"));
if (positional.length > 1 || (positional[0] && !LEVELS.includes(positional[0]))) {
	throw new Error(`Expected one of: ${LEVELS.join(", ")}`);
}

const rel = (file) => relative(ROOT, file);

/** Flutter apps: every apps/<name>/pubspec.yaml that carries a `version: x.y.z+build` line. */
const flutterPubspecs = () =>
	readdirSync(join(ROOT, "apps"), { withFileTypes: true })
		.map((entry) => join(ROOT, "apps", entry.name, "pubspec.yaml"))
		.filter((file) => existsSync(file) && PUBSPEC_VERSION.test(readFileSync(file, "utf8")));

/** The root package.json plus <dir>/<name>/package.json for each single-level `dir/*` glob in pnpm-workspace.yaml. */
const workspacePackageJsons = () => {
	const yaml = readFileSync(join(ROOT, "pnpm-workspace.yaml"), "utf8");
	const globs = [...yaml.matchAll(/^\s*-\s*["']?(?<directory>[\w.-]+)\/\*["']?\s*$/gmu)].map((match) => match[1]);
	const files = [join(ROOT, "package.json")];
	for (const glob of globs) {
		const base = join(ROOT, glob);
		if (!existsSync(base)) {
			continue;
		}
		for (const entry of readdirSync(base, { withFileTypes: true })) {
			const file = join(base, entry.name, "package.json");
			if (entry.isDirectory() && existsSync(file)) {
				files.push(file);
			}
		}
	}
	return files.filter((file) => VERSION_FIELD.test(readFileSync(file, "utf8")));
};

const pubspecs = flutterPubspecs();
if (pubspecs.length === 0) {
	throw new Error("No apps/*/pubspec.yaml with a `version: x.y.z+build` line.");
}
const versions = pubspecs.map((file) => {
	const [, major, minor, patch, build] = readFileSync(file, "utf8").match(PUBSPEC_VERSION);
	return { build: Number(build), file, name: `${major}.${minor}.${patch}` };
});
const [current] = versions;
const mismatched = versions.filter((v) => v.name !== current.name || v.build !== current.build);
if (mismatched.length > 0) {
	const lines = versions.map((v) => `  ${rel(v.file)}  ${v.name}+${v.build}`).join("\n");
	throw new Error(`Flutter apps disagree on the current version; align them first:\n${lines}`);
}

let [level] = positional;
if (!level) {
	if (!process.stdin.isTTY) {
		throw new Error("No level given and stdin is not interactive. Pass major, minor or patch.");
	}
	const rl = createInterface({ input: process.stdin, output: process.stdout });
	level = (await rl.question(`Current ${current.name}+${current.build}. Bump which part? [major/minor/patch]: `)).trim();
	rl.close();
	if (!LEVELS.includes(level)) {
		throw new Error(`Invalid choice: '${level}'`);
	}
}

const [major, minor, patch] = current.name.split(".").map(Number);
const next = { major: [major + 1, 0, 0], minor: [major, minor + 1, 0], patch: [major, minor, patch + 1] }[level];
const newName = next.join(".");
const newBuild = current.build + 1;

const edits = [
	...pubspecs.map((file) => {
		const from = readFileSync(file, "utf8");
		return { file, to: from.replace(PUBSPEC_LINE, `version: ${newName}+${newBuild}`) };
	}),
	...workspacePackageJsons().map((file) => {
		const from = readFileSync(file, "utf8");
		return { file, to: from.replace(PACKAGE_VERSION, `$1${newName}$2`) };
	}),
];

console.log(`\n  ${current.name}+${current.build}  ->  ${newName}+${newBuild}   (${level})\n`);
for (const { file } of edits) {
	console.log(`  ${rel(file)}`);
}

if (flags.has("--dry-run")) {
	console.log("\nDry run: nothing written.");
	process.exit(0);
}
if (!(flags.has("--yes") || flags.has("-y"))) {
	if (!process.stdin.isTTY) {
		throw new Error("Not interactive: pass --yes to write.");
	}
	const rl = createInterface({ input: process.stdin, output: process.stdout });
	const answer = await rl.question(`\nWrite ${edits.length} files? [y/N]: `);
	rl.close();
	if (!/^y/iu.test(answer.trim())) {
		console.log("Aborted. Nothing written.");
		process.exit(0);
	}
}

for (const { file, to } of edits) {
	writeFileSync(file, to);
}
console.log(`\nUpdated ${edits.length} files to ${newName} (Flutter build ${newBuild}).`);

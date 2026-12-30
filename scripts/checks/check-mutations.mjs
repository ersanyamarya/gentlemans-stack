/**
 * Check that the tests notice when the code a change touches breaks.
 *
 * Takes the lines changed since `--base` (default `origin/main`), uncommitted and new files included, breaks them one small way
 * at a time with Stryker, and runs the package's tests against each break. Fails when more than 2 breaks go unnoticed and the
 * tests catch under 70%. Covers `connectors/`, `domains/`, `libs/`, `models/`, `services/` and `platforms/`. Name package folders
 * to check their whole source instead.
 *
 * Used by: `pnpm check:mutations` and the test job of `.github/workflows/_verify.yml`, on pull requests.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { groupByPackage, judge, parseChangedLines, readReport } from "../lib/mutation.mjs";
import { projectRootOf } from "../lib/project.mjs";

const MIN_SCORE = 70;
const ALLOWED_MISSES = 2;
const MAX_LISTED = 40;
const TRAILING_SLASHES = /\/+$/u;

const HELP = {
	description: `Break the changed lines one small way at a time and check that a test notices. Fails when more than ${ALLOWED_MISSES} breaks go unnoticed and the tests catch under ${MIN_SCORE}%.`,
	options: [
		{ description: "Compare with this ref (default origin/main).", flag: "--base <ref>" },
		{ description: "Show this help message.", flag: "--help, -h" },
	],
	usage: "node scripts/checks/check-mutations.mjs [--base <ref>] [package folder...]",
};

if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

const { positionals, values } = parseArgs({
	allowPositionals: true,
	options: { base: { default: "origin/main", type: "string" } },
});
const root = projectRootOf(import.meta.dirname);
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

const changedPackages = () => {
	const mergeBase = git("merge-base", values.base, "HEAD").trim();
	const diff = git("diff", "--unified=0", "--no-color", "--no-ext-diff", "--src-prefix=a/", "--dst-prefix=b/", mergeBase);
	const untracked = git("ls-files", "--others", "--exclude-standard", "-z")
		.split("\0")
		.filter((file) => file.endsWith(".ts"))
		.map((file) => ({ end: readFileSync(join(root, file), "utf8").split("\n").length, file, start: 1 }));
	return groupByPackage([...parseChangedLines(diff), ...untracked]);
};

const wholePackages = () =>
	new Map(
		positionals.map((folder) => [
			folder.replace(TRAILING_SLASHES, ""),
			[
				"src/**/*.ts",
				"!src/**/*.spec.ts",
				"!src/**/*.test.ts",
				"!src/**/*.d.ts",
				"!src/main.ts",
				"!src/migrate.ts",
				"!src/lib/config/**",
			],
		])
	);

const mutate = (folder, patterns) => {
	const cwd = join(root, folder);
	if (!existsSync(join(cwd, "vitest.config.mts"))) {
		throw new Error(`${folder} has no vitest.config.mts, so nothing tests it.`);
	}
	const out = mkdtempSync(join(tmpdir(), "mutations-"));
	const reportFile = join(out, "report.json");
	try {
		const { status, stderr, stdout } = spawnSync(
			join(root, "node_modules", ".bin", "stryker"),
			["run", join(root, "stryker.config.mjs"), "--mutate", patterns.join(",")],
			{ cwd, encoding: "utf8", env: { ...process.env, MUTATION_REPORT: reportFile, OTEL_SDK_DISABLED: "true" } }
		);
		if (status !== 0) {
			throw new Error(`Stryker failed in ${folder}:\n${stdout}\n${stderr}`);
		}
		// Stryker writes no report when the changed lines hold nothing to break (types, imports, comments).
		return existsSync(reportFile) ? readReport(folder, JSON.parse(readFileSync(reportFile, "utf8"))) : { caught: 0, missed: [] };
	} finally {
		rmSync(out, { force: true, recursive: true });
	}
};

const packages = positionals.length > 0 ? wholePackages() : changedPackages();
let caught = 0;
const missed = [];

for (const [folder, patterns] of packages) {
	const result = mutate(folder, patterns);
	console.log(`${folder}: ${result.caught} caught, ${result.missed.length} unnoticed`);
	caught += result.caught;
	missed.push(...result.missed);
}

const { ok, score, total } = judge({ allowedMisses: ALLOWED_MISSES, caught, minScore: MIN_SCORE, missed });

for (const { code, covered, line, path, replacement } of missed.slice(0, MAX_LISTED)) {
	console.log(`\n${path}:${line} ${covered ? "tests run this line but miss the change" : "no test runs this line"}`);
	console.log(`  code:      ${code}\n  broken to: ${replacement}`);
}
if (missed.length > MAX_LISTED) {
	console.log(`\n...and ${missed.length - MAX_LISTED} more.`);
}

if (total === 0) {
	console.log("check-mutations: nothing to check in the changed lines");
} else {
	console.log(`\ncheck-mutations: tests caught ${caught} of ${total} breaks (${Math.floor(score)}%)`);
}

if (!ok) {
	console.error(
		`Under ${MIN_SCORE}%. Add tests that fail for the breaks above. When a break changes nothing anyone could see, put \`// Stryker disable next-line all: <reason>\` above the line.`
	);
	process.exit(1);
}

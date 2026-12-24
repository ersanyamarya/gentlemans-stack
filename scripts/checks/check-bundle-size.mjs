/**
 * Check an app's built files: the gzip size budget, and no chunks that import each other.
 *
 * Reads `apps/<app>/budget.json` (`{ dir, budgets: [{ name, glob, maxGzipKb, scope? }] }`, where `dir` is relative to the app).
 * `scope` is `total` (the default: the files that match the glob are summed) or `each` (every file has its own limit).
 *
 * Used by: the budgets job of `.github/workflows/_budgets.yml`.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findImportCycles, formatRows, measureBudgets } from "../lib/bundle-size.mjs";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HELP = {
	description:
		"Check an app's built files against its gzip size budget. Reads apps/<app>/budget.json: { dir, budgets: [{ name, glob, maxGzipKb, scope? }] }, where dir is relative to the app and scope is `total` (default) or `each`.",
	options: [{ description: "Show this help message.", flag: "--help, -h" }],
	usage: "node scripts/checks/check-bundle-size.mjs <app>",
};

const args = process.argv.slice(2);

if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const [app] = args;

if (!app) {
	throw new Error("Usage: node scripts/checks/check-bundle-size.mjs <app>");
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const appDir = join(root, "apps", app);
const budgetFile = join(appDir, "budget.json");

if (!existsSync(budgetFile)) {
	throw new Error(`No budget file at ${budgetFile}.`);
}

const { budgets, dir } = JSON.parse(readFileSync(budgetFile, "utf8"));
const builtDir = join(appDir, dir);

if (!existsSync(builtDir)) {
	throw new Error(`No build output at ${builtDir}. Build the app first (pnpm nx build ${app}).`);
}

const rows = measureBudgets({ budgets, dir: builtDir });
console.log(formatRows(rows));

if (rows.some((row) => !row.ok)) {
	console.error(
		`\n${app} is over its size budget. Raise it in apps/${app}/budget.json only on purpose, and say why in the pull request.`
	);
	process.exitCode = 1;
}

const cycles = findImportCycles(builtDir);

if (cycles.length > 0) {
	console.error(
		`\nFAIL ${app} has chunks that import each other, so the built page may not start. Change how vite.config.mts splits chunks:\n${cycles.slice(0, 5).join("\n")}`
	);
	process.exit(1);
}

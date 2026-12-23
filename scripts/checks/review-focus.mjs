/**
 * List what a person should read first in a change: silenced or loosened checks, sign-in and public API code, AI instructions
 * and dependencies.
 *
 * Compares with `--base` (default `origin/main`), uncommitted and new files included, and prints Markdown. It only reports and
 * never fails on what it finds.
 *
 * Used by: `pnpm review:focus`, and the test job of `.github/workflows/_verify.yml`, which puts it in the job summary.
 */
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { buildReport, parseDiff } from "../lib/review-focus.mjs";

const HELP = {
	description: "List what a person should read first in the changes since the base ref, as Markdown.",
	options: [
		{ description: "Compare with this ref (default origin/main).", flag: "--base <ref>" },
		{ description: "Show this help message.", flag: "--help, -h" },
	],
	usage: "node scripts/checks/review-focus.mjs [--base <ref>]",
};

if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

const { values } = parseArgs({ options: { base: { default: "origin/main", type: "string" } } });
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
const list = (...args) =>
	git(...args)
		.split("\0")
		.filter(Boolean);

const from = git("merge-base", values.base, "HEAD").trim();
const untracked = list("ls-files", "-z", "--others", "--exclude-standard");
// The lockfile is long and follows package.json, so it is left out.
const paths = ["--", ".", ":(exclude)pnpm-lock.yaml"];
const tracked = parseDiff(git("diff", "--unified=0", "--no-color", "--no-ext-diff", from, ...paths));
// A new file is not in the diff until it is added, so each one is compared with nothing.
const fresh = untracked.map((file) => {
	try {
		git("diff", "--unified=0", "--no-color", "--no-ext-diff", "--no-index", "/dev/null", file);
		return "";
	} catch (error) {
		// `--no-index` exits 1 when the files differ, which here is always.
		return error.stdout;
	}
});

console.log(
	buildReport({
		added: [...tracked.added, ...parseDiff(fresh.join("\n")).added],
		deleted: list("diff", "-z", "--name-only", "--diff-filter=D", from, ...paths),
		files: [...list("diff", "-z", "--name-only", from, ...paths), ...untracked],
		removed: tracked.removed,
	})
);

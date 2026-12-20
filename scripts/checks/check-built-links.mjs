/**
 * Fail when a built docs site has an internal link or asset that would answer 404 on GitHub Pages.
 *
 * Walks the build output and reports a missing file or folder index, a path outside the base path, or a `#hash` with no matching
 * id on the target page. External links are not checked. Run it after `pnpm docs:build`.
 *
 * Used by: `pnpm docs:check-links`, which builds first. The docs-site generator copies it into new docs sites.
 */
import { statSync } from "node:fs";
import { resolve } from "node:path";
import { findBrokenLinks, formatBroken } from "../lib/built-links.mjs";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HELP = {
	description:
		"Walk the built docs site and fail when an internal link or asset would answer 404 on GitHub Pages: a missing file or folder index, a path outside the base path, or a #hash with no matching id on the target page. External links are not checked. Run it after `pnpm docs:build`, or use `pnpm docs:check-links`, which builds first.",
	options: [{ description: "Show this help message.", flag: "--help, -h" }],
	usage: "node scripts/checks/check-built-links.mjs [dist-dir] [base-path]",
};

const args = process.argv.slice(2);

if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const [dirArg = "apps/docs/dist/client", baseArg = "/"] = args;
const distDir = resolve(dirArg);
const trimmedBase = baseArg.replace(/^\/+|\/+$/gu, "");
const base = trimmedBase ? `/${trimmedBase}/` : "/";

if (!statSync(distDir, { throwIfNoEntry: false })?.isDirectory()) {
	throw new Error(`No build output at ${distDir}. Run pnpm docs:build first.`);
}

const { broken, checked, pages } = findBrokenLinks(distDir, base);

if (broken.length > 0) {
	console.log(broken.map(formatBroken).join("\n"));
	console.log(`\ncheck-built-links: ${broken.length} broken link(s) of ${checked} checked in ${pages} page(s)`);
	process.exit(1);
}

console.log(`check-built-links: ${checked} link(s) in ${pages} page(s) resolve`);

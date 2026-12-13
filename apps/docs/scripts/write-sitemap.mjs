// Writes dist/client/sitemap.xml from the prerendered pages: every HTML file whose canonical link points at this site is
// listed once, by that link. Start's own sitemap is not used: it lists the home page as "/?home" (see vite.config.mts),
// the search index, and every crawled "#section" link as a page of its own.
//
// Usage: node scripts/write-sitemap.mjs (the docs build runs it after vite build)
import { globSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const CLIENT_DIR = path.join(import.meta.dirname, "..", "dist", "client");
const SITE_URL = "https://gentlemans-stack.sanyamarya.com";
const CANONICAL = /<link href="(?<href>[^"]+)" rel="canonical"\/?>/u;

const urls = new Set();
for (const file of globSync("**/index.html", { cwd: CLIENT_DIR })) {
	const href = CANONICAL.exec(readFileSync(path.join(CLIENT_DIR, file), "utf8"))?.[1];
	if (href?.startsWith(SITE_URL)) {
		urls.add(href);
	}
}
if (urls.size === 0) {
	throw new Error(`No prerendered page in ${CLIENT_DIR} has a canonical link; run the docs build first.`);
}

const entries = [...urls]
	.sort()
	.map((url) => `\t<url><loc>${url}</loc></url>`)
	.join("\n");
writeFileSync(
	path.join(CLIENT_DIR, "sitemap.xml"),
	`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`
);
process.stdout.write(`wrote dist/client/sitemap.xml (${urls.size} pages)\n`);

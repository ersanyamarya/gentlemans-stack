/**
 * Finds broken internal links and assets in a built static site: `findBrokenLinks` and `formatBroken`.
 *
 * Used by: `checks/check-built-links.mjs`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix, sep } from "node:path";

const ATTRIBUTE = /\s(?:href|src)="(?<url>[^"]*)"/gu;
const ID_ATTRIBUTE = /\sid="(?<id>[^"]*)"/gu;
const EXTERNAL = /^(?:[a-z][a-z\d+.-]*:|\/\/)/iu;
const INDEX_FILE = /(?:^|\/)index\.html$/u;
const FIRST_HASH = /#(?<fragment>.*)/su;

const htmlFiles = (dir) =>
	readdirSync(dir, { recursive: true })
		.filter((name) => name.endsWith(".html"))
		.map((name) => name.split(sep).join("/"))
		.sort();

const decode = (value) => value.replaceAll("&amp;", "&").replaceAll("&#x27;", "'");

// The file that serves a site path: the file itself, or the folder's index.html. Undefined when Pages would answer 404.
const resolveTarget = (distDir, sitePath) => {
	const file = join(distDir, sitePath);
	if (!(file.startsWith(distDir) && existsSync(file))) {
		return;
	}
	if (statSync(file).isDirectory()) {
		return existsSync(join(file, "index.html")) ? join(file, "index.html") : undefined;
	}
	return file;
};

// The absolute site path a link points at, or undefined when a relative link has no fixed meaning (404.html).
const absoluteUrl = (pathPart, pageUrl) => {
	if (pathPart.startsWith("/")) {
		return pathPart;
	}
	if (pageUrl === undefined) {
		return;
	}
	return pathPart === "" ? pageUrl : posix.join(posix.dirname(`${pageUrl}x`), pathPart);
};

const createIdLookup = () => {
	const cache = new Map();
	return (file) => {
		if (!cache.has(file)) {
			cache.set(file, new Set([...readFileSync(file, "utf8").matchAll(ID_ATTRIBUTE)].map((match) => decode(match[1]))));
		}
		return cache.get(file);
	};
};

/**
 * Checks every `href` and `src` in the built HTML of `distDir` that points inside the site (an absolute path, or a relative
 * one). A link is broken when GitHub Pages would answer 404: the file or folder index is missing, or the target page has
 * no element with the `#hash` id. Query strings are ignored; links outside the site (https:, mailto:) are not checked.
 * `base` is the Pages base path, `/`.
 */
export const findBrokenLinks = (distDir, base) => {
	const idsOf = createIdLookup();
	const reasonFor = (url, hash) => {
		if (!url.startsWith(base)) {
			return "outside the base path";
		}
		const target = resolveTarget(distDir, decodeURIComponent(url.slice(base.length)) || ".");
		if (!target) {
			return "no such file";
		}
		return hash && target.endsWith(".html") && !idsOf(target).has(decodeURIComponent(hash)) ? "no such anchor" : undefined;
	};
	const pages = htmlFiles(distDir);
	const broken = [];
	let checked = 0;
	for (const page of pages) {
		// 404.html is served at any URL, so its relative links have no fixed meaning
		const pageUrl = page === "404.html" ? undefined : posix.join(base, page.replace(INDEX_FILE, "/"));
		const html = readFileSync(join(distDir, page), "utf8");
		for (const match of html.matchAll(ATTRIBUTE)) {
			const href = decode(match[1]).trim();
			const [beforeHash, hash = ""] = href.split(FIRST_HASH);
			const [pathPart] = beforeHash.split("?");
			const url = href === "" || href === "#" || EXTERNAL.test(href) ? undefined : absoluteUrl(pathPart, pageUrl);
			if (url === undefined) {
				continue;
			}
			checked += 1;
			const reason = reasonFor(url, hash);
			if (reason) {
				broken.push({ href, page, reason });
			}
		}
	}
	return { broken, checked, pages: pages.length };
};

export const formatBroken = ({ href, page, reason }) => `${page}  ${href}  (${reason})`;

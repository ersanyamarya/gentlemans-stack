/**
 * Serve a static build under a base path the way GitHub Pages does.
 *
 * For local checks before a deploy: links and assets that work on the dev server can still fail under the base path. The port
 * comes from `PORT` (default 4410).
 *
 * Used by: the `serve-pages` target of `apps/docs`.
 */
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HELP = {
	description: "Serve a static build under a base path the way GitHub Pages does, for local checks before a deploy.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Port to listen on (default 4410).", flag: "PORT" },
	],
	usage: "node scripts/checks/serve-static.mjs <dir> <base-path>",
};

if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

const [, , dirArg, baseArg] = process.argv;

if (!(dirArg && baseArg)) {
	throw new Error("Usage: node scripts/checks/serve-static.mjs <dir> <base-path>");
}

const root = path.resolve(dirArg);
const trimmedBase = baseArg.replace(/^\/+|\/+$/gu, "");
const base = trimmedBase ? `/${trimmedBase}/` : "/";
const port = Number(process.env.PORT ?? 4410);

if (!statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
	throw new Error(`Not a directory: ${root}`);
}

const TYPES = {
	".css": "text/css",
	".html": "text/html; charset=utf-8",
	".js": "text/javascript",
	".json": "application/json",
	".svg": "image/svg+xml",
	".woff2": "font/woff2",
};

const isFile = (file) => statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;

const send = (response, status, file) => {
	response.writeHead(status, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
	createReadStream(file).pipe(response);
};

// Like Pages: a folder with index.html is served at its slash URL (and redirected there), `name` falls back to
// `name.html`, and anything else gets the site's 404.html with status 404.
const server = createServer((request, response) => {
	const { pathname } = new URL(request.url ?? "/", "http://localhost");
	const notFound = path.join(root, "404.html");
	if (!`${pathname}/`.startsWith(base)) {
		return send(response, 404, notFound);
	}
	const file = path.join(root, decodeURIComponent(pathname.slice(base.length)));
	if (!file.startsWith(root)) {
		return send(response, 404, notFound);
	}
	if (isFile(file)) {
		return send(response, 200, file);
	}
	if (isFile(path.join(file, "index.html"))) {
		if (!pathname.endsWith("/")) {
			response.writeHead(301, { location: `${pathname}/` });
			return response.end();
		}
		return send(response, 200, path.join(file, "index.html"));
	}
	if (isFile(`${file}.html`)) {
		return send(response, 200, `${file}.html`);
	}
	return send(response, 404, notFound);
});

server.listen(port, () => {
	console.log(`Serving ${root} at http://localhost:${port}${base}`);
});

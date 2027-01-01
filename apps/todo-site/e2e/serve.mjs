// Serves dist/client for the browser tests with the security policy of build/deploy/nginx.conf, so a policy that blocks a
// page fails them.
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const app = join(import.meta.dirname, "..");
const site = join(app, "dist", "client");
const { csp } = readFileSync(join(app, "build", "deploy", "nginx.conf"), "utf8").match(
	/Content-Security-Policy "(?<csp>[^"]+)"/u
).groups;
const TYPES = { ".css": "text/css", ".html": "text/html", ".js": "text/javascript", ".svg": "image/svg+xml" };

createServer((request, response) => {
	const path = join(site, normalize(new URL(request.url, "http://localhost").pathname));
	const found = [path, join(path, "index.html")].find((candidate) => existsSync(candidate) && statSync(candidate).isFile());
	const file = found ?? join(site, path.startsWith(join(site, "de")) ? "de/404/index.html" : "404/index.html");
	response.writeHead(found ? 200 : 404, {
		"content-security-policy": csp,
		"cross-origin-opener-policy": "same-origin-allow-popups",
		"content-type": TYPES[extname(file)] ?? "application/octet-stream",
	});
	response.end(readFileSync(file));
}).listen(Number(process.env.PORT ?? 4301));

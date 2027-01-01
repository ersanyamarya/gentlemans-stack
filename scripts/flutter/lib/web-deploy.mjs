/**
 * The nginx configuration that serves a Flutter web build: its security and caching headers.
 *
 * Used by: `scripts/flutter/prepare-web-deploy.mjs`.
 */
import { createHash } from "node:crypto";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);
const INLINE_SCRIPT = /<script(?![^>]*\ssrc=)[^>]*>(?<body>[\s\S]*?)<\/script>/gu;

// The two inline scripts FlutterFire adds at run time, so no file of the build holds them. A FlutterFire upgrade can change
// them; the browser console then names the new hash.
const FLUTTERFIRE_HASHES = [
	"'sha256-BToENoKT61FWvWUv2IT8qovej60FBkeYKIAGV49Ub8o='",
	"'sha256-rXPFHG1JtSNk1lquy3l/ZIzJAX0804MfSyj1M9ik14A='",
];

/** The origin of a service address built into the app. Plain http is accepted only for this machine. */
export const serviceOrigin = (name, value) => {
	if (!value) {
		throw new Error(`Set ${name} to the public URL of the service, ending in /api.`);
	}
	const url = new URL(value);
	if (url.protocol !== "https:" && !(url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname))) {
		throw new Error(`${name} must be an https URL (http only for localhost): ${value}`);
	}
	return url.origin;
};

const ADDRESS_NAME = /^\s*(?:const addresses = <String, String>\{)?\s*'(?<name>[A-Z][A-Z0-9_]*)':\s*String\.fromEnvironment/gmu;

/** The `--dart-define` names of the service addresses an app lists in `lib/core/config/build_config.dart`. */
export const declaredAddresses = (source) => [...source.matchAll(ADDRESS_NAME)].map(({ groups }) => groups.name);

export const inlineScriptHashes = (html) =>
	[...html.matchAll(INLINE_SCRIPT)].map(({ groups }) => `'sha256-${createHash("sha256").update(groups.body).digest("base64")}'`);

/** Without an `authDomain` the app has no sign-in, and the page may load nothing from Google. */
export const contentSecurityPolicy = ({ apiOrigins, authDomain, scriptHashes }) => {
	const google = (sources) => (authDomain ? ` ${sources}` : "");
	const origins = [...new Set(apiOrigins)].map((origin) => ` ${origin}`).join("");
	const scripts = [...scriptHashes, ...(authDomain ? FLUTTERFIRE_HASHES : [])].map((hash) => ` ${hash}`).join("");
	return [
		"default-src 'self'",
		"base-uri 'self'",
		"object-src 'none'",
		"frame-ancestors 'none'",
		`script-src 'self' 'wasm-unsafe-eval'${scripts}${google("https://www.gstatic.com https://apis.google.com https://accounts.google.com")}`,
		`style-src 'self' 'unsafe-inline'${google("https://accounts.google.com")}`,
		"img-src 'self' data: blob:",
		"font-src 'self' data:",
		"worker-src 'self' blob:",
		`connect-src 'self'${origins}${google("https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.gstatic.com")}`,
		authDomain ? `frame-src https://${authDomain} https://accounts.google.com` : "frame-src 'none'",
	].join("; ");
};

/**
 * One server block with every header at server level: an `add_header` inside a `location` would drop all of these. Flutter's
 * file names carry no content hash, so every file is revalidated (`no-cache` still answers 304 when nothing changed).
 */
export const nginxConfig = (csp) => `server {
	listen 8080;
	root /usr/share/nginx/html;
	server_tokens off;
	absolute_redirect off;

	gzip on;
	gzip_vary on;
	gzip_types application/javascript application/json application/wasm font/otf font/ttf text/css text/plain;

	add_header Cache-Control "no-cache" always;
	add_header Content-Security-Policy "${csp}" always;
	add_header Cross-Origin-Opener-Policy "same-origin-allow-popups" always;
	add_header Referrer-Policy "strict-origin-when-cross-origin" always;
	add_header Strict-Transport-Security "max-age=31536000" always;
	add_header X-Content-Type-Options "nosniff" always;
}
`;

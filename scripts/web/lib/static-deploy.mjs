/**
 * The nginx configuration that serves a prerendered website: its security policy and caching headers.
 *
 * Used by: `scripts/web/prepare-static-deploy.mjs`.
 */
import { inlineScriptHashes, serviceOrigin } from "../../flutter/lib/web-deploy.mjs";

const FIREBASE_ORIGINS = ["https://identitytoolkit.googleapis.com", "https://securetoken.googleapis.com"];

/** What a Google or Apple popup loads: Google's helper script and the project's sign-in frame. */
const popupSources = (env) => {
	if (!(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_AUTH_DOMAIN)) {
		return;
	}
	const emulator = env.VITE_FIREBASE_AUTH_EMULATOR_URL;
	const frame = emulator
		? serviceOrigin("VITE_FIREBASE_AUTH_EMULATOR_URL", emulator)
		: serviceOrigin("VITE_FIREBASE_AUTH_DOMAIN", `https://${env.VITE_FIREBASE_AUTH_DOMAIN}`);
	return { frame, script: "https://apis.google.com" };
};

/** The other origins the account pages call. None while sign-in is not set up. */
export const connectOrigins = (env) => {
	if (!env.VITE_FIREBASE_API_KEY) {
		return [];
	}
	const auth = env.VITE_FIREBASE_AUTH_EMULATOR_URL
		? [serviceOrigin("VITE_FIREBASE_AUTH_EMULATOR_URL", env.VITE_FIREBASE_AUTH_EMULATOR_URL)]
		: FIREBASE_ORIGINS;
	return [serviceOrigin("VITE_IAM_URL", env.VITE_IAM_URL), ...auth];
};

export const contentSecurityPolicy = ({ env = {}, origins, pages }) => {
	const popup = popupSources(env);
	const hashes = [...new Set(pages.flatMap(inlineScriptHashes))].map((hash) => ` ${hash}`).join("");
	return [
		"default-src 'self'",
		"base-uri 'self'",
		"object-src 'none'",
		"frame-ancestors 'none'",
		"form-action 'self'",
		`script-src 'self'${hashes}${popup ? ` ${popup.script}` : ""}`,
		`frame-src ${popup ? popup.frame : "'none'"}`,
		"style-src 'self' 'unsafe-inline'",
		"img-src 'self' data:",
		"font-src 'self'",
		`connect-src 'self'${origins.map((origin) => ` ${origin}`).join("")}`,
	].join("; ");
};

// Every header is at server level: an `add_header` inside a `location` would drop all of them. Only `/assets/` has content
// hashes in its file names; everything else is revalidated.
export const nginxConfig = (csp) => `map $uri $cache_control {
	default "no-cache";
	~^/assets/ "public, max-age=31536000, immutable";
}

server {
	listen 8080;
	root /usr/share/nginx/html;
	server_tokens off;
	absolute_redirect off;

	gzip on;
	gzip_vary on;
	gzip_types application/javascript application/json image/svg+xml text/css text/plain;

	add_header Cache-Control $cache_control always;
	add_header Content-Security-Policy "${csp}" always;
	# Google and Apple sign-in answer through a popup, which "same-origin" would cut off. Every page, because the account pages
	# are reached without a new page load.
	add_header Cross-Origin-Opener-Policy "same-origin-allow-popups" always;
	add_header Referrer-Policy "strict-origin-when-cross-origin" always;
	add_header Strict-Transport-Security "max-age=31536000" always;
	add_header X-Content-Type-Options "nosniff" always;

	error_page 404 /404/index.html;

	location / {
		try_files $uri $uri/index.html =404;
	}

	location /de/ {
		error_page 404 /de/404/index.html;
		try_files $uri $uri/index.html =404;
	}
}
`;

import assert from "node:assert/strict";
import { test } from "node:test";
import { connectOrigins, contentSecurityPolicy, nginxConfig } from "./lib/static-deploy.mjs";

const MISSING_IAM = /VITE_IAM_URL/u;
const HTTPS_ONLY = /https/u;
const HASH = /'sha256-/gu;
const UNSAFE_SCRIPT = /script-src[^;]*unsafe/u;
const GERMAN_404 = /error_page 404 \/de\/404\/index\.html;/u;
const POPUP_SCRIPT = /script-src 'self' https:\/\/apis\.google\.com;/u;
const PROJECT_FRAME = /frame-src https:\/\/p\.firebaseapp\.com;/u;
const EMULATOR_FRAME = /frame-src http:\/\/127\.0\.0\.1:9099;/u;
const NO_FRAME = /frame-src 'none';/u;
const GOOGLE_SCRIPT = /apis\.google/u;
test("the account pages may call only their own services", () => {
	assert.deepEqual(connectOrigins({}), []);
	assert.deepEqual(connectOrigins({ VITE_FIREBASE_API_KEY: "k", VITE_IAM_URL: "https://auth.example.com/api" }), [
		"https://auth.example.com",
		"https://identitytoolkit.googleapis.com",
		"https://securetoken.googleapis.com",
	]);
	assert.throws(() => connectOrigins({ VITE_FIREBASE_API_KEY: "k" }), MISSING_IAM);
	assert.throws(() => connectOrigins({ VITE_FIREBASE_API_KEY: "k", VITE_IAM_URL: "http://auth.example.com" }), HTTPS_ONLY);
});

test("the policy allows the pages' inline scripts by hash and nothing else inline", () => {
	const csp = contentSecurityPolicy({
		origins: [],
		pages: ["<script>a()</script>", "<script>a()</script><script src=x></script>"],
	});

	assert.equal(csp.match(HASH).length, 1);
	assert.doesNotMatch(csp, UNSAFE_SCRIPT);
	assert.match(nginxConfig(csp), GERMAN_404);
});

test("only a project with a sign-in domain may load Google's script and frame", () => {
	const policy = (env) => contentSecurityPolicy({ env, origins: [], pages: [] });
	const project = { VITE_FIREBASE_API_KEY: "k", VITE_FIREBASE_AUTH_DOMAIN: "p.firebaseapp.com" };

	assert.match(policy(project), POPUP_SCRIPT);
	assert.match(policy(project), PROJECT_FRAME);
	assert.match(policy({ ...project, VITE_FIREBASE_AUTH_EMULATOR_URL: "http://127.0.0.1:9099" }), EMULATOR_FRAME);
	for (const env of [{}, { VITE_FIREBASE_API_KEY: "k" }, { VITE_FIREBASE_AUTH_DOMAIN: "p.firebaseapp.com" }]) {
		assert.match(policy(env), NO_FRAME);
		assert.doesNotMatch(policy(env), GOOGLE_SCRIPT);
	}
});

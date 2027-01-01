import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { contentSecurityPolicy, declaredAddresses, inlineScriptHashes, nginxConfig, serviceOrigin } from "./web-deploy.mjs";

const CONNECT = /connect-src 'self' https:\/\/iam\.example\.com https:\/\/identitytoolkit/u;
const FRAME = /frame-src https:\/\/demo\.firebaseapp\.com /u;
const HTTPS = /https/u;
const SCRIPT = /script-src 'self' 'wasm-unsafe-eval' 'sha256-x' 'sha256-/u;
const UNSET = /Set IAM_BASE_URL/u;

test("a service address gives its origin; plain http is for this machine only", () => {
	assert.equal(serviceOrigin("IAM_BASE_URL", "https://iam.example.com/api"), "https://iam.example.com");
	assert.equal(serviceOrigin("IAM_BASE_URL", "http://localhost:33001/api"), "http://localhost:33001");
	assert.throws(() => serviceOrigin("IAM_BASE_URL", "http://iam.example.com/api"), HTTPS);
	assert.throws(() => serviceOrigin("IAM_BASE_URL", ""), UNSET);
});

test("only inline scripts are hashed", () => {
	const hash = `'sha256-${createHash("sha256").update("\n run();\n").digest("base64")}'`;
	assert.deepEqual(inlineScriptHashes('<script id="a">\n run();\n</script><script src="flutter_bootstrap.js" async=""></script>'), [
		hash,
	]);
});

test("the headers carry the services, the sign-in domain and the popup policy", () => {
	const csp = contentSecurityPolicy({
		apiOrigins: ["https://iam.example.com", "https://iam.example.com"],
		authDomain: "demo.firebaseapp.com",
		scriptHashes: ["'sha256-x'"],
	});
	assert.match(csp, CONNECT);
	assert.match(csp, FRAME);
	assert.match(csp, SCRIPT);

	const config = nginxConfig(csp);
	assert.ok(config.includes(`add_header Content-Security-Policy "${csp}" always;`));
	assert.ok(config.includes('add_header Cross-Origin-Opener-Policy "same-origin-allow-popups" always;'));
	assert.ok(config.includes('add_header Cache-Control "no-cache" always;'));
	assert.ok(!config.includes("location"));
});

test("an app without sign-in lets the page load nothing from Google", () => {
	const csp = contentSecurityPolicy({ apiOrigins: [], scriptHashes: ["'sha256-x'"] });
	assert.ok(csp.includes("script-src 'self' 'wasm-unsafe-eval' 'sha256-x';"));
	assert.ok(csp.includes("connect-src 'self';"));
	assert.ok(csp.endsWith("frame-src 'none'"));
	assert.ok(!csp.includes("https://"));
});

test("the addresses are the ones build_config.dart lists, not its example", () => {
	const one = "const addresses = <String, String>{'A_URL': String.fromEnvironment('A_URL')};";
	const two = `/// As \`'API_URL': String.fromEnvironment('API_URL')\`.
const addresses = <String, String>{
  'A_URL': String.fromEnvironment('A_URL'),
  'B_URL': String.fromEnvironment('B_URL'),
};`;
	assert.deepEqual(declaredAddresses(one), ["A_URL"]);
	assert.deepEqual(declaredAddresses(two), ["A_URL", "B_URL"]);
	assert.deepEqual(declaredAddresses("const addresses = <String, String>{};"), []);
});

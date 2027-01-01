/**
 * Build a Flutter app's web release for deployment, and write the nginx headers that go with it.
 *
 * The services' addresses come from the environment variables `IAM_BASE_URL` and `TODO_BASE_URL` (and `WEB_APP_URL`, optional).
 * They become `--dart-define`s and the Content-Security-Policy, written to `build/deploy/nginx.conf` for the app's Dockerfile.
 * An app without sign-in (no `lib/firebase_options.dart`) instead reads the addresses its `lib/core/config/build_config.dart`
 * lists, and its policy allows nothing from Google.
 * With `lib/main.local.dart` (written by `firebase-setup`) the build uses your Firebase project, otherwise the demo one.
 *
 * In an app with flavors the build is for production unless `APP_ENV=development`: it uses `lib/main.production.local.dart`,
 * refuses the development entry point alone, and runs the app's `tool/check_build_config.dart`, which fails a local address.
 *
 * Used by: the `docker:build` target of a Flutter app with a Dockerfile.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { APP_ARGUMENT, parseApp } from "./lib/app.mjs";
import { run, step } from "./lib/devices.mjs";
import { localFiles } from "./lib/firebase.mjs";
import { contentSecurityPolicy, declaredAddresses, inlineScriptHashes, nginxConfig, serviceOrigin } from "./lib/web-deploy.mjs";

const AUTH_DOMAIN = /authDomain:\s*'(?<domain>[^']+)'/u;

const app = parseApp({
	description: "Build a Flutter app's web release for deployment and write build/deploy/nginx.conf.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: APP_ARGUMENT, flag: "[app]" },
		{ description: "Print the command without running it.", flag: "--dry-run" },
		{ description: "Env var. Public URL of iam-service, ending in /api.", flag: "IAM_BASE_URL" },
		{ description: "Env var. Public URL of todo-service, ending in /api.", flag: "TODO_BASE_URL" },
		{ description: "Env var. The web app's own address, put into invitations.", flag: "WEB_APP_URL" },
		{
			description: "Env var. development builds an app with flavors for trying it out; the default is production.",
			flag: "APP_ENV",
		},
	],
	usage: "node scripts/flutter/prepare-web-deploy.mjs [app] [--dry-run]",
});

if (!app.web) {
	throw new Error(`apps/${app.name} has no web platform.`);
}

const buildConfig = join(app.root, "lib/core/config/build_config.dart");
const checked = existsSync(buildConfig);
// An app with sign-in has Firebase options and calls iam-service, and todo-service when build_config.dart names it (a project
// made without the example has none). Another app names everything it calls there.
const signsIn = existsSync(join(app.root, "lib/firebase_options.dart"));
const config = checked ? readFileSync(buildConfig, "utf8") : "";
const services = signsIn
	? ["IAM_BASE_URL", ...(!checked || config.includes("TODO_BASE_URL") ? ["TODO_BASE_URL"] : [])]
	: declaredAddresses(config);
const apiOrigins = services.map((name) => serviceOrigin(name, process.env[name]));
const environment = (app.flavor || checked) && (process.env.APP_ENV || "production");
if (environment && !["development", "production"].includes(environment)) {
	throw new Error("APP_ENV is development or production.");
}
const files = localFiles(environment);
const local = existsSync(join(app.root, files.entry));
if (environment === "production" && !local && existsSync(join(app.root, localFiles().entry))) {
	throw new Error(
		`${files.entry} is missing: run firebase-setup with --environment production, or build with APP_ENV=development.`
	);
}
const options = local ? files.options : "lib/firebase_options.dart";
const authDomain = signsIn ? readFileSync(join(app.root, options), "utf8").match(AUTH_DOMAIN)?.groups.domain : undefined;
if (signsIn && !authDomain) {
	throw new Error(`No web authDomain in apps/${app.name}/${options}.`);
}

const args = [
	"build",
	"web",
	"--release",
	"--no-web-resources-cdn",
	...(local ? [`--target=${files.entry}`] : []),
	...(environment === "production" ? ["--dart-define=APP_ENV=production"] : []),
	...(signsIn ? [...services, "WEB_APP_URL"] : services).map((name) => `--dart-define=${name}=${process.env[name] ?? ""}`),
];
if (environment === "production") {
	// The same check the phone and Mac builds run. It reads the addresses from the environment.
	run("dart", ["tool/check_build_config.dart", "--production", ...(local ? ["--target", files.entry] : [])], app.root);
}
step(`flutter ${args.join(" ")}${authDomain ? ` (Firebase: ${authDomain})` : ""}`);
run("flutter", args, app.root);

// --dry-run prints the command and builds nothing, so there is no page to hash.
if (!process.argv.includes("--dry-run")) {
	const html = readFileSync(join(app.root, "build/web/index.html"), "utf8");
	const csp = contentSecurityPolicy({ apiOrigins, authDomain, scriptHashes: inlineScriptHashes(html) });
	mkdirSync(join(app.root, "build/deploy"), { recursive: true });
	writeFileSync(join(app.root, "build/deploy/nginx.conf"), nginxConfig(csp));
	step("Wrote build/deploy/nginx.conf");
}

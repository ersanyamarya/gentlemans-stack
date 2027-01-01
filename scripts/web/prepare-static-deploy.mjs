#!/usr/bin/env node
/**
 * Writes `build/deploy/nginx.conf` for a prerendered website: the security policy is made from the built pages and from the
 * same VITE_ settings they were built with. Build the app first. Usage: node scripts/web/prepare-static-deploy.mjs <app>
 *
 * Used by: the app's `prepare-deploy` Nx target, which `docker:build` and `e2e` depend on.
 */
import { globSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { projectRootOf } from "../lib/project.mjs";
import { connectOrigins, contentSecurityPolicy, nginxConfig } from "./lib/static-deploy.mjs";

const args = process.argv.slice(2);

if (isHelpRequested(args)) {
	printHelp({
		description: "Write build/deploy/nginx.conf for a prerendered website. Build the app first.",
		options: [
			{ description: "Show this help message.", flag: "--help, -h" },
			{ description: "The app's folder under apps/.", flag: "<app>" },
		],
		usage: "node scripts/web/prepare-static-deploy.mjs <app>",
	});
	process.exit(0);
}

const [app] = args;

if (!app) {
	throw new Error("Usage: node scripts/web/prepare-static-deploy.mjs <app>");
}

const appDir = join(projectRootOf(import.meta.dirname), "apps", app);
const siteDir = join(appDir, "dist", "client");
const pages = globSync("**/*.html", { cwd: siteDir }).map((file) => readFileSync(join(siteDir, file), "utf8"));

if (pages.length === 0) {
	throw new Error(`No pages in ${siteDir}. Build the app first (pnpm nx build ${app}).`);
}

// The app's own Vite: as `stack-scripts`, this file lies in a package that does not depend on it.
const viteManifest = createRequire(join(appDir, "package.json")).resolve("vite/package.json");
const vite = JSON.parse(readFileSync(viteManifest, "utf8"));
const { loadEnv } = await import(pathToFileURL(join(dirname(viteManifest), vite.exports["."])).href);
const env = loadEnv("production", appDir, "VITE_");
const csp = contentSecurityPolicy({ env, origins: connectOrigins(env), pages });
mkdirSync(join(appDir, "build", "deploy"), { recursive: true });
writeFileSync(join(appDir, "build", "deploy", "nginx.conf"), nginxConfig(csp));
console.log(`Wrote apps/${app}/build/deploy/nginx.conf for ${pages.length} pages.`);

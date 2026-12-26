#!/usr/bin/env node

/**
 * Run a Flutter app's browser test with everything it talks to: builds and starts iam-service and todo-service, starts
 * chromedriver, runs the app's `e2e-web` target and stops them. MongoDB, Redis and the Auth emulator must be up, and the
 * repository root needs a `.env`.
 *
 *   pnpm dlx firebase-tools@16.0.1 emulators:exec … "node scripts/flutter/e2e-web.mjs <app>"
 *
 * Used by: the `e2e-web` job of `_verify.yml` in a Firebase project, and `check-identity.mjs`.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { findProjectRoot } from "../lib/project.mjs";

const HELP = {
	description: "Run a Flutter app's browser test with the services and chromedriver it needs.",
	options: [{ description: "Show this help message.", flag: "--help, -h" }],
	usage: "node scripts/flutter/e2e-web.mjs <app>",
};
const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}
const [app] = args;
const root = findProjectRoot();
if (!(app && existsSync(join(root, "apps", app)))) {
	console.error(HELP.usage);
	process.exit(1);
}

const SERVICES = [
	{ name: "iam-service", url: "http://localhost:33001/" },
	{ name: "todo-service", url: "http://localhost:33002/" },
	// A project made with --drop-example has no todo-service.
].filter(({ name }) => existsSync(join(root, "services", name)));
// GitHub's runners ship a chromedriver that matches their Chrome, outside PATH on some images.
const chromedriver = process.env.CHROMEWEBDRIVER ? join(process.env.CHROMEWEBDRIVER, "chromedriver") : "chromedriver";

// Variables already set win over the file.
if (existsSync(join(root, ".env"))) {
	process.loadEnvFile(join(root, ".env"));
}
const env = { ...process.env, NODE_ENV: "development", OTEL_SDK_DISABLED: "true" };

const run = (command, commandArgs) => spawnSync(command, commandArgs, { cwd: root, env, stdio: "inherit" }).status === 0;
const running = [];
const start = (command, commandArgs) => {
	const child = spawn(command, commandArgs, { cwd: root, env, stdio: "inherit" });
	child.on("error", (error) => console.error(`${command}: ${error.message}`));
	running.push(child);
};
const answers = async (url) => {
	try {
		return (await fetch(url)).ok;
	} catch {
		return false;
	}
};
const waitFor = async (url) => {
	for (let attempt = 0; attempt < 60; attempt += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: one poll after another, until the server answers
		if (await answers(url)) {
			return;
		}
		await sleep(1000);
	}
	throw new Error(`Nothing answered at ${url}`);
};

let passed = false;
try {
	if (!run("pnpm", ["nx", "run-many", "-t", "build", "-p", ...SERVICES.map(({ name }) => name)])) {
		throw new Error("The services did not build.");
	}
	for (const { name } of SERVICES) {
		start("node", ["--require", `./services/${name}/dist/instrument.js`, `services/${name}/dist/main.js`]);
	}
	start(chromedriver, ["--port=4444"]);
	await Promise.all([...SERVICES.map(({ url }) => waitFor(url)), waitFor("http://localhost:4444/status")]);
	passed = run("pnpm", ["nx", "run", `${app}:e2e-web`]);
} catch (error) {
	console.error(error.message);
} finally {
	for (const child of running) {
		child.kill();
	}
}
process.exit(passed ? 0 : 1);

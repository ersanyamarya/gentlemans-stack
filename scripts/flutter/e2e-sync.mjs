#!/usr/bin/env node

/**
 * Run todo-mobile's sync engine against the real services. Starts its own MongoDB and Redis containers and Auth emulator
 * on free ports, builds iam-service (Firebase sign-in) and todo-service, runs `test_live/sync_live_test.dart`, sends a
 * create from another origin in headless Chrome, and stops everything. It reads no `.env` and leaves `pnpm infra:up` and
 * services you have running alone, but it rewrites both services' `dist` folders: stop a watching `serve` first.
 * Needs Docker, Java, Flutter and Google Chrome (or `CHROME_BIN`).
 *
 * Used by: you, by hand, after a change to the sync engine or the write protocol.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { findProjectRoot } from "../lib/project.mjs";

const HELP = {
	description: "Run the sync engine's test against the real services and the Auth emulator.",
	options: [{ description: "Show this help message.", flag: "--help, -h" }],
	usage: "node scripts/flutter/e2e-sync.mjs",
};
if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

const root = findProjectRoot();
const chrome = process.env.CHROME_BIN ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
if (!existsSync(chrome)) {
	console.error("Set CHROME_BIN to Google Chrome.");
	process.exit(1);
}
const PROJECT = "demo-sync-e2e";
/** Settings and credentials of yours, which must not reach the services. */
const OWN_SETTINGS = /^(?:FIREBASE|GOOGLE|IAM_SERVICE|MONGO|OTEL|TODO_SERVICE)_/u;
const temporary = mkdtempSync(join(tmpdir(), "sync-e2e-"));
const containers = [];
const children = [];

const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
const freePort = async () => {
	const server = createServer();
	const port = await listen(server);
	server.close();
	return port;
};

/** A process group of its own, so what it starts is stopped with it. */
const start = (command, args, options) => {
	const child = spawn(command, args, { detached: true, stdio: ["ignore", "ignore", "inherit"], ...options });
	child.on("error", (error) => console.error(`${command}: ${error.message}`));
	children.push(child);
	return child;
};
const kill = (child, signal) => {
	try {
		process.kill(-child.pid, signal);
	} catch {
		// The group has ended.
	}
};
let stopped = false;
const stop = () => {
	if (stopped) {
		return;
	}
	stopped = true;
	for (const child of children) {
		kill(child, "SIGINT");
	}
	// Time for the emulator's Java process to end.
	spawnSync("sleep", ["3"]);
	for (const child of children) {
		kill(child, "SIGKILL");
	}
	for (const name of containers) {
		spawnSync("docker", ["rm", "--force", "--volumes", name], { stdio: "ignore" });
	}
	rmSync(temporary, { force: true, recursive: true });
};
for (const signal of ["SIGINT", "SIGTERM"]) {
	process.on(signal, () => {
		stop();
		process.exit(1);
	});
}

const run = (command, args, options) => {
	if (spawnSync(command, args, { cwd: root, stdio: "inherit", ...options }).status !== 0) {
		throw new Error(`Failed: ${command} ${args.join(" ")}`);
	}
};
const container = (name, port, image, args = []) => {
	const full = `sync-e2e-${name}-${process.pid}`;
	containers.push(full);
	run("docker", ["run", "--detach", "--name", full, "--publish", `127.0.0.1:${port.host}:${port.inside}`, image, ...args], {
		stdio: ["ignore", "ignore", "inherit"],
	});
	return full;
};
const until = async (label, ready) => {
	for (let attempt = 0; attempt < 90; attempt += 1) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one poll after another, until it is ready
			if (await ready()) {
				return;
			}
		} catch {
			// Not up yet.
		}
		await sleep(1000);
	}
	throw new Error(`Timed out waiting for ${label}`);
};
const answers = (url) => until(url, async () => (await fetch(url)).ok);

/** Signs up in the emulator and in IAM, and returns the session token. */
const session = async (emulator, iam) => {
	const post = async (url, body, headers = {}) => {
		const response = await fetch(url, {
			body: JSON.stringify(body),
			headers: { "content-type": "application/json", ...headers },
			method: "POST",
		});
		if (!response.ok) {
			throw new Error(`${new URL(url).pathname} answered ${response.status}`);
		}
		return response;
	};
	const api = `${emulator}/identitytoolkit.googleapis.com/v1`;
	const account = { email: "browser@example.com", password: "password-123", returnSecureToken: true };
	const { localId } = await (await post(`${api}/accounts:signUp?key=demo`, account)).json();
	await post(`${api}/accounts:update`, { emailVerified: true, localId }, { authorization: "Bearer owner" });
	const { idToken } = await (await post(`${api}/accounts:signInWithPassword?key=demo`, account)).json();
	const response = await post(`${iam}/auth/firebase-auth/sign-in-with-email`, { idToken });
	return response.headers.get("set-auth-token");
};

/** A page on another origin that creates a workspace and a todo, each with an idempotency key. */
const browserCreate = async ({ iam, origin, page, todo }) => {
	const token = await session(origin.emulator, iam);
	let result;
	const script = `
		const post = async (url, body) => {
			const response = await fetch(url, {
				body: JSON.stringify(body),
				headers: { authorization: "Bearer ${token}", "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
				method: "POST",
			});
			return { body: await response.json(), status: response.status };
		};
		const run = async () => {
			const workspace = await post("${iam}/workspaces", { name: "Browser" });
			const created = await post("${todo}/", { title: "Browser", workspaceId: workspace.body.id });
			return [workspace.status, created.status].join(" ");
		};
		run().catch((error) => error.name).then((text) => fetch("/result", { body: String(text), method: "POST" }));`;
	page.server.on("request", (request, response) => {
		if (request.url === "/result") {
			let body = "";
			request.on("data", (chunk) => {
				body += chunk;
			});
			request.on("end", () => {
				result = body;
				response.end();
			});
			return;
		}
		response.setHeader("content-type", "text/html");
		response.end(`<!doctype html><script>${script}</script>`);
	});
	start(chrome, ["--headless=new", "--no-first-run", `--user-data-dir=${join(temporary, "chrome")}`, origin.page], {
		stdio: "ignore",
	});
	await until("the browser's creates", () => result !== undefined);
	if (result !== "200 200") {
		throw new Error(`Creates from another origin: ${result}`);
	}
	console.log("Creates from another origin passed.");
};

const main = async () => {
	const [mongo, redis, auth, hub, logging, iamPort, todoPort] = await Promise.all(Array.from({ length: 7 }, freePort));
	const page = { server: createServer() };
	const pageOrigin = `http://127.0.0.1:${await listen(page.server)}`;

	const mongoName = container("mongo", { host: mongo, inside: 27_017 }, "mongo:8.0", ["--replSet", "rs0", "--bind_ip_all"]);
	container("redis", { host: redis, inside: 6379 }, "redis:8.10-alpine");
	const initiate =
		"try { rs.status().ok } catch (e) { rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: 'localhost:27017' }] }).ok }; db.hello().isWritablePrimary";
	await until("MongoDB", () =>
		spawnSync("docker", ["exec", mongoName, "mongosh", "--quiet", "--eval", initiate], { encoding: "utf8" }).stdout.includes("true")
	);

	const config = join(temporary, "firebase.json");
	writeFileSync(
		config,
		JSON.stringify({
			emulators: {
				auth: { host: "127.0.0.1", port: auth },
				hub: { host: "127.0.0.1", port: hub },
				logging: { host: "127.0.0.1", port: logging },
				ui: { enabled: false },
			},
		})
	);
	start("pnpm", ["dlx", "firebase-tools@16.0.1", "emulators:start", "--only", "auth", "--project", PROJECT, "--config", config], {
		cwd: temporary,
	});
	const emulator = `http://127.0.0.1:${auth}`;
	await answers(emulator);

	const nx = { env: { ...process.env, NX_DAEMON: "false" } };
	run("pnpm", ["nx", "run", "iam-service:build:firebase"], nx);
	run("pnpm", ["nx", "run", "todo-service:build"], nx);

	const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !OWN_SETTINGS.test(name)));
	const env = {
		...inherited,
		FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${auth}`,
		IAM_SERVICE_API_ADDRESS: `http://localhost:${iamPort}`,
		IAM_SERVICE_API_PORT: String(iamPort),
		IAM_SERVICE_AUTH_SECRET: "a-secret-for-the-sync-test-only-0000",
		IAM_SERVICE_BASE_URL: `http://localhost:${iamPort}`,
		IAM_SERVICE_FIREBASE_PROJECT_ID: PROJECT,
		IAM_SERVICE_TRUSTED_ORIGINS: pageOrigin,
		LOG_LEVEL: "error",
		MONGO_DB_NAME: "sync-e2e",
		MONGO_URI: `mongodb://127.0.0.1:${mongo}/?directConnection=true`,
		NODE_ENV: "development",
		OTEL_SDK_DISABLED: "true",
		TODO_SERVICE_API_ADDRESS: `http://localhost:${todoPort}`,
		TODO_SERVICE_API_PORT: String(todoPort),
		TODO_SERVICE_IAM_URL: `http://localhost:${iamPort}`,
		TODO_SERVICE_REDIS_URI: `redis://127.0.0.1:${redis}`,
		TODO_SERVICE_TRUSTED_ORIGINS: pageOrigin,
	};
	for (const name of ["iam-service", "todo-service"]) {
		const dist = join(root, "services", name, "dist");
		start("node", ["--require", join(dist, "instrument.js"), join(dist, "main.js")], { cwd: temporary, env });
	}
	const iam = `http://localhost:${iamPort}/api`;
	const todo = `http://localhost:${todoPort}/api`;
	await Promise.all([answers(`http://localhost:${iamPort}/`), answers(`http://localhost:${todoPort}/`)]);

	run(
		"flutter",
		[
			"test",
			"test_live/sync_live_test.dart",
			`--dart-define=AUTH_EMULATOR_URL=${emulator}`,
			`--dart-define=IAM_BASE_URL=${iam}`,
			`--dart-define=TODO_BASE_URL=${todo}`,
		],
		{ cwd: join(root, "apps/todo-mobile") }
	);
	await browserCreate({ iam, origin: { emulator, page: pageOrigin }, page, todo });
	page.server.close();
};

try {
	await main();
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
} finally {
	stop();
}
process.exit();

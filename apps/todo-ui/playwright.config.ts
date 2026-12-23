import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { IAM_URL, STORAGE_STATE, TODO_URL, UI_URL } from "./e2e/env";

// The root .env (gitignored) may hold E2E_PASSWORD. A missing file is fine: the variable can come from the shell.
try {
	// biome-ignore lint/correctness/noGlobalDirnameFilename: Playwright loads this package (no "type": "module") as CommonJS, where import.meta fails
	process.loadEnvFile(path.join(__dirname, "../../.env"));
} catch {
	// No root .env.
}

/**
 * End-to-end tests against real services: Mongo, Redis and Mailpit (`pnpm infra:up`), iam-service, todo-service and todo-ui. Running
 * servers are reused; missing ones are started. todo-service needs Redis for its cache and rate limiter, and its Redis user may
 * only touch keys under `todo-service:` (LOCAL_INFRA/redis/acl.d), so the specs also catch a key outside that prefix.
 * Creating a workspace and creating a todo are each limited to 30 per minute per IP, and the windows live in Mongo, so they
 * carry over between runs: keep the suite to a handful of workspaces, and wait a minute after a stress run. Traces, videos and the HTML report stay off because they record the values typed into
 * password fields. Retries stay at 0: IAM allows 5 sign-ups and 5 sign-ins per minute per IP.
 */
export default defineConfig({
	forbidOnly: true,
	globalSetup: "./e2e/global-setup.ts",
	globalTeardown: "./e2e/global-teardown.ts",
	projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
	reporter: "list",
	retries: 0,
	testDir: "e2e",
	// csp.spec.ts needs the production build (the dev server sends no policy); see its header comment.
	testIgnore: process.env.E2E_CSP ? [] : ["**/csp.spec.ts"],
	use: { baseURL: UI_URL, screenshot: "off", storageState: STORAGE_STATE, trace: "off", video: "off" },
	webServer: [
		{
			command: "pnpm nx serve iam-service",
			cwd: "../..",
			env: { IAM_SERVICE_DELETE_USER_RATE_LIMIT: "1000", IAM_SERVICE_SIGN_UP_RATE_LIMIT: "1000" },
			reuseExistingServer: true,
			timeout: 180_000,
			url: IAM_URL,
		},
		{
			command: "pnpm nx serve todo-service",
			cwd: "../..",
			reuseExistingServer: true,
			timeout: 180_000,
			url: TODO_URL,
		},
		{
			command: "pnpm nx dev todo-ui",
			cwd: "../..",
			// SIGTERM the whole tree: without it the Vite server outlives the run and the next run reuses a dying server.
			gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
			reuseExistingServer: true,
			timeout: 180_000,
			url: UI_URL,
		},
	],
});

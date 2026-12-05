import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { IAM_URL, STORAGE_STATE, UI_URL } from "./e2e/env";

// The root .env (gitignored) may hold E2E_PASSWORD. A missing file is fine: the variable can come from the shell.
try {
	// biome-ignore lint/correctness/noGlobalDirnameFilename: Playwright loads this package (no "type": "module") as CommonJS, where import.meta fails
	process.loadEnvFile(path.join(__dirname, "../../.env"));
} catch {
	// No root .env.
}

/**
 * End-to-end tests against real services: Mongo (`pnpm infra:up`), iam-service and todo-ui. Running servers are reused;
 * missing ones are started. Traces, videos and the HTML report stay off because they record the values typed into
 * password fields. Retries stay at 0: IAM allows 5 sign-ups and 5 sign-ins per minute per IP.
 */
export default defineConfig({
	forbidOnly: true,
	globalSetup: "./e2e/global-setup.ts",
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
			env: { IAM_SERVICE_SIGN_UP_RATE_LIMIT: "1000" },
			reuseExistingServer: true,
			timeout: 180_000,
			url: IAM_URL,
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

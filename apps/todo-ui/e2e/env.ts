import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { APIRequestContext } from "@playwright/test";
import { request } from "@playwright/test";

// The root .env (gitignored) holds this checkout's ports and may hold E2E_PASSWORD. A missing file is fine.
try {
	// biome-ignore lint/correctness/noGlobalDirnameFilename: Playwright loads this package (no "type": "module") as CommonJS, where import.meta fails
	process.loadEnvFile(path.join(__dirname, "../../../.env"));
} catch {
	// No root .env.
}

export const IAM_URL = process.env.VITE_IAM_SERVICE_URL ?? "http://localhost:33001";
export const TODO_URL = process.env.VITE_TODO_SERVICE_URL ?? "http://localhost:33002";
export const UI_URL = `http://localhost:${process.env.UI_PORT ?? 4200}`;

/** Session cookies of the run's throwaway user. Gitignored: they are live credentials until the session expires. */
// biome-ignore lint/correctness/noGlobalDirnameFilename: Playwright loads this package (no "type": "module") as CommonJS, where import.meta fails
export const STORAGE_STATE = path.join(__dirname, ".auth/user.json");

/**
 * One file per account that `signUp` created, each holding that account's session cookies, so global-teardown can delete the
 * account and what it made. Gitignored with the rest of `.auth/`: the cookies are live credentials until they are deleted.
 */
// biome-ignore lint/correctness/noGlobalDirnameFilename: Playwright loads this package (no "type": "module") as CommonJS, where import.meta fails
export const CREATED_ACCOUNTS_DIR = path.join(__dirname, ".auth/created");

/** Set by global-setup for the test workers. An email only, never the password. */
export const USER_EMAIL_ENV = "E2E_USER_EMAIL";

const PASSWORD_MIN_LENGTH = 8;
const HTTP_TOO_MANY_REQUESTS = 429;

/** The test password, from the environment only. The message names the variable and never echoes its value. */
export const e2ePassword = (): string => {
	const password = process.env.E2E_PASSWORD ?? "";
	if (password.length < PASSWORD_MIN_LENGTH) {
		throw new Error(
			`E2E_PASSWORD is missing or shorter than ${PASSWORD_MIN_LENGTH} characters. Set it in the shell or the root .env (gitignored).`
		);
	}
	return password;
};

/** A fresh address per user, so every run (and every spec that needs its own user) starts from an empty account. */
export const throwawayEmail = () => `e2e-${Date.now()}-${randomUUID().slice(0, 8)}@example.com`;

/** A Node-side request context, for global-setup (a spec uses `page.context().request`, which shares the page's cookies). */
export const createIamRequest = () => request.newContext();

/**
 * Signs up a throwaway user. Better Auth signs them in on sign-up, so `api` then holds the session cookie. The request
 * sends the todo-ui origin, which IAM trusts: Better Auth checks the Origin of a cookie-carrying request, and Node-side
 * requests have no `Sec-Fetch-*` headers. Errors report the status and Better Auth's error code only, never the body.
 */
export const signUp = async ({ api, email, password }: { api: APIRequestContext; email: string; password: string }) => {
	const response = await api
		.post(`${IAM_URL}/api/auth/sign-up/email`, { data: { email, name: "E2E User", password }, headers: { origin: UI_URL } })
		.catch(() => {
			throw new Error(`Could not reach iam-service at ${IAM_URL}. Start Mongo (pnpm infra:up) and iam-service first.`);
		});
	if (response.ok()) {
		// Better Auth signed the account in, so `api` holds its session; keep it for the cleanup after the run.
		mkdirSync(CREATED_ACCOUNTS_DIR, { recursive: true });
		writeFileSync(path.join(CREATED_ACCOUNTS_DIR, `${randomUUID()}.json`), JSON.stringify(await api.storageState()));
		return;
	}
	if (response.status() === HTTP_TOO_MANY_REQUESTS) {
		throw new Error("IAM rate limit hit (IAM_SERVICE_SIGN_UP_RATE_LIMIT). Wait a minute and run the e2e again.");
	}
	const body = (await response.json().catch(() => ({}))) as { code?: unknown };
	throw new Error(`Sign-up failed with HTTP ${response.status()} (${String(body.code ?? "no code")}).`);
};

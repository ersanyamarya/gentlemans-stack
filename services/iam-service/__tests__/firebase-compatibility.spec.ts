import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startSignIn } from "../src/lib/sign-in/firebase";
import { startApp } from "./support/start-app";

const BASE_URL = "http://localhost:33001";
const ORIGIN = "http://localhost:4200";
const logger = { error: () => undefined, info: () => undefined, warn: () => undefined };

let app: Awaited<ReturnType<typeof startApp>>;
let signIn: Awaited<ReturnType<typeof startSignIn>>;

beforeAll(async () => {
	signIn = await startSignIn({
		appName: "test-app",
		baseURL: BASE_URL,
		config: { accountRestoreDays: 30, emulatorHost: undefined, projectId: "demo-unit", usesEmulator: true },
		logger: logger as never,
		rateLimiter: { check: () => Promise.resolve({ allowed: true }) } as never,
	});
	app = await startApp({ baseURL: BASE_URL, signIn, trustedOrigins: [ORIGIN] });
}, 120_000);

afterAll(async () => {
	await signIn.stop();
	await app.close();
});

const status = async (path: string) => {
	const response = await app.fetch(
		new Request(`${BASE_URL}/api/auth${path}`, {
			body: "{}",
			headers: { "content-type": "application/json", origin: ORIGIN },
			method: "POST",
		})
	);
	return response.status;
};

describe("Firebase sign-in as 1.4.0 had it", () => {
	it.each(["/firebase-auth/sign-in-with-email", "/firebase-auth/sign-in-with-google"])("answers %s", async (path) => {
		expect(await status(path)).not.toBe(404);
	});

	// Firebase owns the password and the address, so each of these would be a second way in.
	it.each([
		"/account-info",
		"/admin/set-user-password",
		"/change-email",
		"/change-password",
		"/delete-user",
		"/delete-user/callback",
		"/get-access-token",
		"/link-social",
		"/refresh-token",
		"/request-password-reset",
		"/reset-password",
		"/send-verification-email",
		"/sign-in/email",
		"/sign-in/social",
		"/sign-up/email",
		"/unlink-account",
		"/verify-email",
		"/verify-password",
	])("keeps %s closed", async (path) => {
		expect(await status(path)).toBe(404);
	});
});

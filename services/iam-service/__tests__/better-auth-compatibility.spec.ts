import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startSignIn } from "../src/lib/sign-in/better-auth";
import { startApp } from "./support/start-app";

const BASE_URL = "http://localhost:33001";
const logger = { error: () => undefined, info: () => undefined, warn: () => undefined };

let app: Awaited<ReturnType<typeof startApp>>;
let signIn: Awaited<ReturnType<typeof startSignIn>>;

beforeAll(async () => {
	signIn = await startSignIn({
		appName: "test-app",
		baseURL: BASE_URL,
		// Mail off, so no mail server or queue is needed.
		config: {
			accountRestoreDays: 0,
			deleteUserRateLimit: 3,
			email: {
				enabled: false,
				from: "no-reply@example.com",
				smtpHost: "localhost",
				smtpPort: 1025,
				smtpSecure: false,
				webAppUrl: "http://localhost:4200",
			},
			redisUri: undefined,
			signUpRateLimit: 5,
		},
		logger: logger as never,
		rateLimiter: { check: () => Promise.resolve({ allowed: true }) } as never,
	});
	app = await startApp({ baseURL: BASE_URL, signIn, trustedOrigins: ["http://localhost:4200"] });
}, 120_000);

afterAll(async () => {
	await signIn.stop();
	await app.close();
});

describe("Better Auth sign-in as 1.4.0 had it", () => {
	it("keeps its tables", async () => {
		const { tables } = await app.auth.$context;

		expect(Object.keys(tables).sort()).toEqual(["account", "passkey", "rateLimit", "session", "twoFactor", "user", "verification"]);
	});

	it.each([
		["GET", "/passkey/generate-authenticate-options"],
		["POST", "/passkey/verify-authentication"],
		["POST", "/request-password-reset"],
		["POST", "/reset-password"],
		["POST", "/sign-in/email"],
		["POST", "/sign-up/email"],
		["POST", "/two-factor/verify-totp"],
	])("answers %s /api/auth%s", async (method, path) => {
		const response = await app.fetch(
			new Request(`${BASE_URL}/api/auth${path}`, {
				body: method === "POST" ? "{}" : undefined,
				headers: { "content-type": "application/json", origin: "http://localhost:4200" },
				method,
			})
		);

		expect(response.status).not.toBe(404);
	});

	it.each(["start", "exchange"])("has no browser handoff (%s) without a return address", async (step) => {
		const response = await app.fetch(
			new Request(`${BASE_URL}/api/auth/browser-handoff/${step}`, { method: step === "start" ? "GET" : "POST" })
		);

		expect(response.status).toBe(404);
	});
});

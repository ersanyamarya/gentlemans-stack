import { MongoClient } from "mongodb";
import { describe, expect, it } from "vitest";
import { createIamAuth } from "../src/lib/auth";
import type { CreateBetterAuthSignInParams } from "../src/lib/sign-in/better-auth/method";
import { createBetterAuthSignIn } from "../src/lib/sign-in/better-auth/method";

// The client never connects: building the instance only reads the options.
const client = new MongoClient("mongodb://localhost:27017");

const build = (extra: Partial<CreateBetterAuthSignInParams> = {}) =>
	createIamAuth({
		appName: "test-app",
		baseURL: "http://localhost:33001",
		client,
		cookieCacheSeconds: 60,
		db: client.db("auth-options-test"),
		logger: { info: () => undefined },
		secret: "test-secret-test-secret-test-secret-1234",
		sessionExpiresDays: 7,
		signIn: createBetterAuthSignIn({
			appName: "test-app",
			baseURL: "http://localhost:33001",
			mailer: { send: () => undefined },
			...extra,
		}),
		trustedOrigins: ["http://localhost:4200"],
	});

const credentials = { clientId: "id", clientSecret: "secret" };

describe("createIamAuth account options", () => {
	it("turns on delete-user and change-email, and keeps social providers off without credentials", () => {
		const { options } = build();

		expect(options.user?.deleteUser?.enabled).toBe(true);
		expect(options.user?.changeEmail?.enabled).toBe(true);
		expect(options.socialProviders).toEqual({});
	});

	it("enables only the social providers that have credentials", () => {
		expect(Object.keys(build({ socialProviders: { github: credentials } }).options.socialProviders ?? {})).toEqual(["github"]);
		expect(
			Object.keys(build({ socialProviders: { discord: credentials, github: credentials } }).options.socialProviders ?? {}).sort()
		).toEqual(["discord", "github"]);
		expect(Object.keys(build({ socialProviders: { discord: credentials } }).options.socialProviders ?? {})).toEqual(["discord"]);
	});

	it("registers the two-factor and passkey plugins, with an explicit passkey relying party", () => {
		const ids = (build({ passkeyRpId: "example.com" }).options.plugins ?? []).map((plugin) => plugin.id);

		expect(ids).toContain("two-factor");
		expect(ids).toContain("passkey");
	});
});

describe("createBetterAuthSignIn sign-in paths", () => {
	it("counts every way Better Auth starts a session as a sign-in for the audit feed", () => {
		expect(
			createBetterAuthSignIn({ appName: "test-app", baseURL: "http://localhost:33001", mailer: { send: () => undefined } })
				.signInPaths
		).toEqual([
			"/callback/:id",
			"/passkey/verify-authentication",
			"/sign-in/email",
			"/sign-in/social",
			"/two-factor/verify-backup-code",
			"/two-factor/verify-otp",
			"/two-factor/verify-totp",
		]);
	});
});

describe("createIamAuth mail options", () => {
	it("sends verification on sign-up without requiring it, and ends other sessions on a password reset", () => {
		const { options } = build();

		expect(options.emailVerification?.sendOnSignUp).toBe(true);
		expect(options.emailAndPassword).not.toHaveProperty("requireEmailVerification");
		expect(options.emailAndPassword?.revokeSessionsOnPasswordReset).toBe(true);
	});
});

describe("createBetterAuthSignIn", () => {
	const method = (extra: Partial<CreateBetterAuthSignInParams> = {}) =>
		createBetterAuthSignIn({
			appName: "test-app",
			baseURL: "http://auth.example.com:33001",
			mailer: { send: () => undefined },
			...extra,
		});
	const pluginOptions = (extra: Partial<CreateBetterAuthSignInParams> = {}) =>
		method(extra).plugins.map((plugin) => (plugin as { options?: unknown }).options);

	it("turns on password sign-in and account linking", () => {
		const { options } = method();

		expect(options.account).toEqual({ accountLinking: { enabled: true } });
		expect(options.emailAndPassword.enabled).toBe(true);
	});

	it("limits each of its endpoints per minute", () => {
		expect(method().rateLimits).toEqual({
			"/change-password": { max: 5, window: 60 },
			"/delete-user": { max: 3, window: 60 },
			"/request-password-reset": { max: 3, window: 60 },
			"/reset-password": { max: 3, window: 60 },
			"/sign-in/email": { max: 5, window: 60 },
			"/sign-up/email": { max: 5, window: 60 },
			"/two-factor/verify-totp": { max: 5, window: 60 },
		});
	});

	it("names passkeys and two-factor after the app, on the auth host unless told otherwise", () => {
		expect(pluginOptions()).toEqual([
			expect.objectContaining({ rpID: "auth.example.com", rpName: "test-app" }),
			expect.objectContaining({ issuer: "test-app" }),
		]);
		expect(pluginOptions({ passkeyRpId: "example.com" })[0]).toMatchObject({ rpID: "example.com" });
	});
});

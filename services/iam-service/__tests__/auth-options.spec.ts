import { MongoClient } from "mongodb";
import { describe, expect, it } from "vitest";
import type { CreateIamAuthParams } from "../src/lib/auth";
import { createIamAuth } from "../src/lib/auth";

// The client never connects: building the instance only reads the options.
const client = new MongoClient("mongodb://localhost:27017");

const build = (extra: Partial<CreateIamAuthParams> = {}) =>
	createIamAuth({
		appName: "test-app",
		baseURL: "http://localhost:33001",
		client,
		cookieCacheSeconds: 60,
		db: client.db("auth-options-test"),
		logger: { info: () => undefined },
		mailer: { send: () => undefined },
		secret: "test-secret-test-secret-test-secret-1234",
		sessionExpiresDays: 7,
		trustedOrigins: ["http://localhost:4200"],
		...extra,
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

describe("createIamAuth mail options", () => {
	it("sends verification on sign-up without requiring it, and ends other sessions on a password reset", () => {
		const { options } = build();

		expect(options.emailVerification?.sendOnSignUp).toBe(true);
		expect(options.emailAndPassword).not.toHaveProperty("requireEmailVerification");
		expect(options.emailAndPassword?.revokeSessionsOnPasswordReset).toBe(true);
	});
});

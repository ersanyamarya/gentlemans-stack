import { generateKeyPairSync } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadIamServiceConfig } from "../src/lib/config";
import { loadSignInConfig } from "../src/lib/sign-in/better-auth";

// Only the shared half of the config: the Better Auth half is loaded from its folder below.
vi.mock("../src/lib/sign-in", () => ({ loadSignInConfig: (options: unknown) => options }));

const baseEnv = {
	IAM_SERVICE_API_ADDRESS: "http://localhost:33001",
	IAM_SERVICE_AUTH_SECRET: "a-test-secret-of-at-least-32-characters",
	IAM_SERVICE_REDIS_URI: "redis://localhost:6379",
	MONGO_URI: "mongodb://localhost:27017",
	NODE_ENV: "test",
};

const load = (env: Record<string, string> = {}) => {
	for (const [key, value] of Object.entries({ ...baseEnv, ...env })) {
		vi.stubEnv(key, value);
	}
	const config = loadIamServiceConfig();
	return { ...config, signIn: loadSignInConfig({ nodeEnv: config.nodeEnv }) };
};

describe("Better Auth sign-in settings", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it("points at the local mail catcher by default", () => {
		expect(load().signIn.email).toEqual({
			enabled: true,
			from: "Gentleman's Stack <no-reply@localhost>",
			smtpHost: "localhost",
			smtpPort: 1025,
			smtpSecure: false,
			webAppUrl: "http://localhost:4200",
		});
	});

	it("uses TLS from the start on port 465 only", () => {
		expect(load({ IAM_SERVICE_SMTP_PORT: "465" }).signIn.email.smtpSecure).toBe(true);
		expect(load({ IAM_SERVICE_SMTP_PORT: "587" }).signIn.email.smtpSecure).toBe(false);
	});

	it("drops a trailing slash from the web app URL", () => {
		expect(load({ IAM_SERVICE_WEB_APP_URL: "https://app.example.com/" }).signIn.email.webAppUrl).toBe("https://app.example.com");
	});

	it.each(["IAM_SERVICE_SMTP_USER", "IAM_SERVICE_SMTP_PASSWORD"])("refuses %s without the other half", (key) => {
		expect(() => load({ [key]: "value" })).toThrow("must be set together");
	});

	it("accepts a user and password together", () => {
		const { email } = load({ IAM_SERVICE_SMTP_PASSWORD: "secret", IAM_SERVICE_SMTP_USER: "mailer" }).signIn;

		expect(email).toMatchObject({ smtpPassword: "secret", smtpUser: "mailer" });
	});

	it("needs Redis only while mail is on", () => {
		expect(load().signIn.redisUri).toBe("redis://localhost:6379");
		expect(load({ IAM_SERVICE_EMAIL_ENABLED: "false" })).toMatchObject({
			signIn: { email: { enabled: false }, redisUri: undefined },
		});
		expect(load({ IAM_SERVICE_EMAIL_ENABLED: "false", IAM_SERVICE_REDIS_URI: "" }).signIn.redisUri).toBeUndefined();
		expect(() => load({ IAM_SERVICE_EMAIL_ENABLED: "true", IAM_SERVICE_REDIS_URI: "" })).toThrow(
			"IAM_SERVICE_REDIS_URI is required"
		);
	});

	it("refuses to run without mail in production", () => {
		const production = { IAM_SERVICE_BASE_URL: "https://auth.example.com", NODE_ENV: "production" };

		expect(() => load({ ...production, IAM_SERVICE_EMAIL_ENABLED: "false" })).toThrow("must not be false in production");
	});

	it("requires an https web app URL in production", () => {
		const production = { IAM_SERVICE_BASE_URL: "https://auth.example.com", NODE_ENV: "production" };

		expect(() => load(production)).toThrow("IAM_SERVICE_WEB_APP_URL must be an https URL");
		expect(load({ ...production, IAM_SERVICE_WEB_APP_URL: "https://app.example.com" }).signIn.email.webAppUrl).toBe(
			"https://app.example.com"
		);
	});

	const production = {
		IAM_SERVICE_BASE_URL: "https://auth.example.com",
		IAM_SERVICE_WEB_APP_URL: "https://app.example.com",
		NODE_ENV: "production",
	};

	it.each([
		["IAM_SERVICE_SIGN_UP_RATE_LIMIT", "6"],
		["IAM_SERVICE_DELETE_USER_RATE_LIMIT", "4"],
	])("refuses %s=%s in production, and allows it for the e2e run", (name, value) => {
		expect(() => load({ ...production, [name]: value })).toThrow(`${name} must be at most`);
		expect(() => load({ [name]: value })).not.toThrow();
	});

	it("accepts the default limits in production", () => {
		const { signIn } = load({
			...production,
			IAM_SERVICE_DELETE_USER_RATE_LIMIT: "3",
			IAM_SERVICE_SIGN_UP_RATE_LIMIT: "5",
		});

		expect(signIn).toMatchObject({ deleteUserRateLimit: 3, signUpRateLimit: 5 });
	});

	it.each(["IAM_SERVICE_SIGN_UP_RATE_LIMIT", "IAM_SERVICE_DELETE_USER_RATE_LIMIT"])("refuses %s=0", (name) => {
		expect(() => load({ [name]: "0" })).toThrow();
	});

	const applePrivateKey = generateKeyPairSync("ec", { namedCurve: "P-256" })
		.privateKey.export({ format: "pem", type: "pkcs8" })
		.toString()
		.trim();
	const apple = {
		IAM_SERVICE_APPLE_CLIENT_IDS: "com.example.web, com.example.app",
		IAM_SERVICE_APPLE_KEY_ID: "KEY1234567",
		IAM_SERVICE_APPLE_PRIVATE_KEY: applePrivateKey,
		IAM_SERVICE_APPLE_TEAM_ID: "TEAM123456",
	};
	const google = { IAM_SERVICE_GOOGLE_CLIENT_IDS: "web,ios,android", IAM_SERVICE_GOOGLE_CLIENT_SECRET: "secret" };

	it("reads a list of client ids for Google and Apple", () => {
		expect(load({ ...apple, ...google }).signIn).toMatchObject({
			appleClientIds: ["com.example.web", "com.example.app"],
			appleKeyId: "KEY1234567",
			applePrivateKey,
			appleTeamId: "TEAM123456",
			googleClientIds: ["web", "ios", "android"],
			googleClientSecret: "secret",
		});
	});

	it.each([...Object.keys(apple), ...Object.keys(google)])("refuses a provider without %s", (name) => {
		const settings = name in apple ? apple : google;

		expect(() => load({ ...settings, [name]: "" })).toThrow(`${Object.keys(settings).join(", ")} must be set together`);
	});

	it("takes empty settings as a provider that is off", () => {
		const empty = Object.fromEntries(Object.keys({ ...apple, ...google }).map((name) => [name, ""]));

		expect(() => load({ ...empty, IAM_SERVICE_APP_RETURN_ADDRESSES: "" })).not.toThrow();
	});

	it("takes Apple's key on one line", () => {
		const oneLine = applePrivateKey.replaceAll("\n", "\\n");

		expect(load({ ...apple, IAM_SERVICE_APPLE_PRIVATE_KEY: oneLine }).signIn.applePrivateKey).toBe(applePrivateKey);
	});

	it.each([
		["text that is no key", "not-a-key"],
		[
			"a key of another kind",
			generateKeyPairSync("ec", { namedCurve: "P-384" }).privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
		],
	])("refuses %s as Apple's key without repeating it", (_name, key) => {
		const attempt = () => load({ ...apple, IAM_SERVICE_APPLE_PRIVATE_KEY: key });

		expect(attempt).toThrow("It must be the whole text of Apple's .p8 key file");
		expect(attempt).not.toThrow(key.trim());
	});

	it("reads the exact addresses a browser may return to", () => {
		const addresses = "com.example.app:/sign-in, https://app.example.com/";

		expect(load().signIn.returnAddresses).toBeUndefined();
		expect(load({ IAM_SERVICE_APP_RETURN_ADDRESSES: addresses }).signIn.returnAddresses).toEqual([
			"com.example.app:/sign-in",
			"https://app.example.com/",
		]);
		expect(() => load({ IAM_SERVICE_APP_RETURN_ADDRESSES: `${addresses},javascript:alert(1)` })).toThrow("full address");
	});

	it("refuses an http return address in production only", () => {
		const settings = { IAM_SERVICE_APP_RETURN_ADDRESSES: "https://app.example.com/,http://localhost:8080/" };

		expect(() => load(settings)).not.toThrow();
		expect(() => load({ ...production, ...settings })).toThrow("must not hold an http address in production");
		expect(() => load({ ...production, IAM_SERVICE_APP_RETURN_ADDRESSES: "https://app.example.com/" })).not.toThrow();
	});
});

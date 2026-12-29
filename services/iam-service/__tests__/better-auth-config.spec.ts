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
});

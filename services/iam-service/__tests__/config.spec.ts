import { afterEach, describe, expect, it, vi } from "vitest";
import { loadIamServiceConfig } from "../src/lib/config";

// The active method, whichever that is. Each one tests its own settings in its own spec.
vi.mock("../src/lib/sign-in", () => ({ loadSignInConfig: (options: unknown) => options }));

const baseEnv = {
	IAM_SERVICE_API_ADDRESS: "http://localhost:33001",
	IAM_SERVICE_AUTH_SECRET: "a-test-secret-of-at-least-32-characters",
	IAM_SERVICE_REDIS_URI: "redis://localhost:6379",
	MONGO_URI: "mongodb://localhost:27017",
	NODE_ENV: "test",
};

describe("loadIamServiceConfig", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	// The checks a method makes only in production, such as refusing the Firebase emulator, depend on this.
	it.each(["development", "production", "test"])("tells the sign-in method that NODE_ENV is %s", (nodeEnv) => {
		for (const [key, value] of Object.entries({
			...baseEnv,
			IAM_SERVICE_BASE_URL: "https://auth.example.com",
			NODE_ENV: nodeEnv,
		})) {
			vi.stubEnv(key, value);
		}

		expect(loadIamServiceConfig().signIn).toEqual({ nodeEnv });
	});

	const load = (env: Record<string, string | undefined>) => {
		for (const [key, value] of Object.entries({ ...baseEnv, ...env })) {
			vi.stubEnv(key, value);
		}
		return loadIamServiceConfig();
	};

	it("treats a missing NODE_ENV as production", () => {
		expect(() => load({ IAM_SERVICE_BASE_URL: "http://auth.example.com", NODE_ENV: undefined })).toThrow("https URL");
		expect(load({ IAM_SERVICE_BASE_URL: "https://auth.example.com", NODE_ENV: undefined }).nodeEnv).toBe("production");
	});

	it.each(["BETTER_AUTH_SECRETS", "BETTER_AUTH_TRUSTED_ORIGINS"])("refuses to start with %s set, without repeating it", (name) => {
		expect(() => load({ [name]: "1:a-value-that-must-not-be-printed" })).toThrow(
			new Error(`${name} must not be set: it overrides the IAM_SERVICE_ settings`)
		);
	});

	it.each([
		"https://*.example.com",
		"https://app?.example.com",
		"https://app.example.com/",
		"https://app.example.com/path",
		"ftp://app.example.com",
		"app.example.com",
	])("refuses the trusted origin %s", (origin) => {
		expect(() => load({ IAM_SERVICE_TRUSTED_ORIGINS: origin })).toThrow("Trusted origins must be exact");
	});

	it("keeps idempotency keys for 30 days, and refuses to start with less", () => {
		expect(load({}).idempotencyTtlMs).toBe(30 * 86_400_000);
		expect(load({ IAM_SERVICE_IDEMPOTENCY_TTL_MS: "5184000000" }).idempotencyTtlMs).toBe(60 * 86_400_000);
		expect(() => load({ IAM_SERVICE_IDEMPOTENCY_TTL_MS: "2591999999" })).toThrow();
	});

	it("accepts exact http and https origins", () => {
		const { auth } = load({ IAM_SERVICE_TRUSTED_ORIGINS: "http://localhost:4200, https://app.example.com" });

		expect(auth.trustedOrigins).toEqual(["http://localhost:4200", "https://app.example.com"]);
	});

	it.each([
		["IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS", "0"],
		["IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS", "301"],
		["IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS", "1.5"],
		["IAM_SERVICE_SESSION_EXPIRES_DAYS", "0"],
		["IAM_SERVICE_SESSION_EXPIRES_DAYS", "366"],
		["IAM_SERVICE_SESSION_EXPIRES_DAYS", "1.5"],
	])("refuses %s=%s", (name, value) => {
		expect(() => load({ [name]: value })).toThrow();
	});

	it("accepts the longest cookie cache and session", () => {
		const { auth } = load({ IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS: "300", IAM_SERVICE_SESSION_EXPIRES_DAYS: "365" });

		expect(auth).toMatchObject({ cookieCacheSeconds: 300, sessionExpiresDays: 365 });
	});
});

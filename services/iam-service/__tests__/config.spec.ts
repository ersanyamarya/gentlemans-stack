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
});

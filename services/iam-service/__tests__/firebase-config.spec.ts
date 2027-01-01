import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSignInConfig } from "../src/lib/sign-in/firebase";

const PROJECT = { IAM_SERVICE_FIREBASE_PROJECT_ID: "demo-test" };

const load = (nodeEnv: "development" | "production" | "test", env: Record<string, string | undefined> = PROJECT) => {
	vi.stubEnv("FIREBASE_AUTH_EMULATOR_HOST", undefined);
	vi.stubEnv("IAM_SERVICE_FIREBASE_PROJECT_ID", undefined);
	for (const [key, value] of Object.entries(env)) {
		vi.stubEnv(key, value);
	}
	return loadSignInConfig({ nodeEnv });
};

describe("loadSignInConfig for Firebase", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it("reads the project id", () => {
		expect(load("production")).toEqual({ accountRestoreDays: 30, projectId: "demo-test", usesEmulator: false });
	});

	it("takes a shorter restore period, or none, but not a longer one", () => {
		const days = (value: string) => load("production", { ...PROJECT, IAM_SERVICE_ACCOUNT_RESTORE_DAYS: value }).accountRestoreDays;
		expect(days("0")).toBe(0);
		expect(days("7")).toBe(7);
		expect(() => days("31")).toThrow("IAM_SERVICE_ACCOUNT_RESTORE_DAYS");
	});

	it.each([undefined, ""])("refuses to start with the project id %j", (value) => {
		expect(() => load("development", { IAM_SERVICE_FIREBASE_PROJECT_ID: value })).toThrow("IAM_SERVICE_FIREBASE_PROJECT_ID");
	});

	// A blank value still switches firebase-admin to the emulator, so it counts.
	it.each(["127.0.0.1:9099", " "])("refuses to start in production with the emulator host %j", (host) => {
		expect(() => load("production", { ...PROJECT, FIREBASE_AUTH_EMULATOR_HOST: host })).toThrow(
			"FIREBASE_AUTH_EMULATOR_HOST must not be set in production"
		);
	});

	it.each(["development", "test"] as const)("allows the emulator in %s", (nodeEnv) => {
		expect(load(nodeEnv, { ...PROJECT, FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" }).usesEmulator).toBe(true);
	});

	it("starts in production with an empty emulator host, which firebase-admin ignores", () => {
		expect(load("production", { ...PROJECT, FIREBASE_AUTH_EMULATOR_HOST: "" }).usesEmulator).toBe(false);
	});
});

import { describe, expect, it } from "vitest";
import { readSiteConfig } from "./site-config";

describe("readSiteConfig", () => {
	it("turns the account pages off without an API key", () => {
		expect(readSiteConfig({ VITE_FIREBASE_API_KEY: " ", VITE_IAM_URL: "https://iam.example.com" })).toEqual({});
	});

	it("reads the addresses without a slash at the end", () => {
		const config = readSiteConfig({
			VITE_APP_STORE_URL: "https://apps.apple.com/app/x",
			VITE_FIREBASE_API_KEY: "key",
			VITE_FIREBASE_AUTH_DOMAIN: "p.firebaseapp.com",
			VITE_FIREBASE_AUTH_EMULATOR_URL: "http://127.0.0.1:9099/",
			VITE_IAM_URL: "https://iam.example.com/",
			VITE_SUPPORT_EMAIL: "help@example.com",
		});

		expect(config.account).toEqual({
			apiKey: "key",
			authDomain: "p.firebaseapp.com",
			emulatorUrl: "http://127.0.0.1:9099",
			iamUrl: "https://iam.example.com",
		});
		expect(config).toMatchObject({ appStoreUrl: "https://apps.apple.com/app/x", supportEmail: "help@example.com" });
		expect(config.playStoreUrl).toBeUndefined();
	});

	it("talks to the local iam-service by default", () => {
		expect(readSiteConfig({ VITE_FIREBASE_API_KEY: "key" }).account?.iamUrl).toBe("http://localhost:33001");
	});
});

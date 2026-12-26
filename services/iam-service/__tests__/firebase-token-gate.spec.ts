import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFirebaseTokenGate } from "../src/lib/sign-in/firebase/token-gate";

const verifyIdToken = vi.fn();
const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
const gate = createFirebaseTokenGate({ firebaseAuth: { verifyIdToken }, logger });

const decoded = (provider: string, claims: Record<string, unknown> = {}) => ({
	email: "ada@example.com",
	email_verified: true,
	firebase: { identities: {}, sign_in_provider: provider },
	uid: "uid-1",
	...claims,
});

beforeEach(() => {
	vi.resetAllMocks();
});

describe("createFirebaseTokenGate", () => {
	it.each(["apple.com", "google.com", "password"])("passes a verified %s token on", async (provider) => {
		const token = decoded(provider);
		verifyIdToken.mockResolvedValue(token);

		expect(await gate.verifyIdToken("id-token")).toBe(token);
		expect(logger.warn).not.toHaveBeenCalled();
	});

	it("checks revocation even when the caller turns it off", async () => {
		verifyIdToken.mockResolvedValue(decoded("password"));

		await gate.verifyIdToken("id-token", false);

		expect(verifyIdToken).toHaveBeenCalledWith("id-token", true);
	});

	it.each([
		["a phone token", decoded("phone", { phone_number: "+15555550100" }), "provider_not_allowed"],
		["an anonymous token", decoded("anonymous"), "provider_not_allowed"],
		["a custom token", decoded("custom"), "provider_not_allowed"],
		["a GitHub token", decoded("github.com"), "provider_not_allowed"],
		["a Game Center token", decoded("gc.apple.com"), "provider_not_allowed"],
		["a SAML token", decoded("saml.google.com"), "provider_not_allowed"],
		["a token without a firebase claim", decoded("password", { firebase: undefined }), "provider_not_allowed"],
		["a token without an email", decoded("password", { email: undefined }), "email_missing"],
		["a token with an empty email", decoded("password", { email: "" }), "email_missing"],
		["an unverified email", decoded("password", { email_verified: false }), "email_unverified"],
		["a token that does not say", decoded("google.com", { email_verified: undefined }), "email_unverified"],
		["a truthy string for verified", decoded("password", { email_verified: "false" }), "email_unverified"],
	])("refuses %s", async (_name, token, reason) => {
		verifyIdToken.mockResolvedValue(token);

		await expect(gate.verifyIdToken("id-token")).rejects.toThrow("Firebase token refused");
		expect(logger.warn).toHaveBeenCalledExactlyOnceWith({ message: "Firebase sign-in refused", reason });
	});

	it.each([
		["auth/argument-error", "warn", "Firebase sign-in refused"],
		["auth/id-token-expired", "warn", "Firebase sign-in refused"],
		["auth/id-token-revoked", "warn", "Firebase sign-in refused"],
		["auth/user-disabled", "warn", "Firebase sign-in refused"],
		["auth/user-not-found", "warn", "Firebase sign-in refused"],
		["app/invalid-credential", "error", "Firebase could not check a sign-in token"],
	] as const)("turns %s into a plain error and logs only its code", async (code, level, message) => {
		verifyIdToken.mockRejectedValue(Object.assign(new Error("secret id-token detail"), { code }));

		const error = await gate.verifyIdToken("id-token").catch((caught: unknown) => caught);

		expect(error).toEqual(new Error("Firebase token refused"));
		expect((error as Error).cause).toBeUndefined();
		expect(logger[level]).toHaveBeenCalledExactlyOnceWith({ code, message });
		expect(logger[level === "warn" ? "error" : "warn"]).not.toHaveBeenCalled();
	});

	it.each([undefined, null, new Error("no code"), { code: 7 }])("logs an unknown code for %j", async (thrown) => {
		verifyIdToken.mockRejectedValue(thrown);

		await expect(gate.verifyIdToken("id-token")).rejects.toThrow("Firebase token refused");
		expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ code: "unknown" }));
	});
});

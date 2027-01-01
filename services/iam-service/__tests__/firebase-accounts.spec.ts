import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFirebaseAccounts } from "../src/lib/sign-in/firebase/accounts";
import type { AccountContext } from "../src/lib/sign-in/types";

const context = {
	internalAdapter: {
		findAccounts: async () => [
			{ accountId: "uid-1", providerId: "firebase" },
			{ accountId: "other", providerId: "credential" },
		],
	},
} as unknown as AccountContext;
const user = { context, userId: "1" };
const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
const firebaseAuth = { deleteUser: vi.fn(), getUser: vi.fn(), revokeRefreshTokens: vi.fn(), verifyIdToken: vi.fn() };
const fetch = vi.fn<typeof globalThis.fetch>();
const create = (deps: Partial<Parameters<typeof createFirebaseAccounts>[0]> = {}) =>
	createFirebaseAccounts({ apiKey: "the-key", fetch, firebaseAuth, logger, ...deps });
const firebaseError = (code: string) => Object.assign(new Error("holds token claims"), { code });
const seconds = (ago: number) => Math.floor(Date.now() / 1000) - ago;
const appleToken = { type: "authorization_code", value: "a-code" } as const;

beforeEach(() => {
	vi.resetAllMocks();
	firebaseAuth.getUser.mockResolvedValue({ providerData: [{ providerId: "apple.com" }] });
	firebaseAuth.verifyIdToken.mockResolvedValue({ auth_time: seconds(10), uid: "uid-1" });
	fetch.mockResolvedValue(new Response("{}"));
});

describe("a fresh Firebase sign-in", () => {
	const isFresh = (idToken?: string) => create().isFreshSignIn({ ...user, idToken, signedInAt: new Date() });

	it("goes by when the person signed in, not by the age of the token or the session", async () => {
		expect(await isFresh("token")).toBe(true);
		expect(firebaseAuth.verifyIdToken).toHaveBeenCalledWith("token", true);
		firebaseAuth.verifyIdToken.mockResolvedValue({ auth_time: seconds(301), iat: seconds(1), uid: "uid-1" });
		expect(await isFresh("token")).toBe(false);
	});

	it("needs a valid token of the same person", async () => {
		expect(await isFresh()).toBe(false);
		firebaseAuth.verifyIdToken.mockResolvedValue({ auth_time: seconds(1), uid: "uid-2" });
		expect(await isFresh("token")).toBe(false);
		firebaseAuth.verifyIdToken.mockRejectedValue(firebaseError("auth/id-token-expired"));
		expect(await isFresh("token")).toBe(false);
	});

	it("fails without the claims when Firebase cannot be asked", async () => {
		firebaseAuth.verifyIdToken.mockRejectedValue(firebaseError("auth/internal-error"));
		await expect(isFresh("token")).rejects.toThrow("Firebase could not check a token: auth/internal-error");
	});
});

describe("revoking Apple access through Firebase", () => {
	const revoke = (proof: object = { appleToken, idToken: "token" }, deps = {}) =>
		create(deps).revokeAppleAccess({ ...user, ...proof });

	it.each([
		["authorization_code", "CODE"],
		["access_token", "ACCESS_TOKEN"],
	] as const)("sends an %s as %s, with the key in a header", async (type, tokenType) => {
		expect(await revoke({ appleToken: { type, value: "a-code" }, idToken: "token" })).toBe("revoked");

		const [url, init] = fetch.mock.calls[0] ?? [];
		expect(url).toBe("https://identitytoolkit.googleapis.com/v2/accounts:revokeToken");
		expect(init?.headers).toMatchObject({ "x-goog-api-key": "the-key" });
		expect(JSON.parse(init?.body as string)).toEqual({ idToken: "token", providerId: "apple.com", token: "a-code", tokenType });
	});

	it("is not needed for someone who never used Apple, or whose Firebase user is gone", async () => {
		firebaseAuth.getUser.mockResolvedValue({ providerData: [{ providerId: "google.com" }] });
		expect(await revoke()).toBe("not_needed");
		firebaseAuth.getUser.mockRejectedValue(firebaseError("auth/user-not-found"));
		expect(await revoke()).toBe("not_needed");
		expect(fetch).not.toHaveBeenCalled();
	});

	it("stays pending without a code, a token of this person, or the key", async () => {
		expect(await revoke({})).toBe("pending");
		expect(await revoke({ idToken: "token" })).toBe("pending");
		expect(await revoke({ appleToken })).toBe("pending");
		expect(await revoke(undefined, { apiKey: "" })).toBe("pending");
		expect(logger.error).toHaveBeenCalledTimes(1);
		firebaseAuth.verifyIdToken.mockResolvedValue({ auth_time: seconds(1), uid: "uid-2" });
		expect(await revoke()).toBe("pending");
		expect(fetch).not.toHaveBeenCalled();
	});

	it("stays pending when Firebase refuses, and logs only its code", async () => {
		fetch.mockResolvedValue(Response.json({ error: { message: "INVALID_IDP_RESPONSE : a-code is bad" } }, { status: 400 }));
		expect(await revoke()).toBe("pending");
		expect(logger.error).toHaveBeenCalledWith({
			code: "INVALID_IDP_RESPONSE",
			message: "Firebase did not revoke Apple access",
			status: 400,
		});
		fetch.mockResolvedValue(new Response("not json", { status: 502 }));
		expect(await revoke()).toBe("pending");
		expect(logger.error).toHaveBeenLastCalledWith(expect.objectContaining({ code: "unknown", status: 502 }));
	});

	it("asks the emulator when there is one", async () => {
		await revoke(undefined, { emulatorHost: "127.0.0.1:9099" });
		expect(fetch.mock.calls[0]?.[0]).toBe("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v2/accounts:revokeToken");
	});
});

describe("ending and erasing a Firebase user", () => {
	it.each([
		["signOut", "revokeRefreshTokens"],
		["erase", "deleteUser"],
	] as const)("%s calls %s, and accepts a user that is gone", async (step, method) => {
		await create()[step](user);
		expect(firebaseAuth[method].mock.calls).toEqual([["uid-1"]]);

		firebaseAuth[method].mockRejectedValue(firebaseError("auth/user-not-found"));
		await expect(create()[step](user)).resolves.toBeUndefined();
		firebaseAuth[method].mockRejectedValue(firebaseError("auth/insufficient-permission"));
		await expect(create()[step](user)).rejects.toThrow("Firebase refused: auth/insufficient-permission");
	});
});

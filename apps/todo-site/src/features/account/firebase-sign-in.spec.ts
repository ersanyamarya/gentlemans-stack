// biome-ignore-all lint/style/noExcessiveClassesPerFile: the code under test calls both providers with `new`, like the SDK's
import { beforeEach, describe, expect, it, vi } from "vitest";
import { reasonOf } from "./failure";
import { createFirebaseSignIn } from "./firebase-sign-in";

const sdk = vi.hoisted(() => ({
	auth: { currentUser: null as unknown },
	connectAuthEmulator: vi.fn(),
	deleteUser: vi.fn(async () => undefined),
	getAdditionalUserInfo: vi.fn(() => ({ isNewUser: false })),
	initializeAuth: vi.fn(),
	reauthenticateWithPopup: vi.fn(),
	signInWithEmailAndPassword: vi.fn(),
	signInWithPopup: vi.fn(),
	signOut: vi.fn(async () => undefined),
}));

vi.mock("firebase/app", () => ({ initializeApp: () => ({}) }));
vi.mock("firebase/auth", () => {
	class OAuthProvider {
		static credentialFromResult = (result: { appleToken?: string }) => ({ accessToken: result.appleToken });
		readonly providerId: string;
		constructor(providerId: string) {
			this.providerId = providerId;
		}
		addScope() {
			return this;
		}
	}
	class GoogleAuthProvider {
		readonly providerId = "google.com";
	}
	return { ...sdk, GoogleAuthProvider, OAuthProvider, browserPopupRedirectResolver: {}, inMemoryPersistence: {} };
});

const user = (...providers: string[]) => ({
	getIdToken: async () => "id-token",
	providerData: providers.map((providerId) => ({ providerId })),
});

const config = { apiKey: "k", authDomain: "p.firebaseapp.com", emulatorUrl: "http://127.0.0.1:9099", iamUrl: "http://localhost" };

const refuse = (code: string) => Promise.reject(Object.assign(new Error(code), { code }));

const reason = async (action: Promise<unknown>) => reasonOf(await action.catch((error: unknown) => error));

beforeEach(() => {
	vi.clearAllMocks();
	sdk.auth.currentUser = null;
	sdk.initializeAuth.mockReturnValue(sdk.auth);
});

describe("createFirebaseSignIn", () => {
	it("initializes once, against the emulator when one is set", () => {
		createFirebaseSignIn(config).prepare();
		createFirebaseSignIn(config).prepare();

		expect(sdk.initializeAuth).toHaveBeenCalledTimes(1);
		expect(sdk.connectAuthEmulator).toHaveBeenCalledWith(sdk.auth, "http://127.0.0.1:9099", { disableWarnings: true });
	});

	it("offers popups only with a sign-in domain", () => {
		expect(createFirebaseSignIn(config).hasProviders).toBe(true);
		expect(createFirebaseSignIn({ ...config, authDomain: undefined }).hasProviders).toBe(false);
	});

	it("proves a password sign-in, and says whether Apple is linked", async () => {
		sdk.signInWithEmailAndPassword.mockResolvedValue({ user: user("password", "apple.com") });

		const proof = await createFirebaseSignIn(config).password({ email: "a@example.com", password: "secret" });

		expect(proof).toEqual({ appleToken: undefined, idToken: "id-token", usesApple: true });
	});

	it.each([
		["auth/invalid-credential", "wrongCredentials"],
		["auth/user-disabled", "disabled"],
		["auth/popup-blocked", "popupBlocked"],
		["auth/account-exists-with-different-credential", "otherMethod"],
		["auth/something-new", "generic"],
	])("reads %s", async (code, expected) => {
		sdk.signInWithEmailAndPassword.mockImplementation(() => refuse(code));

		expect(await reason(createFirebaseSignIn(config).password({ email: "a@example.com", password: "x" }))).toBe(expected);
	});

	it("keeps Apple's token from an Apple popup", async () => {
		sdk.signInWithPopup.mockResolvedValue({ appleToken: "apple", user: user("apple.com") });

		expect(await createFirebaseSignIn(config).popup("apple")).toEqual({
			appleToken: { type: "access_token", value: "apple" },
			idToken: "id-token",
			usesApple: true,
		});
	});

	it("takes nothing for an Apple token from a Google popup", async () => {
		sdk.signInWithPopup.mockResolvedValue({ appleToken: "google", user: user("google.com") });

		expect(await createFirebaseSignIn(config).popup("google")).toMatchObject({ appleToken: undefined, usesApple: false });
	});

	it("removes the account a popup has just made, and refuses", async () => {
		const made = user("google.com");
		sdk.signInWithPopup.mockResolvedValue({ user: made });
		sdk.getAdditionalUserInfo.mockReturnValueOnce({ isNewUser: true });

		expect(await reason(createFirebaseSignIn(config).popup("google"))).toBe("noAccount");
		expect(sdk.deleteUser).toHaveBeenCalledWith(made);
	});

	it.each(["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"])(
		"answers nothing for %s",
		async (code) => {
			sdk.signInWithPopup.mockImplementation(() => refuse(code));

			await expect(createFirebaseSignIn(config).popup("google")).resolves.toBeUndefined();
		}
	);

	it("asks the signed-in person for a new Apple sign-in, and signs in when there is none", async () => {
		sdk.reauthenticateWithPopup.mockImplementation(() => refuse("auth/user-mismatch"));
		sdk.signInWithPopup.mockResolvedValue({ appleToken: "apple", user: user("apple.com") });
		const firebase = createFirebaseSignIn(config);

		expect(await firebase.confirmApple()).toMatchObject({ appleToken: { value: "apple" } });
		sdk.auth.currentUser = user("apple.com");
		expect(await reason(firebase.confirmApple())).toBe("userMismatch");
	});

	it("never fails a sign-out", async () => {
		sdk.signOut.mockImplementationOnce(() => refuse("auth/network-request-failed"));

		await expect(createFirebaseSignIn(config).signOut()).resolves.toBeUndefined();
	});
});

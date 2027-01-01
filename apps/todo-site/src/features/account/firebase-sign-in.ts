import { initializeApp } from "firebase/app";
import type { Auth, User, UserCredential } from "firebase/auth";
import {
	browserPopupRedirectResolver,
	connectAuthEmulator,
	deleteUser,
	GoogleAuthProvider,
	getAdditionalUserInfo,
	initializeAuth,
	inMemoryPersistence,
	OAuthProvider,
	reauthenticateWithPopup,
	signInWithEmailAndPassword,
	signInWithPopup,
	signOut,
} from "firebase/auth";
import type { AccountConfig } from "../../lib/site-config";
import type { FailureReason } from "./failure";
import { failure } from "./failure";

export type Provider = "apple" | "google";

/** What a sign-in proves: the ID token for iam-service and, after an Apple popup, the token that revokes Apple's access. */
export type Proof = {
	appleToken?: { type: "access_token"; value: string };
	idToken: string;
	/** Sign in with Apple is linked to the account, so deleting it should revoke Apple's access. */
	usesApple: boolean;
};

const APPLE = "apple.com";

/** The person closed the popup. Nothing failed. */
const CANCELLED = new Set(["auth/cancelled-popup-request", "auth/popup-closed-by-user", "auth/user-cancelled"]);

const REASONS: Record<string, FailureReason> = {
	"auth/account-exists-with-different-credential": "otherMethod",
	"auth/invalid-credential": "wrongCredentials",
	"auth/invalid-email": "wrongCredentials",
	"auth/network-request-failed": "offline",
	"auth/popup-blocked": "popupBlocked",
	"auth/too-many-requests": "tooMany",
	"auth/user-disabled": "disabled",
	"auth/user-mismatch": "userMismatch",
	"auth/user-not-found": "wrongCredentials",
	"auth/wrong-password": "wrongCredentials",
};

const appleProvider = () => {
	const provider = new OAuthProvider(APPLE);
	provider.addScope("email");
	provider.addScope("name");
	return provider;
};

// One per page load: the SDK refuses to initialize twice, and the account pages share it.
let shared: Auth | undefined;

const authFor = ({ apiKey, authDomain, emulatorUrl }: AccountConfig) => {
	if (!shared) {
		// In memory only: nothing about the sign-in stays in the browser once the page is gone.
		shared = initializeAuth(initializeApp({ apiKey, authDomain }), {
			persistence: inMemoryPersistence,
			popupRedirectResolver: browserPopupRedirectResolver,
		});
		if (emulatorUrl) {
			connectAuthEmulator(shared, emulatorUrl, { disableWarnings: true });
		}
	}
	return shared;
};

const proofOf = async (user: User, appleToken?: string): Promise<Proof> => ({
	appleToken: appleToken ? { type: "access_token", value: appleToken } : undefined,
	idToken: await user.getIdToken(),
	usesApple: user.providerData.some(({ providerId }) => providerId === APPLE),
});

const appleTokenOf = (result: UserCredential) => OAuthProvider.credentialFromResult(result)?.accessToken;

/** Answers `undefined` when the person closed the popup, and throws an `AccountFailure` for anything else. */
const attempt = async <T>(action: () => Promise<T>) => {
	try {
		return await action();
	} catch (error) {
		const code = String((error as { code?: unknown }).code);
		if (CANCELLED.has(code)) {
			return;
		}
		throw "reason" in (error as object) ? error : failure(REASONS[code] ?? "generic", error);
	}
};

/**
 * Firebase Authentication, which checks the person. A popup method must be called straight from a click, before anything is
 * awaited, or the browser blocks the window.
 */
export const createFirebaseSignIn = (config: AccountConfig) => ({
	/** A new Apple sign-in of the person who is signed in. */
	confirmApple: () =>
		attempt(async () => {
			const auth = authFor(config);
			const provider = appleProvider();
			const result = auth.currentUser
				? await reauthenticateWithPopup(auth.currentUser, provider)
				: await signInWithPopup(auth, provider);
			return proofOf(result.user, appleTokenOf(result));
		}),
	/** Popups need the project's `authDomain`. */
	hasProviders: Boolean(config.authDomain),
	password: async ({ email, password }: { email: string; password: string }) => {
		const proof = await attempt(async () => proofOf((await signInWithEmailAndPassword(authFor(config), email, password)).user));
		if (!proof) {
			throw failure("generic");
		}
		return proof;
	},
	popup: (provider: Provider) =>
		attempt(async () => {
			const result = await signInWithPopup(authFor(config), provider === "apple" ? appleProvider() : new GoogleAuthProvider());
			// A popup signs anyone up. Someone with no account here must not get one from the page that deletes accounts.
			if (getAdditionalUserInfo(result)?.isNewUser) {
				await deleteUser(result.user);
				throw failure("noAccount");
			}
			return proofOf(result.user, provider === "apple" ? appleTokenOf(result) : undefined);
		}),
	/** Loads the SDK's helpers ahead of the click. Only in the browser. */
	prepare: () => {
		authFor(config);
	},
	signOut: async () => {
		await signOut(authFor(config)).catch(() => undefined);
	},
});

export type FirebaseSignIn = ReturnType<typeof createFirebaseSignIn>;

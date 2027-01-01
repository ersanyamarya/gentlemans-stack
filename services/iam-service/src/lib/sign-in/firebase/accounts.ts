import type { Auth, UserRecord } from "firebase-admin/auth";
import type { AccountContext, SignInAccounts } from "../types";
import type { FirebaseSignInLogger } from "./errors";
import { firebaseErrorCode } from "./errors";
import { PROVIDER_ID } from "./session-guard";
import { TOKEN_ERROR_CODES } from "./token-gate";

/** As long as Apple's code lives, and as long as Firebase itself calls a sign-in recent. */
const FRESH_SIGN_IN_MS = 5 * 60_000;
const REVOKE_TIMEOUT_MS = 10_000;
const TOKEN_TYPES = { access_token: "ACCESS_TOKEN", authorization_code: "CODE" } as const;

type FirebaseAccountsDeps = {
	/** The Firebase project's web API key. Without it Apple's access cannot be revoked. */
	apiKey?: string;
	/** `host:port` of the Auth emulator, which then also gets the revocation. It has none, so it refuses. */
	emulatorHost?: string;
	fetch?: typeof globalThis.fetch;
	firebaseAuth: Pick<Auth, "deleteUser" | "getUser" | "revokeRefreshTokens" | "verifyIdToken">;
	logger: FirebaseSignInLogger;
};

/** Google's answer names a code first, then sometimes details that may not be logged. */
const refusalCode = async (response: Response): Promise<string> => {
	const body = (await response.json().catch(() => undefined)) as { error?: { message?: unknown } } | undefined;
	const message = body?.error?.message;
	return typeof message === "string" ? (message.split(" ", 1)[0] ?? "unknown") : "unknown";
};

/** What deleting an account does in Firebase. Each step accepts a Firebase user that is already gone. */
export const createFirebaseAccounts = ({
	apiKey,
	emulatorHost,
	fetch = globalThis.fetch,
	firebaseAuth,
	logger,
}: FirebaseAccountsDeps): SignInAccounts => {
	const origin = `${emulatorHost ? `http://${emulatorHost}/` : "https://"}identitytoolkit.googleapis.com`;

	const uidsOf = async ({ internalAdapter }: AccountContext, userId: string): Promise<string[]> =>
		(await internalAdapter.findAccounts(userId))
			.filter(({ providerId }) => providerId === PROVIDER_ID)
			.map(({ accountId }) => accountId);

	const unlessGone = async <T>(work: Promise<T>): Promise<T | undefined> => {
		try {
			return await work;
		} catch (error) {
			if (firebaseErrorCode(error) === "auth/user-not-found") {
				return undefined;
			}
			// biome-ignore lint/style/useErrorCause: the SDK error can hold a request, and the caller logs what it catches
			throw new Error(`Firebase refused: ${firebaseErrorCode(error)}`);
		}
	};

	/** When the person last proved who they are, or `undefined` when the token is not a valid one of theirs. */
	const signedInAt = async (idToken: string, uids: string[]): Promise<number | undefined> => {
		try {
			const { auth_time: seconds, uid } = await firebaseAuth.verifyIdToken(idToken, true);
			return uids.includes(uid) ? seconds * 1000 : undefined;
		} catch (error) {
			if (TOKEN_ERROR_CODES.has(firebaseErrorCode(error))) {
				return undefined;
			}
			// biome-ignore lint/style/useErrorCause: the SDK error can hold token claims, and the caller logs what it catches
			throw new Error(`Firebase could not check a token: ${firebaseErrorCode(error)}`);
		}
	};

	return {
		erase: async ({ context, userId }) => {
			for (const uid of await uidsOf(context, userId)) {
				// biome-ignore lint/performance/noAwaitInLoops: a person has one linked account, rarely two
				await unlessGone(firebaseAuth.deleteUser(uid));
			}
		},

		// The token's own time, not the session's: an old sign-in can get a new token, and with it a new session, at any time.
		isFreshSignIn: async ({ context, idToken, userId }) => {
			const at = idToken ? await signedInAt(idToken, await uidsOf(context, userId)) : undefined;
			return at !== undefined && Date.now() - at < FRESH_SIGN_IN_MS;
		},

		/** Firebase keeps no Apple token, so this only works with one from a sign-in the person just did. */
		revokeAppleAccess: async ({ appleToken, context, idToken, userId }) => {
			const uids = await uidsOf(context, userId);
			const users = await Promise.all(uids.map((uid) => unlessGone<UserRecord>(firebaseAuth.getUser(uid))));
			if (!users.some((user) => user?.providerData.some(({ providerId }) => providerId === "apple.com"))) {
				return "not_needed";
			}
			if (!apiKey) {
				logger.error({ message: "Apple access cannot be revoked: IAM_SERVICE_FIREBASE_API_KEY is not set" });
				return "pending";
			}
			if (!(appleToken && idToken && (await signedInAt(idToken, uids)) !== undefined)) {
				return "pending";
			}
			const response = await fetch(`${origin}/v2/accounts:revokeToken`, {
				body: JSON.stringify({
					idToken,
					providerId: "apple.com",
					token: appleToken.value,
					tokenType: TOKEN_TYPES[appleToken.type],
				}),
				// In a header, because traces record addresses.
				headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
				method: "POST",
				signal: AbortSignal.timeout(REVOKE_TIMEOUT_MS),
			});
			if (!response.ok) {
				logger.error({
					code: await refusalCode(response),
					message: "Firebase did not revoke Apple access",
					status: response.status,
				});
				return "pending";
			}
			return "revoked";
		},

		/** Ends the sign-ins on the person's devices. The Firebase user stays enabled: signing in is how they restore the account. */
		signOut: async ({ context, userId }) => {
			for (const uid of await uidsOf(context, userId)) {
				// biome-ignore lint/performance/noAwaitInLoops: a person has one linked account, rarely two
				await unlessGone(firebaseAuth.revokeRefreshTokens(uid));
			}
		},
	};
};

import { AppError } from "@gentlemans-stack/app-errors";
import type { AuthProvider } from "@gentlemans-stack/auth";
import type { DecodedIdToken } from "firebase-admin/auth";
import { getAuth } from "firebase-admin/auth";

export type FirebaseAdminAuthProviderConfig<TLogger, TOwner> = {
	/**
	 * Loads the owner of a verified Firebase ID token. Receives the whole token, so a service can create its owner from the
	 * profile on the first request. Returns null when there is no owner, which rejects the token.
	 */
	resolveOwner: (token: DecodedIdToken, logger: TLogger) => Promise<TOwner | null>;
};

/**
 * Verifies a Firebase ID token with `firebase-admin`, checking revocation, then loads the owner on every request. The
 * principal's `id` is the UID, and its claims are the owner plus the UID. The token carries no app data, so role and plan
 * changes apply without a new sign-in.
 *
 * Needs a default Firebase app: the service calls `initializeApp(...)` from `firebase-admin/app` at startup.
 */
export const createFirebaseAdminAuthProvider = <TLogger, TOwner extends Record<string, unknown>>({
	resolveOwner,
}: FirebaseAdminAuthProviderConfig<TLogger, TOwner>): AuthProvider<{ logger: TLogger }, TOwner & { firebaseAuthID: string }> => ({
	verifyToken: async (token, { context }) => {
		// checkRevoked also rejects disabled accounts, so a deleted user is cut off before the ID token expires.
		const decodedToken = await getAuth().verifyIdToken(token, true);
		const owner = await resolveOwner(decodedToken, context.logger);
		if (!owner) {
			throw new AppError("USER_UNAUTHENTICATED", { cause: "invalid_token" });
		}

		// The verified UID is the owner's Firebase auth ID. The store does not return it, so it is added here.
		return { claims: { ...owner, firebaseAuthID: decodedToken.uid }, id: decodedToken.uid, roles: [] };
	},
});

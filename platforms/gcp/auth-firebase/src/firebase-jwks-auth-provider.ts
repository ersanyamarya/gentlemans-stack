import type { JwtProfileClaims, Principal } from "@gentlemans-stack/auth";
import { createJwtAuthProvider } from "@gentlemans-stack/auth";

/** Google's public keys for Firebase Auth ID tokens. */
export const FIREBASE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

export type FirebaseJwksAuthProviderConfig = {
	/** Overridable for tests; production always uses `FIREBASE_JWKS_URL`. */
	jwksUrl?: string;
	projectId: string;
};

/**
 * Verifies Firebase Auth ID tokens for one project without `firebase-admin`: RS256 signature against Google's JWKS, `iss`
 * and `aud` bound to the project, `exp`, and a non-empty `sub` (the Firebase uid), as Firebase's token rules require. It
 * does not check revocation; use `createFirebaseAdminAuthProvider` when a disabled account must be cut off at once.
 *
 * Typed like `createJwtAuthProvider` (one argument, never undefined), so it fits any `AuthProvider` slot or can be wrapped.
 */
export const createFirebaseJwksAuthProvider = ({
	jwksUrl = FIREBASE_JWKS_URL,
	projectId,
}: FirebaseJwksAuthProviderConfig): { verifyToken: (token: string) => Promise<Principal<JwtProfileClaims>> } => {
	const jwtAuthProvider = createJwtAuthProvider({
		audience: projectId,
		issuer: `https://securetoken.google.com/${projectId}`,
		jwksUrl,
	});

	return {
		verifyToken: async (token) => {
			const principal = await jwtAuthProvider.verifyToken(token);
			if (!principal.id) {
				throw new Error("Firebase ID token has no subject");
			}
			return principal;
		},
	};
};

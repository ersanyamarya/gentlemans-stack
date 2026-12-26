// Imported, not read from the global: a bundler can replace a global `process.env.NODE_ENV` with the value it had at build
// time, which would let a development build start with this provider in production.
import { env } from "node:process";
import type { JwtProfileClaims, Principal } from "@gentlemans-stack/auth";
import { UnsecuredJWT } from "jose";

export type FirebaseEmulatorAuthProviderConfig = {
	projectId: string;
};

const assertEmulatorEnvironment = (): void => {
	// Cloud Run sets `K_SERVICE`, so a deployed service is refused whatever else it is configured with.
	if (env.K_SERVICE) {
		throw new Error("createFirebaseEmulatorAuthProvider accepts unsigned tokens and must not run on Cloud Run (K_SERVICE is set)");
	}
	// An allowlist, so an unset or unknown NODE_ENV counts as production.
	if (env.NODE_ENV !== "development" && env.NODE_ENV !== "test") {
		throw new Error('createFirebaseEmulatorAuthProvider accepts unsigned tokens and needs NODE_ENV to be "development" or "test"');
	}
	if (!env.FIREBASE_AUTH_EMULATOR_HOST?.trim()) {
		throw new Error("createFirebaseEmulatorAuthProvider accepts unsigned tokens and needs FIREBASE_AUTH_EMULATOR_HOST to be set");
	}
};

/**
 * Reads ID tokens from the Firebase Auth emulator, for local development and tests only. **The emulator does not sign its
 * tokens, so anyone who can reach the service can sign in as any user.** Creating the provider therefore throws unless
 * `NODE_ENV` is `development` or `test` and `FIREBASE_AUTH_EMULATOR_HOST` is set, and always throws on Cloud Run. No option
 * turns that off.
 *
 * It requires an unsigned token (`alg: none`; a signed one means the app talks to live Firebase), `iss` and `aud` bound to the
 * project, an unexpired `exp`, and a non-empty `sub` (the Firebase uid). Any project ID works, including a real one.
 */
export const createFirebaseEmulatorAuthProvider = ({
	projectId,
}: FirebaseEmulatorAuthProviderConfig): { verifyToken: (token: string) => Promise<Principal<JwtProfileClaims>> } => {
	assertEmulatorEnvironment();
	// jose skips the `aud` check when the expected audience is empty.
	if (!projectId) {
		throw new Error("createFirebaseEmulatorAuthProvider requires a `projectId`");
	}

	return {
		// Async, so a bad token rejects like it does with the other providers.
		verifyToken: async (token) => {
			const { payload } = await UnsecuredJWT.decode(token, {
				audience: projectId,
				issuer: `https://securetoken.google.com/${projectId}`,
				requiredClaims: ["exp"],
			});
			if (typeof payload.sub !== "string" || !payload.sub) {
				throw new Error("Firebase emulator token has no subject");
			}
			const claims: JwtProfileClaims = {
				...(typeof payload.email === "string" && { email: payload.email }),
				...(typeof payload.name === "string" && { name: payload.name }),
				...(typeof payload.picture === "string" && { picture: payload.picture }),
			};
			// The `roles` custom claim, read as `createFirebaseJwksAuthProvider` reads it.
			const roles = Array.isArray(payload.roles) ? payload.roles.filter((role): role is string => typeof role === "string") : [];
			return { claims, id: payload.sub, roles };
		},
	};
};

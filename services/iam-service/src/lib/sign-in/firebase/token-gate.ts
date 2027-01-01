import type { Auth, DecodedIdToken } from "firebase-admin/auth";
import type { FirebaseSignInLogger } from "./errors";
import { firebaseErrorCode } from "./errors";

/** `firebase.sign_in_provider` of the only tokens that may become a session. An email link counts as `password` too. */
const ALLOWED_PROVIDERS: ReadonlySet<string> = new Set(["apple.com", "google.com", "password"]);

/** Codes that mean the token or its user is bad. Any other code means this service could not check it, which needs an operator. */
export const TOKEN_ERROR_CODES: ReadonlySet<string> = new Set([
	"auth/argument-error",
	"auth/id-token-expired",
	"auth/id-token-revoked",
	"auth/user-disabled",
	"auth/user-not-found",
]);

const refusalReason = (token: DecodedIdToken): string | undefined => {
	// biome-ignore lint/suspicious/noUnnecessaryConditions: the type promises the claim, but a token without it must be refused here
	if (!ALLOWED_PROVIDERS.has(token.firebase?.sign_in_provider)) {
		return "provider_not_allowed";
	}
	if (!token.email) {
		return "email_missing";
	}
	return token.email_verified === true ? undefined : "email_unverified";
};

type FirebaseTokenGateDeps = {
	firebaseAuth: Pick<Auth, "verifyIdToken">;
	logger: FirebaseSignInLogger;
};

/**
 * The `firebaseAdminAuth` the plugin gets. The plugin turns every token `verifyIdToken` returns into a session, so this one
 * returns only email, Google and Apple tokens with a verified email. It always checks revocation, whatever the caller asks.
 *
 * It throws plain errors with a fixed message, because the plugin logs the message of what it catches. It holds nothing but
 * `verifyIdToken`: if a plugin update reads another method, that request fails instead of passing this check by.
 */
export const createFirebaseTokenGate = ({ firebaseAuth, logger }: FirebaseTokenGateDeps) => {
	const verifyIdToken = async (idToken: string): Promise<DecodedIdToken> => {
		let token: DecodedIdToken;
		try {
			token = await firebaseAuth.verifyIdToken(idToken, true);
		} catch (error) {
			const code = firebaseErrorCode(error);
			if (TOKEN_ERROR_CODES.has(code)) {
				logger.warn({ code, message: "Firebase sign-in refused" });
			} else {
				logger.error({ code, message: "Firebase could not check a sign-in token" });
			}
			// biome-ignore lint/style/useErrorCause: the SDK error can hold token claims, and the plugin logs what it catches
			throw new Error("Firebase token refused");
		}
		const reason = refusalReason(token);
		if (reason) {
			logger.warn({ message: "Firebase sign-in refused", reason });
			throw new Error("Firebase token refused");
		}
		return token;
	};
	return { verifyIdToken } as unknown as Auth;
};

import type { BetterAuthPlugin } from "better-auth";
import { firebaseAuthPlugin } from "better-auth-firebase-auth";
import type { Auth } from "firebase-admin/auth";
import type { SignInMethod } from "../types";
import type { FirebaseSignInLogger } from "./errors";
import { createFirebaseSessionGuard } from "./session-guard";
import { createFirebaseTokenGate } from "./token-gate";

const SIGN_IN_PATHS = ["/firebase-auth/sign-in-with-email", "/firebase-auth/sign-in-with-google"];

/** The plugin logs this for every refused token, at error level and without the reason. The token gate already logged it. */
const PLUGIN_REFUSAL = "[better-auth-firebase-auth] Firebase token verification failed";

/**
 * Better Auth's own ways to prove or change who someone is. Firebase owns the password and the address here, so a second way in
 * would get around a reset or a block there. Paths match exactly, so `/callback/:id` and `/reset-password/:token` can't be
 * listed; without a provider or a reset mail they lead nowhere.
 */
const DISABLED_PATHS = [
	"/account-info",
	"/admin/set-user-password",
	"/change-email",
	"/change-password",
	"/delete-user",
	"/delete-user/callback",
	"/get-access-token",
	"/link-social",
	"/refresh-token",
	"/request-password-reset",
	"/reset-password",
	"/send-verification-email",
	"/sign-in/email",
	"/sign-in/social",
	"/sign-up/email",
	"/unlink-account",
	"/verify-email",
	"/verify-password",
];

type CreateFirebaseSignInParams = {
	firebaseAuth: Pick<Auth, "getUser" | "verifyIdToken">;
	logger: FirebaseSignInLogger;
};

/** The plugin with only its two sign-in endpoints. An allowlist, so an endpoint a later version adds stays closed. */
const createTokenSignInPlugin = (firebaseAdminAuth: Auth): BetterAuthPlugin => {
	const plugin = firebaseAuthPlugin({
		checkRevoked: true,
		firebaseAdminAuth,
		overrideEmailPasswordFlow: false,
		// Takes an ID token only. The email and password variant would verify here what Firebase must verify.
		useClientSideTokens: true,
	}) as BetterAuthPlugin;
	const endpoints = Object.entries(plugin.endpoints ?? {}).filter(([, { path }]) => SIGN_IN_PATHS.includes(path as string));
	return { ...plugin, endpoints: Object.fromEntries(endpoints) };
};

/** Sign-in with a Firebase ID token. Firebase proves who someone is; Better Auth keeps the user and the session. */
export const createFirebaseSignIn = ({ firebaseAuth, logger }: CreateFirebaseSignInParams) =>
	({
		options: {
			disabledPaths: DISABLED_PATHS,
			logger: {
				// The message only: the arguments can be error objects.
				log: (level, message) => {
					if (message !== PLUGIN_REFUSAL) {
						logger[level === "debug" ? "info" : level]({ message });
					}
				},
			},
		},
		plugins: [
			createTokenSignInPlugin(createFirebaseTokenGate({ firebaseAuth, logger })),
			createFirebaseSessionGuard({ firebaseAuth, logger, signInPaths: SIGN_IN_PATHS }),
		],
		rateLimits: Object.fromEntries(SIGN_IN_PATHS.map((path) => [path, { max: 10, window: 60 }])),
		signInPaths: SIGN_IN_PATHS,
	}) satisfies SignInMethod;

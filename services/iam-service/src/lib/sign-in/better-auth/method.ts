import { passkey } from "@better-auth/passkey";
import { twoFactor } from "better-auth/plugins";
import type { SignInMethod } from "../types";
import type { AppleCredentials } from "./apple";
import { APPLE_ORIGIN, createAppleProvider } from "./apple";
import { createBrowserHandoff } from "./browser-handoff";
import type { AuthMailer } from "./email/auth-mailer";

type SocialProviderCredentials = { clientId: string; clientSecret: string };

export type CreateBetterAuthSignInParams = {
	appName: string;
	/** Public URL of the auth endpoints' origin, for example `http://localhost:33001`. */
	baseURL: string;
	/** Account deletions per client IP per minute. The default (3) suits production; the e2e run raises it to clean up after itself. */
	deleteUserRateLimit?: number;
	/** Sends the password reset and verification mails. */
	mailer: Pick<AuthMailer, "send">;
	/** Relying-party ID for passkeys: the registrable domain the web app runs on. Defaults to the auth host name. */
	passkeyRpId?: string;
	/** Where the browser may hand a sign-in back to an app. Without any, the browser handoff does not exist. */
	returnAddresses?: string[];
	/** Sign-ups per client IP per minute. The default (5) suits production; the e2e run raises it. */
	signUpRateLimit?: number;
	/**
	 * Providers people can sign in with or link. One without credentials stays off. Google and Apple take a client id per platform:
	 * an ID token for any of them is accepted, and the first one, the web client or Services ID, is used in the browser.
	 */
	socialProviders?: {
		apple?: AppleCredentials;
		discord?: SocialProviderCredentials;
		github?: SocialProviderCredentials;
		google?: { clientId: string[]; clientSecret: string };
	};
};

/**
 * Sign-in that Better Auth does itself: email and password, social links, passkeys and two-factor.
 *
 * The mail callbacks hand over the token and return at once, so a slow mail server never shows that an account exists. Better
 * Auth's own `url` is not used: its verify link acts as soon as it is opened, which a mail scanner would do.
 */
export const createBetterAuthSignIn = ({
	appName,
	baseURL,
	deleteUserRateLimit = 3,
	mailer,
	passkeyRpId,
	returnAddresses = [],
	signUpRateLimit = 5,
	socialProviders,
}: CreateBetterAuthSignInParams) =>
	({
		options: {
			// A sign-in joins an account only when the address is verified on both sides. No provider is trusted without that.
			account: { accountLinking: { enabled: true } },
			emailAndPassword: {
				enabled: true,
				// A reset often follows a stolen password, so whoever else is signed in has to sign in again.
				revokeSessionsOnPasswordReset: true,
				sendResetPassword: ({ token, user }) => {
					mailer.send({ kind: "resetPassword", name: user.name, to: user.email, token, userId: user.id });
					return Promise.resolve();
				},
			},
			emailVerification: {
				sendOnSignUp: true,
				sendVerificationEmail: ({ token, user }) => {
					mailer.send({ kind: "verifyEmail", name: user.name, to: user.email, token, userId: user.id });
					return Promise.resolve();
				},
			},
			socialProviders: {
				...(socialProviders?.apple ? { apple: createAppleProvider(socialProviders.apple) } : {}),
				...(socialProviders?.discord ? { discord: socialProviders.discord } : {}),
				...(socialProviders?.github ? { github: socialProviders.github } : {}),
				...(socialProviders?.google ? { google: socialProviders.google } : {}),
			},
			user: { changeEmail: { enabled: true }, deleteUser: { enabled: true } },
		},
		plugins: [
			passkey({ rpID: passkeyRpId ?? new URL(baseURL).hostname, rpName: appName }),
			twoFactor({ issuer: appName }),
			...(returnAddresses.length > 0 ? [createBrowserHandoff({ returnAddresses })] : []),
		],
		rateLimits: {
			"/change-password": { max: 5, window: 60 },
			...(returnAddresses.length > 0
				? { "/browser-handoff/exchange": { max: 10, window: 60 }, "/browser-handoff/start": { max: 10, window: 60 } }
				: {}),
			"/delete-user": { max: deleteUserRateLimit, window: 60 },
			"/request-password-reset": { max: 3, window: 60 },
			"/reset-password": { max: 3, window: 60 },
			"/sign-in/email": { max: 5, window: 60 },
			"/sign-up/email": { max: signUpRateLimit, window: 60 },
			"/two-factor/verify-totp": { max: 5, window: 60 },
		},
		signInPaths: [
			"/callback/:id",
			"/passkey/verify-authentication",
			"/sign-in/email",
			"/sign-in/social",
			"/two-factor/verify-backup-code",
			"/two-factor/verify-otp",
			"/two-factor/verify-totp",
		],
		// Apple returns with a form post, which Better Auth refuses from an unknown origin when the browser sends any cookie.
		...(socialProviders?.apple ? { trustedOrigins: [APPLE_ORIGIN] } : {}),
	}) satisfies SignInMethod;

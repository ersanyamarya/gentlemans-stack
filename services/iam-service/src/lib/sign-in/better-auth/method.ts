import { passkey } from "@better-auth/passkey";
import { twoFactor } from "better-auth/plugins";
import type { SignInMethod } from "../types";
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
	/** Sign-ups per client IP per minute. The default (5) suits production; the e2e run raises it. */
	signUpRateLimit?: number;
	/** OAuth apps users can link in their account. A provider without credentials stays off. */
	socialProviders?: { discord?: SocialProviderCredentials; github?: SocialProviderCredentials };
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
	signUpRateLimit = 5,
	socialProviders,
}: CreateBetterAuthSignInParams) =>
	({
		options: {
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
				...(socialProviders?.discord ? { discord: socialProviders.discord } : {}),
				...(socialProviders?.github ? { github: socialProviders.github } : {}),
			},
			user: { changeEmail: { enabled: true }, deleteUser: { enabled: true } },
		},
		plugins: [passkey({ rpID: passkeyRpId ?? new URL(baseURL).hostname, rpName: appName }), twoFactor({ issuer: appName })],
		rateLimits: {
			"/change-password": { max: 5, window: 60 },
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
	}) satisfies SignInMethod;

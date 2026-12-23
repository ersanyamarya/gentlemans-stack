import { ResetPasswordEmail, VerifyEmailEmail } from "@gentlemans-stack/email-templates";

/** Better Auth's default lifetime for both tokens. */
const TOKEN_MINUTES = 60;

export type AuthMailKind = "resetPassword" | "verifyEmail";

export type AuthMailInput = {
	kind: AuthMailKind;
	name: string;
	to: string;
	token: string;
	/** For the log, where the address must not appear. */
	userId: string;
};

/** A missing kind fails to compile. */
const mails = {
	resetPassword: { path: "/reset-password", subject: "Reset your password", template: ResetPasswordEmail },
	verifyEmail: { path: "/verify-email", subject: "Confirm your email", template: VerifyEmailEmail },
} satisfies Record<AuthMailKind, { path: string; subject: string; template: typeof ResetPasswordEmail }>;

export const buildAuthMail = ({ kind, name, to, token }: AuthMailInput, webAppUrl: string) => {
	const { path, subject, template } = mails[kind];
	return {
		props: {
			// In the fragment, so the token never reaches a web server's log.
			actionUrl: `${webAppUrl}${path}#token=${encodeURIComponent(token)}`,
			brandUrl: webAppUrl,
			expiresInMinutes: TOKEN_MINUTES,
			name,
		},
		subject,
		template,
		to,
	};
};

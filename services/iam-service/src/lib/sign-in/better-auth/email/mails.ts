import { ResetPasswordEmail, VerifyEmailEmail } from "@gentlemans-stack/email-templates";
import { z } from "zod";

/** Better Auth's default lifetime for both tokens. */
export const TOKEN_MINUTES = 60;

export const authMailSchema = z.object({
	kind: z.enum(["resetPassword", "verifyEmail"]),
	name: z.string(),
	to: z.string(),
	token: z.string(),
	/** For the log, where the address must not appear. */
	userId: z.string(),
});

export type AuthMailInput = z.infer<typeof authMailSchema>;
export type AuthMailKind = AuthMailInput["kind"];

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

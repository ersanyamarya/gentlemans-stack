import { InvitationEmail, ResetPasswordEmail, VerifyEmailEmail } from "@gentlemans-stack/email-templates";
import { z } from "zod";

/** Better Auth's default lifetime for both tokens. */
export const TOKEN_MINUTES = 60;

const DAY_MS = 24 * 60 * 60 * 1000;

const mailSchema = z.object({
	to: z.string(),
	token: z.string(),
	/** For the log, where the address must not appear. */
	userId: z.string(),
});

export const authMailSchema = z.discriminatedUnion("kind", [
	mailSchema.extend({
		expiresInDays: z.number(),
		inviterName: z.string(),
		kind: z.literal("invitation"),
		workspaceName: z.string(),
	}),
	mailSchema.extend({ kind: z.enum(["resetPassword", "verifyEmail"]), name: z.string() }),
]);

export type AuthMailInput = z.infer<typeof authMailSchema>;
export type AuthMailKind = AuthMailInput["kind"];
type AccountMailKind = Exclude<AuthMailKind, "invitation">;

/** A missing kind fails to compile. */
const accountMails = {
	resetPassword: { path: "/reset-password", subject: "Reset your password", template: ResetPasswordEmail },
	verifyEmail: { path: "/verify-email", subject: "Confirm your email", template: VerifyEmailEmail },
} satisfies Record<AccountMailKind, { path: string; subject: string; template: typeof ResetPasswordEmail }>;

/** How long the link in a mail works, so a mail that waited longer is not sent. */
export const mailLifetimeMs = (mail: AuthMailInput): number =>
	mail.kind === "invitation" ? mail.expiresInDays * DAY_MS : TOKEN_MINUTES * 60 * 1000;

type InvitationMailInput = Extract<AuthMailInput, { kind: "invitation" }>;
type AccountMailInput = Exclude<AuthMailInput, InvitationMailInput>;

export const buildInvitationMail = (
	{ expiresInDays, inviterName, to, token, workspaceName }: InvitationMailInput,
	webAppUrl: string
) => ({
	props: {
		// The same link as the one the inviter can copy. In the fragment, so the token never reaches a web server's log.
		actionUrl: `${webAppUrl}/dashboard/invite#token=${encodeURIComponent(token)}`,
		brandUrl: webAppUrl,
		expiresInDays,
		inviterName,
		workspaceName,
	},
	subject: `${inviterName} invited you to ${workspaceName}`,
	template: InvitationEmail,
	to,
});

export const buildAccountMail = ({ kind, name, to, token }: AccountMailInput, webAppUrl: string) => {
	const { path, subject, template } = accountMails[kind];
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

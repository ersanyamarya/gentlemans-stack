import type { EmailSender } from "@gentlemans-stack/email";
import { sendEmail } from "@gentlemans-stack/email";
import type { JobFailure, JobInfo } from "@gentlemans-stack/queue-connector";
import type { MailLogger } from "./mail-log";
import { describeMailError } from "./mail-log";
import type { AuthMailInput } from "./mails";
import { authMailSchema, buildAccountMail, buildInvitationMail, mailLifetimeMs } from "./mails";

/** Five tries, waiting 30 s, 1, 2 and 4 minutes: enough for a short mail outage, well inside the link's lifetime. */
export const authMailQueue = { attempts: 5, backoffMs: 30_000, name: "auth-mail", schema: authMailSchema };

export type AuthMailJobDeps = {
	emailSender: EmailSender<unknown>;
	logger: MailLogger;
	now?: () => number;
	webAppUrl: string;
};

export const createAuthMailJob = ({ emailSender, logger, now = Date.now, webAppUrl }: AuthMailJobDeps) => ({
	handle: async (mail: AuthMailInput, { enqueuedAt }: JobInfo): Promise<void> => {
		const { kind, userId } = mail;
		// A job that waited while no worker ran would deliver a dead link.
		if (now() - enqueuedAt >= mailLifetimeMs(mail)) {
			logger.warn({ kind, message: "Auth mail dropped: its link has expired", userId });
			return;
		}
		// One call per template, so each one's props are checked against it.
		await (mail.kind === "invitation"
			? sendEmail(emailSender, buildInvitationMail(mail, webAppUrl))
			: sendEmail(emailSender, buildAccountMail(mail, webAppUrl)));
		logger.info({ kind, message: "Auth mail sent", userId });
	},
	onFailed: ({ attempt, data: { kind, userId }, error, final }: JobFailure<AuthMailInput>): void => {
		const event = { ...describeMailError(error), attempt, kind, userId };
		if (final) {
			logger.error({ ...event, message: "Auth mail failed" });
		} else {
			logger.warn({ ...event, message: "Auth mail failed, will retry" });
		}
	},
});

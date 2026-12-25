import type { EmailSender } from "@gentlemans-stack/email";
import { sendEmail } from "@gentlemans-stack/email";
import type { JobFailure, JobInfo } from "@gentlemans-stack/queue-connector";
import type { MailLogger } from "./mail-log";
import { describeMailError } from "./mail-log";
import type { AuthMailInput } from "./mails";
import { authMailSchema, buildAuthMail, TOKEN_MINUTES } from "./mails";

const TOKEN_LIFETIME_MS = TOKEN_MINUTES * 60 * 1000;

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
		if (now() - enqueuedAt >= TOKEN_LIFETIME_MS) {
			logger.warn({ kind, message: "Auth mail dropped: its link has expired", userId });
			return;
		}
		await sendEmail(emailSender, buildAuthMail(mail, webAppUrl));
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

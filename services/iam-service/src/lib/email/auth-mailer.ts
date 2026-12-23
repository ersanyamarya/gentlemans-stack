import { createHash } from "node:crypto";
import { setImmediate as nextTurn } from "node:timers/promises";
import type { EmailSender } from "@gentlemans-stack/email";
import { sendEmail } from "@gentlemans-stack/email";
import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import type { AuthMailInput } from "./mails";
import { buildAuthMail } from "./mails";

const MAIL_LIMIT = 3;
const MAIL_WINDOW_MS = 15 * 60 * 1000;
const ERROR_CODE = /^[A-Z][A-Z0-9_]*$/u;

type LogEvent = (event: { message: string; [key: string]: unknown }) => void;

export type AuthMailerDeps = {
	emailSender: EmailSender<unknown>;
	logger: { error: LogEvent; info: LogEvent; warn: LogEvent };
	rateLimiter: RateLimiter;
	webAppUrl: string;
};

export type AuthMailer = {
	/** Resolves once no send is running. Never rejects. */
	drain: () => Promise<void>;
	/** Starts the send and returns at once. Never throws: a failure is only logged. */
	send: (input: AuthMailInput) => void;
};

/** SMTP errors quote the recipient in their message, so only values that cannot hold an address or a link get through. */
const describeError = (error: unknown) => {
	const { code, responseCode } = (error ?? {}) as { code?: unknown; responseCode?: unknown };
	return {
		errorCode: typeof code === "string" && ERROR_CODE.test(code) ? code : undefined,
		smtpResponseCode: Number.isInteger(responseCode) ? responseCode : undefined,
	};
};

/**
 * Sends account mails in the background, so neither the time a request takes nor its answer shows that an account exists.
 * There is no retry: a failed mail is one error line in the log.
 */
export const createAuthMailer = ({ emailSender, logger, rateLimiter, webAppUrl }: AuthMailerDeps): AuthMailer => {
	const running = new Set<Promise<void>>();

	const isAllowed = async ({ kind, to, userId }: AuthMailInput): Promise<boolean> => {
		const key = createHash("sha256").update(`${kind}:${to}`).digest("hex");
		try {
			const { allowed } = await rateLimiter.check({ key, limit: MAIL_LIMIT, windowMs: MAIL_WINDOW_MS });
			return allowed;
		} catch (error: unknown) {
			// Fail open: a broken limiter must not lock people out of their accounts, and Better Auth still limits requests per IP.
			logger.warn({ ...describeError(error), kind, message: "Auth mail rate limit check failed, sending anyway", userId });
			return true;
		}
	};

	const deliver = async (input: AuthMailInput): Promise<void> => {
		const { kind, userId } = input;
		// Rendering takes CPU time. Let the response go out first, or a known account answers measurably slower.
		await nextTurn();
		if (!(await isAllowed(input))) {
			logger.warn({ kind, message: "Auth mail skipped: rate limit reached", userId });
			return;
		}
		try {
			await sendEmail(emailSender, buildAuthMail(input, webAppUrl));
		} catch (error: unknown) {
			logger.error({ ...describeError(error), kind, message: "Auth mail failed", userId });
			return;
		}
		logger.info({ kind, message: "Auth mail sent", userId });
	};

	return {
		drain: async () => {
			while (running.size > 0) {
				// biome-ignore lint/performance/noAwaitInLoops: a send started while waiting has to finish too
				await Promise.all(running);
			}
		},
		send: (input) => {
			const sending = deliver(input)
				// Only a throwing logger gets here, and an unhandled rejection would end the process.
				.catch(() => undefined)
				.finally(() => running.delete(sending));
			running.add(sending);
		},
	};
};

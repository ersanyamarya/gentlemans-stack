import { createHash } from "node:crypto";
import { setImmediate as nextTurn } from "node:timers/promises";
import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import type { MailLogger } from "./mail-log";
import { describeMailError } from "./mail-log";
import type { AuthMailInput } from "./mails";

const MAIL_LIMIT = 3;
const MAIL_WINDOW_MS = 15 * 60 * 1000;

export type AuthMailerDeps = {
	logger: MailLogger;
	queue: { add: (mail: AuthMailInput) => Promise<void> };
	rateLimiter: RateLimiter;
	/** Sends without the queue, so without retries. Used only when the queue is down. */
	sendNow: (mail: AuthMailInput) => Promise<void>;
};

export type AuthMailer = {
	/** Resolves once no mail is still being queued. Never rejects. */
	drain: () => Promise<void>;
	/** Starts queueing the mail and returns at once. Never throws: a failure is only logged. */
	send: (input: AuthMailInput) => void;
};

/**
 * Queues account mails in the background, so neither the time a request takes nor its answer shows that an account exists.
 * The auth mail job sends them and retries. While the queue is down each mail is sent once, directly.
 */
export const createAuthMailer = ({ logger, queue, rateLimiter, sendNow }: AuthMailerDeps): AuthMailer => {
	const running = new Set<Promise<void>>();

	const isAllowed = async ({ kind, to, userId }: AuthMailInput): Promise<boolean> => {
		const key = createHash("sha256").update(`${kind}:${to}`).digest("hex");
		try {
			const { allowed } = await rateLimiter.check({ key, limit: MAIL_LIMIT, windowMs: MAIL_WINDOW_MS });
			return allowed;
		} catch (error: unknown) {
			// Fail open: a broken limiter must not lock people out of their accounts, and Better Auth still limits requests per IP.
			logger.warn({ ...describeMailError(error), kind, message: "Auth mail rate limit check failed, sending anyway", userId });
			return true;
		}
	};

	const enqueue = async (input: AuthMailInput): Promise<void> => {
		const { kind, userId } = input;
		// Let the response go out first, or a known account answers measurably slower.
		await nextTurn();
		if (!(await isAllowed(input))) {
			logger.warn({ kind, message: "Auth mail skipped: rate limit reached", userId });
			return;
		}
		try {
			await queue.add(input);
			return;
		} catch (error: unknown) {
			logger.warn({ ...describeMailError(error), kind, message: "Auth mail not queued, sending it now", userId });
		}
		try {
			await sendNow(input);
		} catch (error: unknown) {
			logger.error({ ...describeMailError(error), kind, message: "Auth mail failed", userId });
		}
	};

	return {
		drain: async () => {
			while (running.size > 0) {
				// biome-ignore lint/performance/noAwaitInLoops: a mail started while waiting has to finish too
				await Promise.all(running);
			}
		},
		send: (input) => {
			const queueing = enqueue(input)
				// Only a throwing logger gets here, and an unhandled rejection would end the process.
				.catch(() => undefined)
				.finally(() => running.delete(queueing));
			running.add(queueing);
		},
	};
};

/** For development without Redis or a mail server: every mail is skipped, and the log says so. */
export const createDisabledAuthMailer = (logger: MailLogger): AuthMailer => ({
	drain: () => Promise.resolve(),
	send: ({ kind, userId }) => logger.info({ kind, message: "Auth mail skipped: email is turned off", userId }),
});

import { describe, expect, it, vi } from "vitest";
import { authMailQueue, createAuthMailJob } from "../src/lib/sign-in/better-auth/email/auth-mail-job";
import type { AuthMailInput } from "../src/lib/sign-in/better-auth/email/mails";

const HOUR_MS = 3_600_000;
const mail: AuthMailInput = {
	kind: "resetPassword",
	name: "Ada Lovelace",
	to: "ada@example.com",
	token: "s3cret-t0ken",
	userId: "user-1",
};
const smtpError = Object.assign(new Error("550 <ada@example.com> #token=s3cret-t0ken"), { code: "EENVELOPE", responseCode: 550 });

const setup = () => {
	const emailSender = { send: vi.fn().mockResolvedValue({}) };
	const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
	const job = createAuthMailJob({ emailSender, logger, now: () => HOUR_MS, webAppUrl: "https://app.example.com" });
	return { emailSender, job, logger };
};

describe("createAuthMailJob", () => {
	it("sends the rendered mail and logs only the kind and the user id", async () => {
		const { emailSender, job, logger } = setup();

		await job.handle(mail, { attempt: 1, enqueuedAt: 1 });

		expect(emailSender.send).toHaveBeenCalledExactlyOnceWith({
			html: expect.stringContaining("https://app.example.com/reset-password#token=s3cret-t0ken"),
			subject: "Reset your password",
			text: expect.stringContaining("Ada Lovelace"),
			to: "ada@example.com",
		});
		expect(logger.info).toHaveBeenCalledExactlyOnceWith({ kind: "resetPassword", message: "Auth mail sent", userId: "user-1" });
	});

	it("sends an invitation that waited longer than an account link lives, and keeps the token out of the log", async () => {
		const { emailSender, job, logger } = setup();

		await job.handle(
			{
				expiresInDays: 7,
				inviterName: "Ada Lovelace",
				kind: "invitation",
				to: "grace@example.com",
				token: "s3cret-t0ken",
				userId: "user-1",
				workspaceName: "Engines",
			},
			{ attempt: 1, enqueuedAt: 0 }
		);

		expect(emailSender.send).toHaveBeenCalledExactlyOnceWith({
			html: expect.stringContaining("https://app.example.com/dashboard/invite#token=s3cret-t0ken"),
			subject: "Ada Lovelace invited you to Engines",
			text: expect.stringContaining("Ada Lovelace"),
			to: "grace@example.com",
		});
		expect(logger.info).toHaveBeenCalledExactlyOnceWith({ kind: "invitation", message: "Auth mail sent", userId: "user-1" });
		expect(logger.warn).not.toHaveBeenCalled();
	});

	it("throws a failed send, so the queue retries it", async () => {
		const { emailSender, job, logger } = setup();
		emailSender.send.mockRejectedValue(smtpError);

		await expect(job.handle(mail, { attempt: 1, enqueuedAt: 1 })).rejects.toThrow("550");
		expect(logger.info).not.toHaveBeenCalled();
	});

	it("drops a mail whose link has expired", async () => {
		const { emailSender, job, logger } = setup();

		await job.handle(mail, { attempt: 1, enqueuedAt: 0 });

		expect(emailSender.send).not.toHaveBeenCalled();
		expect(logger.warn).toHaveBeenCalledExactlyOnceWith({
			kind: "resetPassword",
			message: "Auth mail dropped: its link has expired",
			userId: "user-1",
		});
	});

	it.each([
		[false, "warn", "Auth mail failed, will retry"],
		[true, "error", "Auth mail failed"],
	] as const)("logs a failure (final: %s) without the address or the link", (final, level, message) => {
		const { job, logger } = setup();

		job.onFailed({ attempt: 2, data: mail, enqueuedAt: 1, error: smtpError, final });

		expect(logger[level]).toHaveBeenCalledExactlyOnceWith({
			attempt: 2,
			errorCode: "EENVELOPE",
			kind: "resetPassword",
			message,
			smtpResponseCode: 550,
			userId: "user-1",
		});
	});

	it("gives up well inside the link's lifetime", () => {
		const waited = Array.from({ length: authMailQueue.attempts - 1 }, (_, retry) => authMailQueue.backoffMs * 2 ** retry);

		expect(waited.reduce((sum, ms) => sum + ms, 0)).toBeLessThan(HOUR_MS);
	});
});

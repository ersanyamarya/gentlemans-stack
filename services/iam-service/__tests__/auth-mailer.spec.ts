import { createHash } from "node:crypto";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { describe, expect, it, vi } from "vitest";
import { createAuthMailer, createDisabledAuthMailer } from "../src/lib/sign-in/better-auth/email/auth-mailer";
import type { AuthMailInput } from "../src/lib/sign-in/better-auth/email/mails";

const WINDOW_MS = 900_000;
const input: AuthMailInput = {
	kind: "resetPassword",
	name: "Ada Lovelace",
	to: "ada@example.com",
	token: "s3cret-t0ken",
	userId: "user-1",
};
const LEAKS = ["ada", "lovelace", "example.com", "s3cret-t0ken", "http", "reset-password#"];

const smtpError = (fields: object = {}) =>
	Object.assign(new Error("550 <ada@example.com> Ada Lovelace https://app.example.com/reset-password#token=s3cret-t0ken"), fields);

const setup = (overrides: Partial<Parameters<typeof createAuthMailer>[0]> = {}) => {
	let time = 0;
	const queue = { add: vi.fn().mockResolvedValue(undefined) };
	const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
	const now = () => time;
	const rateLimiter = createRateLimiter(createMemoryRateLimitProvider({ now }), now);
	const sendNow = vi.fn().mockResolvedValue(undefined);
	const mailer = createAuthMailer({ logger, queue, rateLimiter, sendNow, ...overrides });
	const advance = (ms: number) => {
		time += ms;
	};
	return { advance, logger, mailer, queue, sendNow };
};

type Logger = ReturnType<typeof setup>["logger"];

const findLeaks = (logger: Logger): string[] => {
	const calls = [logger.error, logger.info, logger.warn].flatMap((log) => log.mock.calls);
	// Errors serialize to {}, so a logged Error would hide its message: spell it out.
	const logged = JSON.stringify(calls, (_key, value) => (value instanceof Error ? `${value.message} ${value.stack}` : value));
	return LEAKS.filter((leak) => logged.toLowerCase().includes(leak));
};

describe("createAuthMailer", () => {
	it("queues the mail as it is and logs nothing", async () => {
		const { logger, mailer, queue } = setup();

		expect(mailer.send(input)).toBeUndefined();
		await mailer.drain();

		expect(queue.add).toHaveBeenCalledExactlyOnceWith(input);
		expect(logger.info).not.toHaveBeenCalled();
		expect(logger.error).not.toHaveBeenCalled();
		expect(logger.warn).not.toHaveBeenCalled();
	});

	it("returns before any work starts, so the response time does not show that an account exists", async () => {
		const check = vi.fn().mockResolvedValue({ allowed: true, remaining: 2, retryAfterMs: 0 });
		const { mailer, queue } = setup({ rateLimiter: { check } });

		mailer.send(input);
		// Microtasks run before a response is written, so nothing may have started after them either.
		await Promise.resolve();
		expect(check).not.toHaveBeenCalled();

		await mailer.drain();
		expect(queue.add).toHaveBeenCalledOnce();
	});

	it.each([
		["a code", { code: "ECONNREFUSED" }, "ECONNREFUSED"],
		["an address after a code", { code: "E ada@example.com", responseCode: "550 ada@example.com" }, undefined],
		["an address before a code", { code: "ada@example.com E", responseCode: Number.NaN }, undefined],
		["codes that are not text", { code: ["EAUTH"], responseCode: ["ada@example.com"] }, undefined],
		["no codes", {}, undefined],
	])("sends a mail it could not queue at once, and logs a failure with %s", async (_name, fields, errorCode) => {
		const { logger, mailer, queue, sendNow } = setup();
		queue.add.mockRejectedValue(new Error("Redis is not connected"));
		sendNow.mockRejectedValue(smtpError(fields));

		mailer.send(input);
		await mailer.drain();

		expect(logger.error).toHaveBeenCalledExactlyOnceWith({
			errorCode,
			kind: "resetPassword",
			message: "Auth mail failed",
			smtpResponseCode: undefined,
			userId: "user-1",
		});
		expect(logger.warn).toHaveBeenCalledExactlyOnceWith({
			errorCode: undefined,
			kind: "resetPassword",
			message: "Auth mail not queued, sending it now",
			smtpResponseCode: undefined,
			userId: "user-1",
		});
		expect(sendNow).toHaveBeenCalledExactlyOnceWith(input);
		expect(findLeaks(logger)).toEqual([]);
	});

	it.each([
		["an error", smtpError({ code: "EAUTH" })],
		["nothing", undefined],
	])("contains a queue that throws %s synchronously", async (_name, thrown) => {
		const { logger, mailer, queue, sendNow } = setup();
		queue.add.mockImplementation(() => {
			throw thrown;
		});

		expect(() => mailer.send(input)).not.toThrow();
		await expect(mailer.drain()).resolves.toBeUndefined();

		expect(logger.warn).toHaveBeenCalledOnce();
		expect(sendNow).toHaveBeenCalledOnce();
		expect(findLeaks(logger)).toEqual([]);
	});

	it("does not send a queued mail a second time", async () => {
		const { mailer, sendNow } = setup();

		mailer.send(input);
		await mailer.drain();

		expect(sendNow).not.toHaveBeenCalled();
	});

	it("contains a logger that throws", async () => {
		const { logger, mailer, queue, sendNow } = setup();
		queue.add.mockRejectedValue(smtpError());
		sendNow.mockRejectedValue(smtpError());
		logger.error.mockImplementation(() => {
			throw smtpError();
		});

		expect(() => mailer.send(input)).not.toThrow();
		await expect(mailer.drain()).resolves.toBeUndefined();
		expect(logger.error).toHaveBeenCalledOnce();
	});

	it("skips and logs the fourth mail within 15 minutes, then sends again", async () => {
		const { advance, logger, mailer, queue } = setup();
		for (let count = 0; count < 4; count += 1) {
			mailer.send(input);
		}
		await mailer.drain();

		expect(queue.add).toHaveBeenCalledTimes(3);
		expect(logger.warn.mock.calls).toEqual([
			[{ kind: "resetPassword", message: "Auth mail skipped: rate limit reached", userId: "user-1" }],
		]);
		expect(findLeaks(logger)).toEqual([]);

		advance(WINDOW_MS - 1);
		mailer.send(input);
		await mailer.drain();
		expect(queue.add).toHaveBeenCalledTimes(3);

		advance(1);
		mailer.send(input);
		await mailer.drain();
		expect(queue.add).toHaveBeenCalledTimes(4);
	});

	it("counts each kind and address on its own, under a hashed key", async () => {
		const check = vi.fn().mockResolvedValue({ allowed: true, remaining: 2, retryAfterMs: 0 });
		const { mailer } = setup({ rateLimiter: { check } });

		mailer.send(input);
		mailer.send({ ...input, kind: "verifyEmail" });
		mailer.send({ ...input, to: "grace@example.com" });
		await mailer.drain();

		const hash = (value: string) => createHash("sha256").update(value).digest("hex");
		expect(check.mock.calls).toEqual([
			[{ key: hash("resetPassword:ada@example.com"), limit: 3, windowMs: WINDOW_MS }],
			[{ key: hash("verifyEmail:ada@example.com"), limit: 3, windowMs: WINDOW_MS }],
			[{ key: hash("resetPassword:grace@example.com"), limit: 3, windowMs: WINDOW_MS }],
		]);
	});

	it.each([
		["rejects", () => Promise.reject(smtpError({ code: "ECONNREFUSED" }))],
		[
			"throws",
			() => {
				throw smtpError({ code: "ECONNREFUSED" });
			},
		],
	])("still sends when the limiter %s", async (_name, check) => {
		const { logger, mailer, queue } = setup({ rateLimiter: { check } });

		mailer.send(input);
		await mailer.drain();

		expect(queue.add).toHaveBeenCalledOnce();
		expect(logger.warn).toHaveBeenCalledExactlyOnceWith({
			errorCode: "ECONNREFUSED",
			kind: "resetPassword",
			message: "Auth mail rate limit check failed, sending anyway",
			smtpResponseCode: undefined,
			userId: "user-1",
		});
		expect(findLeaks(logger)).toEqual([]);
	});

	it("drains at once when nothing is running", async () => {
		await expect(setup().mailer.drain()).resolves.toBeUndefined();
	});

	it("drains only after every mail is queued, also one started while draining", async () => {
		const { mailer, queue } = setup();
		const answers: (() => void)[] = [];
		queue.add.mockImplementation(() => new Promise<void>((resolve) => answers.push(resolve)));
		const drained = vi.fn();

		mailer.send(input);
		const draining = mailer.drain().then(drained);
		await vi.waitFor(() => expect(answers).toHaveLength(1));
		mailer.send({ ...input, kind: "verifyEmail" });
		await vi.waitFor(() => expect(answers).toHaveLength(2));

		answers[0]?.();
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(drained).not.toHaveBeenCalled();

		answers[1]?.();
		await draining;
		expect(drained).toHaveBeenCalledOnce();
	});
});

describe("createDisabledAuthMailer", () => {
	it("sends nothing and logs only the kind and the user id", async () => {
		const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
		const mailer = createDisabledAuthMailer(logger);

		mailer.send(input);

		await expect(mailer.drain()).resolves.toBeUndefined();
		expect(logger.info).toHaveBeenCalledExactlyOnceWith({
			kind: "resetPassword",
			message: "Auth mail skipped: email is turned off",
			userId: "user-1",
		});
		expect(findLeaks(logger)).toEqual([]);
	});
});

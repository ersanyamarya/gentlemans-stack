import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { MongoClient } from "mongodb";
import type { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { IamAuth } from "../src/lib/auth";
import { createIamAuth } from "../src/lib/auth";
import { createAuthMailJob } from "../src/lib/sign-in/better-auth/email/auth-mail-job";
import { createAuthMailer } from "../src/lib/sign-in/better-auth/email/auth-mailer";
import { createBetterAuthSignIn } from "../src/lib/sign-in/better-auth/method";
import { startReplSet } from "./support/start-replset";

const BASE_URL = "http://localhost:33001";
const ORIGIN = "http://localhost:4200";
const PASSWORD = "a-test-password-12345";
const NEW_PASSWORD = "another-test-password-6789";

type Mail = { subject: string; text: string; to: string | string[] };

let mongod: MongoMemoryReplSet;
let client: MongoClient;
let auth: IamAuth;
let mailer: ReturnType<typeof createAuthMailer>;
let sent: Mail[] = [];
let deliver: (mail: Mail) => Promise<unknown>;
let caller = 0;

beforeAll(async () => {
	mongod = await startReplSet();
	client = new MongoClient(mongod.getUri());
	await client.connect();
	const silent = () => undefined;
	const logger = { error: silent, info: silent, warn: silent };
	const job = createAuthMailJob({ emailSender: { send: (mail) => deliver(mail) }, logger, webAppUrl: ORIGIN });
	mailer = createAuthMailer({
		logger,
		// Runs each job at once: the queue itself is covered by queue-connector, and by e2e against Redis.
		queue: { add: (mail) => job.handle(mail, { attempt: 1, enqueuedAt: Date.now() }) },
		rateLimiter: createRateLimiter(createMemoryRateLimitProvider()),
		sendNow: () => Promise.resolve(),
	});
	auth = createIamAuth({
		appName: "test-app",
		baseURL: BASE_URL,
		client,
		cookieCacheSeconds: 60,
		db: client.db("auth-mails-test"),
		logger: { info: silent },
		secret: "test-secret-test-secret-test-secret-1234",
		sessionExpiresDays: 7,
		signIn: createBetterAuthSignIn({ appName: "test-app", baseURL: BASE_URL, mailer }),
		trustedOrigins: [ORIGIN],
	});
});

beforeEach(() => {
	sent = [];
	deliver = (mail) => {
		sent.push(mail);
		return Promise.resolve();
	};
});

afterAll(async () => {
	await client.close();
	await mongod.stop();
});

/** Each call gets its own client IP, so Better Auth's per-IP limits stay out of the way. */
const call = async (path: string, { body, cookie }: { body?: unknown; cookie?: string } = {}) => {
	caller += 1;
	const response = await auth.handler(
		new Request(`${BASE_URL}/api/auth${path}`, {
			body: body ? JSON.stringify(body) : undefined,
			headers: {
				"content-type": "application/json",
				origin: ORIGIN,
				"x-forwarded-for": `10.0.0.${caller}`,
				...(cookie ? { cookie } : {}),
			},
			method: body ? "POST" : "GET",
		})
	);
	return {
		body: await response.text(),
		cookie: response.headers
			.getSetCookie()
			.map((value) => value.split(";")[0])
			.join("; "),
		status: response.status,
	};
};

const signUp = async (email: string) => {
	const response = await call("/sign-up/email", { body: { email, name: "Ada", password: PASSWORD } });
	await mailer.drain();
	return response;
};

const signIn = (email: string, password: string) => call("/sign-in/email", { body: { email, password } });

const mailTo = (email: string, subject: string) => sent.find((mail) => mail.to === email && mail.subject === subject);

const tokenIn = (mail: Mail | undefined, path: string) => {
	const token = mail?.text.match(new RegExp(`${ORIGIN}${path}#token=([\\w.%-]+)`, "u"))?.[1];
	return decodeURIComponent(token ?? "");
};

const sessionOf = async (cookie: string) => (await call("/get-session?disableCookieCache=true", { cookie })).body;

describe("auth mails", () => {
	it("sends a verification mail on sign-up and lets the unverified user sign in", async () => {
		await signUp("verify@example.com");

		expect(tokenIn(mailTo("verify@example.com", "Confirm your email"), "/verify-email")).not.toBe("");
		const session = await signIn("verify@example.com", PASSWORD);
		expect(session.status).toBe(200);
		expect(await sessionOf(session.cookie)).toContain('"emailVerified":false');
	});

	it("verifies the address with the mailed token", async () => {
		await signUp("confirm@example.com");
		const token = tokenIn(mailTo("confirm@example.com", "Confirm your email"), "/verify-email");

		expect((await call(`/verify-email?token=${encodeURIComponent(token)}`)).status).toBe(200);

		const session = await signIn("confirm@example.com", PASSWORD);
		expect(await sessionOf(session.cookie)).toContain('"emailVerified":true');
	});

	it("resets the password with the mailed token and ends the old sessions", async () => {
		await signUp("reset@example.com");
		const old = await signIn("reset@example.com", PASSWORD);

		await call("/request-password-reset", { body: { email: "reset@example.com" } });
		await mailer.drain();
		const token = tokenIn(mailTo("reset@example.com", "Reset your password"), "/reset-password");
		expect((await call("/reset-password", { body: { newPassword: NEW_PASSWORD, token } })).status).toBe(200);

		expect(await sessionOf(old.cookie)).toBe("null");
		expect((await signIn("reset@example.com", NEW_PASSWORD)).status).toBe(200);
		expect((await signIn("reset@example.com", PASSWORD)).status).toBe(401);
	});

	it("mails the new address when the email changes", async () => {
		await signUp("before@example.com");
		const session = await signIn("before@example.com", PASSWORD);
		sent = [];

		expect((await call("/change-email", { body: { newEmail: "after@example.com" }, cookie: session.cookie })).status).toBe(200);
		await mailer.drain();

		expect(mailTo("after@example.com", "Confirm your email")).toBeDefined();
	});

	it.each(["/request-password-reset", "/send-verification-email"])(
		"answers %s the same for unknown addresses and when sending fails or hangs",
		async (path) => {
			const email = `same${path.length}@example.com`;
			await signUp(email);
			const unknown = await call(path, { body: { email: "nobody@example.com" } });

			const known = await call(path, { body: { email } });
			await mailer.drain();
			deliver = () => Promise.reject(new Error("mail server down"));
			const failing = await call(path, { body: { email } });
			await mailer.drain();
			deliver = () => new Promise(() => undefined);
			const hanging = await call(path, { body: { email } });

			expect(unknown.status).toBe(200);
			for (const answer of [known, failing, hanging]) {
				expect(answer).toEqual(unknown);
			}
		}
	);
});

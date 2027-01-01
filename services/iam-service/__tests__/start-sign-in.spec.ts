import { generateKeyPairSync } from "node:crypto";
import { createQueueConnector } from "@gentlemans-stack/queue-connector";
import { createSMTPEmailConnector } from "@gentlemans-stack/smtp-email-connector";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { startSignIn } from "../src/lib/sign-in/better-auth";

vi.mock("@gentlemans-stack/queue-connector", () => ({ createQueueConnector: vi.fn() }));
vi.mock("@gentlemans-stack/smtp-email-connector", () => ({ createSMTPEmailConnector: vi.fn() }));

const stopped: string[] = [];
const add = vi.fn();
const process = vi.fn();
const sendEmail = vi.fn();
const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };

const config = {
	accountRestoreDays: 0,
	deleteUserRateLimit: 3,
	email: {
		enabled: true,
		from: "no-reply@example.com",
		smtpHost: "mail.example.com",
		smtpPort: 587,
		smtpSecure: false,
		webAppUrl: "https://app.example.com",
	},
	redisUri: "redis://localhost:6379" as string | undefined,
	signUpRateLimit: 7,
};

const start = (overrides: Partial<Parameters<typeof startSignIn>[0]["config"]> = {}) =>
	startSignIn({
		appName: "test-app",
		baseURL: "http://localhost:33001",
		config: { ...config, ...overrides },
		logger: logger as never,
		rateLimiter: { check: () => Promise.resolve({ allowed: true }) } as never,
	});

const connection = <Name extends string>(name: Name, health: string, getConnection: () => unknown) =>
	({
		connect: () => Promise.resolve({ healthCheck: () => Promise.resolve(health), name }),
		disconnect: () => {
			stopped.push(name);
			return Promise.resolve();
		},
		getConnection,
	}) as never;

beforeEach(() => {
	vi.clearAllMocks();
	stopped.length = 0;
	vi.mocked(createSMTPEmailConnector).mockReturnValue(connection("smtp", "smtp-ok", () => ({ send: sendEmail })));
	vi.mocked(createQueueConnector).mockReturnValue(
		connection("queue", "queue-ok", () => ({ createQueue: () => ({ add, process }) }))
	);
});

describe("startSignIn with mail on", () => {
	it("connects the mail server without credentials and starts the worker", async () => {
		await start();

		expect(createSMTPEmailConnector).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ smtp: expect.objectContaining({ auth: undefined, host: "mail.example.com", port: 587 }) })
		);
		expect(createQueueConnector).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ uri: config.redisUri }));
		expect(process).toHaveBeenCalledOnce();
	});

	it("signs in to the mail server when both credentials are set", async () => {
		await start({ email: { ...config.email, smtpPassword: "secret", smtpUser: "mailer" } });

		expect(createSMTPEmailConnector).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ smtp: expect.objectContaining({ auth: { pass: "secret", user: "mailer" } }) })
		);
	});

	it("sends no credentials when only one is set", async () => {
		await start({ email: { ...config.email, smtpUser: "mailer" } });

		expect(createSMTPEmailConnector).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ smtp: expect.objectContaining({ auth: undefined }) })
		);
	});

	it("queues a reset mail, and sends it directly with the web app link while the queue is down", async () => {
		const signIn = await start();
		add.mockRejectedValueOnce(new Error("queue down"));

		await signIn.options.emailAndPassword.sendResetPassword?.({
			token: "abc",
			url: "",
			user: { email: "person@example.com", id: "u1", name: "Person" } as never,
		});
		await signIn.stop();

		expect(add).toHaveBeenCalledWith(expect.objectContaining({ kind: "resetPassword", token: "abc" }));
		expect(sendEmail).toHaveBeenCalledOnce();
		expect(JSON.stringify(sendEmail.mock.calls[0])).toContain("https://app.example.com/reset-password#token=abc");
	});

	it("queues an invitation as its own kind of mail", async () => {
		const signIn = await start();
		const invitation = {
			expiresInDays: 7,
			inviterName: "Ada",
			to: "person@example.com",
			token: "abc",
			userId: "u1",
			workspaceName: "Home",
		};

		signIn.sendInvitation?.(invitation);
		await signIn.stop();

		expect(add).toHaveBeenCalledExactlyOnceWith({ ...invitation, kind: "invitation" });
	});

	it("reports both connections as health data and closes the queue before the mail server", async () => {
		const signIn = await start();

		expect(await signIn.getHealthData()).toEqual({ queue: "queue-ok", smtp: "smtp-ok" });

		await signIn.stop();

		expect(stopped).toEqual(["queue", "smtp"]);
	});
});

describe("startSignIn with mail off", () => {
	it("connects nothing and has nothing to report or close", async () => {
		const signIn = await start({ redisUri: undefined });

		expect(createSMTPEmailConnector).not.toHaveBeenCalled();
		expect(createQueueConnector).not.toHaveBeenCalled();
		expect(await signIn.getHealthData()).toEqual({});
		expect(signIn.sendInvitation).toBeUndefined();
		await expect(signIn.stop()).resolves.toBeUndefined();
	});
});

describe("startSignIn settings", () => {
	it("passes the limits to the method", async () => {
		const signIn = await start({ deleteUserRateLimit: 9 });

		expect(signIn.rateLimits["/delete-user"]?.max).toBe(9);
		expect(signIn.rateLimits["/sign-up/email"]?.max).toBe(7);
	});

	it.each(["discord", "github"] as const)("turns on %s only with an id and a secret", async (provider) => {
		const half = await start({ [`${provider}ClientId`]: "id" });
		const whole = await start({ [`${provider}ClientId`]: "id", [`${provider}ClientSecret`]: "secret" });

		expect(half.options.socialProviders).toEqual({});
		expect(whole.options.socialProviders).toEqual({ [provider]: { clientId: "id", clientSecret: "secret" } });
	});

	it("turns on Google only with client ids and a secret", async () => {
		const google = { googleClientIds: ["web", "ios"], googleClientSecret: "secret" };

		expect((await start({ ...google, googleClientSecret: undefined })).options.socialProviders).toEqual({});
		expect((await start({ ...google, googleClientIds: [] })).options.socialProviders).toEqual({});
		expect((await start(google)).options.socialProviders).toEqual({
			google: { clientId: ["web", "ios"], clientSecret: "secret" },
		});
	});

	it("turns on Apple only with client ids, a team, a key id and the key", async () => {
		const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
		const apple = {
			appleClientIds: ["web", "app"],
			appleKeyId: "key",
			applePrivateKey: privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
			appleTeamId: "team",
		};

		for (const missing of Object.keys(apple)) {
			// biome-ignore lint/performance/noAwaitInLoops: each start reads the mocks the one before it left
			expect((await start({ ...apple, [missing]: undefined })).options.socialProviders).toEqual({});
		}
		expect((await start({ ...apple, appleClientIds: [] })).options.socialProviders).toEqual({});
		const { options } = await start(apple);
		expect(options.socialProviders.apple).toMatchObject({ clientId: ["web", "app"], clientSecret: expect.any(String) });
		const [header = "", claims = ""] = (options.socialProviders.apple?.clientSecret ?? "").split(".");
		expect(JSON.parse(Buffer.from(header, "base64url").toString())).toMatchObject({ kid: "key" });
		expect(JSON.parse(Buffer.from(claims, "base64url").toString())).toMatchObject({ iss: "team", sub: "web" });
	});

	it("turns on the browser handoff only with a return address", async () => {
		const ids = async (returnAddresses?: string[]) => (await start({ returnAddresses })).plugins.map(({ id }) => id);

		expect(await ids()).not.toContain("browser-handoff");
		expect(await ids([])).not.toContain("browser-handoff");
		expect(await ids(["com.example.app:/sign-in"])).toContain("browser-handoff");
	});
});

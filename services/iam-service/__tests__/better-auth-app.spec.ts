import { createAuditDomainRepository } from "@gentlemans-stack/audit-domain";
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { createInvitationDomainRepository, createWorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import { MongoClient } from "mongodb";
import type { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection } from "mongoose";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createIamAuth } from "../src/lib/auth";
import { createIamServiceApp } from "../src/lib/create-app";
import { createBetterAuthSignIn } from "../src/lib/sign-in/better-auth/method";
import { noAccountDeletion } from "./support/account-deletion";
import { testIdempotency } from "./support/idempotency";
import { startReplSet } from "./support/start-replset";

const BASE_URL = "http://localhost:33001";
const ORIGIN = "http://localhost:4200";
const EMAIL = "person@example.com";
const PASSWORD = "a-test-password-12345";
const APP_NAME = "test-app";
const sendMail = vi.fn();

let mongod: MongoMemoryReplSet;
let client: MongoClient;
let connection: Connection;
let app: ReturnType<typeof createIamServiceApp>;

beforeAll(async () => {
	mongod = await startReplSet();
	client = new MongoClient(mongod.getUri());
	await client.connect();
	connection = await createConnection(mongod.getUri(), { dbName: "gentlemans-stack-test" }).asPromise();
	const auth = createIamAuth({
		appName: APP_NAME,
		baseURL: BASE_URL,
		client,
		cookieCacheSeconds: 60,
		db: client.db("gentlemans-stack-test"),
		logger: { info: () => undefined },
		secret: "test-secret-test-secret-test-secret-1234",
		sessionExpiresDays: 7,
		signIn: createBetterAuthSignIn({ appName: APP_NAME, baseURL: BASE_URL, mailer: { send: sendMail } }),
		trustedOrigins: [ORIGIN],
	});
	app = createIamServiceApp({
		...noAccountDeletion,
		auth,
		cache: createCacheStore(createMemoryCacheProvider()),
		corsOrigins: [ORIGIN],
		domains: {
			audit: createAuditDomainRepository(connection, { info: () => undefined } as never),
			invitation: createInvitationDomainRepository(connection, { info: () => undefined } as never),
			workspace: createWorkspaceDomainRepository(connection, { info: () => undefined } as never),
		},
		getHealthData: undefined,
		idempotency: testIdempotency(connection),
		rateLimiter: createRateLimiter(createMemoryRateLimitProvider()),
		serviceName: "iam-service",
		serviceVersion: "0.0.1",
	});
});

afterAll(async () => {
	await connection.close();
	await client.close();
	await mongod.stop();
});

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
	app.fetch(
		new Request(`${BASE_URL}${path}`, {
			body: JSON.stringify(body),
			headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
			method: "POST",
		})
	);

// What iam-service does that only Better Auth's own sign-in has: its limits, its mails and the second factor.
describe("iam-service with Better Auth sign-in", () => {
	beforeAll(async () => {
		await post("/api/auth/sign-up/email", { email: EMAIL, name: "Person", password: PASSWORD });
	});

	it("rate limits a password change per client after five attempts in the window", async () => {
		const statuses: number[] = [];
		for (let attempt = 0; attempt < 6; attempt += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: the attempts must be sequential so the limiter counts them in order
			statuses.push((await post("/api/auth/change-password", {}, { "x-forwarded-for": "203.0.113.40" })).status);
		}

		expect(statuses.slice(0, 5).every((status) => status !== 429)).toBe(true);
		expect(statuses[5]).toBe(429);
	});

	it("rate limits sign-in per client after five attempts in the window", async () => {
		const headers = { "x-forwarded-for": "203.0.113.9" };
		const statuses: number[] = [];
		for (let attempt = 0; attempt < 6; attempt += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: the attempts must be sequential so the limiter counts them in order
			statuses.push((await post("/api/auth/sign-in/email", { email: EMAIL, password: "not-the-password-1" }, headers)).status);
		}

		expect(statuses.slice(0, 5).every((status) => status === 401)).toBe(true);
		expect(statuses[5]).toBe(429);
	});

	it.each([
		["/api/auth/request-password-reset", "resetPassword"],
		["/api/auth/send-verification-email", "verifyEmail"],
	])("hands %s to the mailer with the account's address", async (path, kind) => {
		sendMail.mockClear();

		await post(path, { email: EMAIL });

		await vi.waitFor(() => expect(sendMail).toHaveBeenCalled());
		expect(sendMail).toHaveBeenCalledWith({
			kind,
			name: expect.any(String),
			to: EMAIL,
			token: expect.any(String),
			userId: expect.any(String),
		});
	});

	it("answers a two-factor account with twoFactorRedirect and no usable session", async () => {
		const email = "native-2fa@example.com";
		const headers = { "x-forwarded-for": "203.0.113.41" };
		await post("/api/auth/sign-up/email", { email, name: "Guarded", password: PASSWORD }, headers);
		// Turning 2FA on through the API needs a TOTP code; the sign-in hook only reads this flag.
		await client
			.db("gentlemans-stack-test")
			.collection("user")
			.updateOne({ email }, { $set: { twoFactorEnabled: true } });

		const signIn = await post("/api/auth/sign-in/email", { email, password: PASSWORD }, headers);

		expect(signIn.status).toBe(200);
		expect(await signIn.json()).toMatchObject({ twoFactorRedirect: true });
		// The bearer plugin still sends set-auth-token, for the session the 2FA hook just deleted. A client must check
		// twoFactorRedirect before it keeps the token; the token itself opens nothing.
		const session = await app.fetch(
			new Request(`${BASE_URL}/api/auth/get-session`, {
				headers: { ...headers, authorization: `Bearer ${signIn.headers.get("set-auth-token") ?? ""}` },
			})
		);
		expect(((await session.json()) as { user?: unknown } | null)?.user).toBeUndefined();
	});
});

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
import { noAccountDeletion } from "./support/account-deletion";
import { testIdempotency } from "./support/idempotency";
import { startReplSet } from "./support/start-replset";
import { createTestSignIn } from "./support/test-sign-in";

const BASE_URL = "http://localhost:33001";
const ORIGIN = "http://localhost:4200";
const EMAIL = "person@example.com";
const PASSWORD = "a-test-password-12345";
const ADMIN_EMAIL = "boss@example.com";
const APP_NAME = "test-app";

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
		signIn: createTestSignIn(),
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

describe("iam-service HTTP service", () => {
	it("serves service metadata from the health route", async () => {
		const response = await app.fetch(new Request(`${BASE_URL}/`));

		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			service: { name: "iam-service", version: "0.0.1" },
			status: "ok",
		});
	});

	it("serves Better Auth's endpoints in the merged OpenAPI document", async () => {
		const response = await app.fetch(new Request(`${BASE_URL}/openapi.json`));
		const spec = (await response.json()) as { paths?: Record<string, unknown> };

		expect(response.status).toBe(200);
		expect(Object.keys(spec.paths ?? {})).toEqual(expect.arrayContaining(["/auth/sign-in/email", "/auth/get-session"]));
	});

	it("signs a user up, signs them in and reads the session back from the cookie", async () => {
		const signUp = await post("/api/auth/sign-up/email", { email: EMAIL, name: "Person", password: PASSWORD });
		expect(signUp.status).toBe(200);

		const signIn = await post("/api/auth/sign-in/email", { email: EMAIL, password: PASSWORD });
		expect(signIn.status).toBe(200);
		const cookie = signIn.headers
			.getSetCookie()
			.map((value) => value.split(";")[0])
			.join("; ");

		const session = await app.fetch(new Request(`${BASE_URL}/api/auth/get-session`, { headers: { cookie } }));
		const body = (await session.json()) as { user?: { email?: string; role?: string } };

		expect(session.status).toBe(200);
		expect(body.user?.email).toBe(EMAIL);
		expect(body.user?.role).toBe("user");
	});

	it("accepts the session token as a bearer for non-browser clients", async () => {
		const signIn = await post("/api/auth/sign-in/email", { email: EMAIL, password: PASSWORD });
		const token = signIn.headers.get("set-auth-token");
		expect(token).toBeTruthy();

		const session = await app.fetch(
			new Request(`${BASE_URL}/api/auth/get-session`, { headers: { authorization: `Bearer ${token}` } })
		);
		const body = (await session.json()) as { user?: { email?: string } };

		expect(body.user?.email).toBe(EMAIL);
	});

	it("prefixes the session cookie with the app name", async () => {
		const signIn = await post("/api/auth/sign-in/email", { email: EMAIL, password: PASSWORD });

		expect(signIn.headers.getSetCookie().some((value) => value.startsWith(`${APP_NAME}.session_token=`))).toBe(true);
	});

	describe("admin endpoints", () => {
		let adminToken: string;
		let adminId: string;
		let userToken: string;
		let userId: string;
		const ip = { "x-forwarded-for": "203.0.113.30" };
		const as = (token: string) => ({ ...ip, authorization: `Bearer ${token}` });
		const signInAs = async (email: string) => {
			const token = (await post("/api/auth/sign-in/email", { email, password: PASSWORD }, ip)).headers.get("set-auth-token") ?? "";
			const session = await app.fetch(new Request(`${BASE_URL}/api/auth/get-session`, { headers: as(token) }));
			return { id: ((await session.json()) as { user: { id: string } }).user.id, token };
		};

		beforeAll(async () => {
			await post("/api/auth/sign-up/email", { email: ADMIN_EMAIL, name: "Boss", password: PASSWORD }, ip);
			// Sign-up never grants a role; the first admin is seeded by an operator, here straight in the database.
			await client
				.db("gentlemans-stack-test")
				.collection("user")
				.updateOne({ email: ADMIN_EMAIL }, { $set: { role: "admin" } });
			({ id: adminId, token: adminToken } = await signInAs(ADMIN_EMAIL));
			({ id: userId, token: userToken } = await signInAs(EMAIL));
		});

		it.each([
			["GET", "/admin/list-users", undefined],
			["POST", "/admin/create-user", { email: "new@example.com", name: "New", password: PASSWORD }],
			["POST", "/admin/set-role", { role: "admin", userId: "admin" }],
			["POST", "/admin/ban-user", { userId: "admin" }],
			["POST", "/admin/set-user-password", { newPassword: PASSWORD, userId: "admin" }],
			["POST", "/admin/remove-user", { userId: "admin" }],
			["POST", "/admin/list-user-sessions", { userId: "admin" }],
			["POST", "/admin/revoke-user-sessions", { userId: "admin" }],
		])("refuses %s %s to a non-admin with 403", async (method, path, body) => {
			// "admin" stands for the admin's id, known only once beforeAll ran.
			const resolved = body && "userId" in body ? { ...body, userId: adminId } : body;
			const response = await app.fetch(
				new Request(`${BASE_URL}/api/auth${path}`, {
					body: resolved ? JSON.stringify(resolved) : undefined,
					headers: { "content-type": "application/json", origin: ORIGIN, ...as(userToken) },
					method,
				})
			);

			expect(response.status).toBe(403);
		});

		it("lets an admin change another user's role", async () => {
			const response = await post("/api/auth/admin/set-role", { role: "user", userId }, as(adminToken));

			expect(response.status).toBe(200);
		});

		it.each([
			["/admin/ban-user", {}, "YOU_CANNOT_BAN_YOURSELF"],
			["/admin/remove-user", {}, "YOU_CANNOT_REMOVE_YOURSELF"],
			["/admin/set-role", { role: "user" }, "CANNOT_CHANGE_OWN_ROLE"],
			["/admin/update-user", { data: { role: "user" } }, "CANNOT_CHANGE_OWN_ROLE"],
		])("refuses an admin calling %s on themselves with 400", async (path, body, code) => {
			const response = await post(`/api/auth${path}`, { ...body, userId: adminId }, as(adminToken));

			expect(response.status).toBe(400);
			expect(((await response.json()) as { code?: string }).code).toBe(code);
		});
	});

	it.each([
		["/admin/set-user-password", 5, "203.0.113.41"],
		["/admin/ban-user", 10, "203.0.113.42"],
		["/admin/remove-user", 10, "203.0.113.43"],
		["/admin/create-user", 10, "203.0.113.44"],
	])("rate limits %s per client after %i attempts in the window", async (path, max, address) => {
		const statuses: number[] = [];
		for (let attempt = 0; attempt <= max; attempt += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: the attempts must be sequential so the limiter counts them in order
			statuses.push((await post(`/api/auth${path}`, {}, { "x-forwarded-for": address })).status);
		}

		expect(statuses.slice(0, max).every((status) => status !== 429)).toBe(true);
		expect(statuses[max]).toBe(429);
	});

	describe("session checks", () => {
		const signIn = async (email: string) => {
			await post("/api/auth/sign-up/email", { email, name: "Checker", password: PASSWORD });
			const response = await post("/api/auth/sign-in/email", { email, password: PASSWORD });
			return {
				bearer: response.headers.get("set-auth-token") ?? "",
				cookie: response.headers
					.getSetCookie()
					.map((value) => value.split(";")[0])
					.join("; "),
			};
		};
		const check = (headers: Record<string, string>) =>
			app.fetch(
				// Two forwarded entries, as Cloud Run sends for a call from the web app's server.
				new Request(`${BASE_URL}/api/auth/get-session`, {
					headers: { "x-forwarded-for": "198.51.100.7, 203.0.113.60", ...headers },
				})
			);

		it("are limited per session, so one busy session does not lock out others from the same address", async () => {
			const busy = await signIn("busy@example.com");
			const other = await signIn("other@example.com");

			const answers = await Promise.all(Array.from({ length: 300 }, () => check({ cookie: busy.cookie })));
			expect(answers.every(({ status }) => status === 200)).toBe(true);

			const refused = await check({ authorization: `Bearer ${busy.bearer}` });
			expect(refused.status).toBe(429);
			expect(await refused.json()).toEqual({ message: "Too many requests. Please try again later." });
			const retryAfter = Number(refused.headers.get("retry-after"));
			expect(retryAfter).toBeGreaterThan(0);
			expect(retryAfter).toBeLessThanOrEqual(60);

			const answer = await check({ cookie: other.cookie });
			expect(answer.status).toBe(200);
			expect(((await answer.json()) as { user?: { email?: string } }).user?.email).toBe("other@example.com");
		});

		it("without a session are never refused", async () => {
			const answers = await Promise.all(Array.from({ length: 301 }, () => check({})));

			expect(answers.every(({ status }) => status === 200)).toBe(true);
		});
	});

	it("reads the address a trusted proxy appended, also without a header setting", () => {
		const behindProxy = createIamAuth({
			appName: APP_NAME,
			baseURL: BASE_URL,
			client,
			cookieCacheSeconds: 60,
			db: client.db("gentlemans-stack-test"),
			logger: { info: () => undefined },
			secret: "test-secret-test-secret-test-secret-1234",
			sessionExpiresDays: 7,
			signIn: createTestSignIn(),
			trustedOrigins: [ORIGIN],
			trustedProxies: ["127.0.0.1"],
		});

		expect(behindProxy.options.advanced?.ipAddress).toEqual({ trustedProxies: ["127.0.0.1"] });
	});

	it.each([
		["/sign-up/email", { email: "long@example.com", name: "x".repeat(101), password: PASSWORD }, "name"],
		["/update-user", { image: `https://example.com/${"x".repeat(2048)}` }, "image"],
		["/admin/update-user", { data: { name: "x".repeat(101) }, userId: "1" }, "name"],
	])("refuses overlong profile text on %s", async (path, body, field) => {
		const response = await post(`/api/auth${path}`, body, { "x-forwarded-for": "203.0.113.50" });

		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({ code: "TEXT_TOO_LONG", message: expect.stringContaining(field) });
	});

	it("accepts a name of exactly the longest length", async () => {
		const body = { email: "exact@example.com", name: "x".repeat(100), password: PASSWORD };

		expect((await post("/api/auth/sign-up/email", body, { "x-forwarded-for": "203.0.113.51" })).status).toBe(200);
	});

	it("keeps the verification token out of the request log", async () => {
		const output = vi.spyOn(console, "log");
		const info = vi.spyOn(console, "info");

		await app.fetch(new Request(`${BASE_URL}/api/auth/verify-email?token=SECRETMARK`));

		expect(JSON.stringify([output.mock.calls, info.mock.calls])).not.toContain("verify-email");
		output.mockRestore();
		info.mockRestore();
	});

	it("answers the browser preflight for a trusted origin with credentials, and refuses others", async () => {
		const preflight = (origin: string) =>
			app.fetch(
				new Request(`${BASE_URL}/api/auth/sign-in/email`, {
					headers: { "access-control-request-headers": "content-type", "access-control-request-method": "POST", origin },
					method: "OPTIONS",
				})
			);
		const trusted = await preflight(ORIGIN);
		const untrusted = await preflight("https://evil.example");

		expect(trusted.headers.get("access-control-allow-origin")).toBe(ORIGIN);
		expect(trusted.headers.get("access-control-allow-credentials")).toBe("true");
		expect(untrusted.headers.get("access-control-allow-origin")).toBeNull();
	});

	it("scopes cookies to a parent domain and reads the client IP from the configured header when told to", () => {
		const scoped = createIamAuth({
			appName: APP_NAME,
			baseURL: BASE_URL,
			client,
			clientIpHeader: "cf-connecting-ip",
			cookieCacheSeconds: 60,
			cookieDomain: "example.com",
			db: client.db("gentlemans-stack-test"),
			logger: { info: () => undefined },
			secret: "test-secret-test-secret-test-secret-1234",
			sessionExpiresDays: 7,
			signIn: createTestSignIn(),
			trustedOrigins: [ORIGIN],
			trustedProxies: ["10.0.0.0/8"],
		});

		expect(scoped.options.advanced?.crossSubDomainCookies).toEqual({ domain: "example.com", enabled: true });
		expect(scoped.options.advanced?.ipAddress).toEqual({ ipAddressHeaders: ["cf-connecting-ip"], trustedProxies: ["10.0.0.0/8"] });
	});

	it("rejects a wrong password", async () => {
		const response = await post(
			"/api/auth/sign-in/email",
			{ email: EMAIL, password: "not-the-password-1" },
			{ "x-forwarded-for": "203.0.113.20" }
		);

		expect(response.status).toBe(401);
	});
	// A native app (todo-mobile) sends no Origin, Referer, Cookie or Sec-Fetch-* headers and keeps only the bearer token.
	describe("native clients", () => {
		const NATIVE_EMAIL = "native@example.com";
		const ip = { "x-forwarded-for": "203.0.113.40" };
		const nativePost = (path: string, body: unknown, headers: Record<string, string> = {}) =>
			app.fetch(
				new Request(`${BASE_URL}${path}`, {
					body: JSON.stringify(body),
					headers: { "content-type": "application/json", ...ip, ...headers },
					method: "POST",
				})
			);
		const nativeGet = (path: string, token: string) =>
			app.fetch(new Request(`${BASE_URL}${path}`, { headers: { ...ip, authorization: `Bearer ${token}` } }));
		const sessionEmail = async (token: string) =>
			((await (await nativeGet("/api/auth/get-session", token)).json()) as { user?: { email?: string } } | null)?.user?.email;

		it("signs up and signs in without an Origin or cookie, and gets a bearer token back", async () => {
			const signUp = await nativePost("/api/auth/sign-up/email", { email: NATIVE_EMAIL, name: "Native", password: PASSWORD });
			expect(signUp.status).toBe(200);
			expect(signUp.headers.get("set-auth-token")).toBeTruthy();

			const signIn = await nativePost("/api/auth/sign-in/email", { email: NATIVE_EMAIL, password: PASSWORD });
			const token = signIn.headers.get("set-auth-token") ?? "";

			expect(signIn.status).toBe(200);
			expect(token).toBeTruthy();
			expect(await sessionEmail(token)).toBe(NATIVE_EMAIL);
		});

		it("lists workspaces with the bearer token alone", async () => {
			const token = (await nativePost("/api/auth/sign-in/email", { email: NATIVE_EMAIL, password: PASSWORD })).headers.get(
				"set-auth-token"
			);

			const workspaces = await nativeGet("/api/workspaces", token ?? "");

			expect(workspaces.status).toBe(200);
			expect(Array.isArray(await workspaces.json())).toBe(true);
		});

		it("revokes the bearer token on sign-out", async () => {
			const token =
				(await nativePost("/api/auth/sign-in/email", { email: NATIVE_EMAIL, password: PASSWORD })).headers.get("set-auth-token") ??
				"";

			const signOut = await nativePost("/api/auth/sign-out", {}, { authorization: `Bearer ${token}` });

			expect(signOut.status).toBe(200);
			expect(await sessionEmail(token)).toBeUndefined();
		});
	});
});

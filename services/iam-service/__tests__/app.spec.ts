import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createIamAuth } from "../src/lib/auth";
import { createIamServiceApp } from "../src/lib/create-app";

const BASE_URL = "http://localhost:3001";
const ORIGIN = "http://localhost:4200";
const EMAIL = "person@example.com";
const PASSWORD = "a-test-password-12345";
const ADMIN_EMAIL = "boss@example.com";
const APP_NAME = "test-app";
const logged: unknown[] = [];
const SECRET_PATTERN = /token|http/i;

let mongod: MongoMemoryReplSet;
let client: MongoClient;
let app: ReturnType<typeof createIamServiceApp>;

beforeAll(async () => {
	mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
	client = new MongoClient(mongod.getUri());
	await client.connect();
	const auth = createIamAuth({
		appName: APP_NAME,
		baseURL: BASE_URL,
		client,
		cookieCacheSeconds: 60,
		db: client.db("gentlemans-stack-test"),
		logger: { info: (event) => logged.push(event) },
		secret: "test-secret-test-secret-test-secret-1234",
		sessionExpiresDays: 7,
		trustedOrigins: [ORIGIN],
	});
	app = createIamServiceApp({
		auth,
		cache: createCacheStore(createMemoryCacheProvider()),
		corsOrigins: [ORIGIN],
		getHealthData: undefined,
		rateLimiter: createRateLimiter(createMemoryRateLimitProvider()),
		serviceName: "iam-service",
		serviceVersion: "0.0.1",
	});
});

afterAll(async () => {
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

	it("lets an admin change another user's role, and only an admin", async () => {
		await post("/api/auth/sign-up/email", { email: ADMIN_EMAIL, name: "Boss", password: PASSWORD });
		// Sign-up never grants a role; the first admin is seeded by an operator, here straight in the database.
		await client
			.db("gentlemans-stack-test")
			.collection("user")
			.updateOne({ email: ADMIN_EMAIL }, { $set: { role: "admin" } });
		const adminToken = (await post("/api/auth/sign-in/email", { email: ADMIN_EMAIL, password: PASSWORD })).headers.get(
			"set-auth-token"
		);
		const userToken = (await post("/api/auth/sign-in/email", { email: EMAIL, password: PASSWORD })).headers.get("set-auth-token");
		const userId = (
			(await (
				await app.fetch(new Request(`${BASE_URL}/api/auth/get-session`, { headers: { authorization: `Bearer ${userToken}` } }))
			).json()) as {
				user: { id: string };
			}
		).user.id;

		const asUser = await post("/api/auth/admin/set-role", { role: "admin", userId }, { authorization: `Bearer ${userToken}` });
		const asAdmin = await post("/api/auth/admin/set-role", { role: "admin", userId }, { authorization: `Bearer ${adminToken}` });

		expect(asUser.status).toBeGreaterThanOrEqual(400);
		expect(asAdmin.status).toBe(200);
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

	it("logs password-reset requests without the token or URL", async () => {
		await post("/api/auth/request-password-reset", { email: EMAIL, redirectTo: `${ORIGIN}/reset` });

		await vi.waitFor(() => expect(logged.length).toBeGreaterThan(0));
		const line = JSON.stringify(logged);
		expect(line).toContain("password-reset-requested");
		expect(line).not.toMatch(SECRET_PATTERN);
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

	it("logs verification requests without the token or URL", async () => {
		logged.length = 0;
		await post("/api/auth/send-verification-email", { callbackURL: `${ORIGIN}/`, email: EMAIL });

		await vi.waitFor(() => expect(logged.length).toBeGreaterThan(0));
		expect(JSON.stringify(logged)).toContain("email-verification-requested");
		expect(JSON.stringify(logged)).not.toMatch(SECRET_PATTERN);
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
});

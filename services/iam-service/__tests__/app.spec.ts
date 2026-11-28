import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createIamAuth } from "../src/lib/auth";
import { createIamServiceApp } from "../src/lib/create-app";

const BASE_URL = "http://localhost:3001";
const ORIGIN = "http://localhost:4200";
const EMAIL = "person@example.com";
const PASSWORD = "a-test-password-12345";

let mongod: MongoMemoryReplSet;
let client: MongoClient;
let app: ReturnType<typeof createIamServiceApp>;

beforeAll(async () => {
	mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
	client = new MongoClient(mongod.getUri());
	await client.connect();
	const auth = createIamAuth({
		baseURL: BASE_URL,
		client,
		db: client.db("gentlemans-stack-test"),
		secret: "test-secret-test-secret-test-secret-1234",
		trustedOrigins: [ORIGIN],
	});
	app = createIamServiceApp({
		auth,
		cache: createCacheStore(createMemoryCacheProvider()),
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

	it("rejects a wrong password", async () => {
		const response = await post("/api/auth/sign-in/email", { email: EMAIL, password: "not-the-password-1" });

		expect(response.status).toBe(401);
	});
});

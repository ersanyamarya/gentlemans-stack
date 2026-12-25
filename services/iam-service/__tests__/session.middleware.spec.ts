import { call, os } from "@orpc/server";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Mock } from "vitest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { IamAuth } from "../src/lib/auth";
import { createIamAuth } from "../src/lib/auth";
import type { CreateSessionMiddlewareParams, SessionMiddlewareContext } from "../src/lib/session.middleware";
import { createSessionMiddleware } from "../src/lib/session.middleware";
import { createBetterAuthSignIn } from "../src/lib/sign-in/better-auth/method";

const metrics = vi.hoisted(() => ({ authFailures: { add: vi.fn() }, invitesAccepted: { add: vi.fn() } }));
vi.mock("@gentlemans-stack/observability", () => ({ createMetrics: () => metrics, getTraceContext: () => undefined }));

const DB_NAME = "session-middleware-test";
const PASSWORD = "a-test-password-12345";

type TestContext = SessionMiddlewareContext & {
	logger: { error: Mock<(message: string, meta?: Record<string, unknown>) => void>; setUser: Mock<(userId: string) => void> };
	mailer: { send: () => undefined };
};

let mongod: MongoMemoryReplSet;
let client: MongoClient;
let auth: IamAuth;

beforeAll(async () => {
	mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
	client = new MongoClient(mongod.getUri());
	await client.connect();
	auth = createIamAuth({
		appName: "test-app",
		baseURL: "http://localhost:33001",
		client,
		cookieCacheSeconds: 60,
		db: client.db(DB_NAME),
		logger: { info: () => undefined },
		secret: "test-secret-test-secret-test-secret-1234",
		sessionExpiresDays: 7,
		signIn: createBetterAuthSignIn({ appName: "test-app", baseURL: "http://localhost:33001", mailer: { send: () => undefined } }),
		trustedOrigins: ["http://localhost:4200"],
	});
});

afterAll(async () => {
	await client.close();
	await mongod.stop();
});

const users = () => client.db(DB_NAME).collection("user");

/** Signs a new user up in process (no HTTP rate limit) and returns their id, full cookie header and bearer token. */
const signUp = async (email: string) => {
	const { headers, response } = await auth.api.signUpEmail({
		body: { email, name: "Person", password: PASSWORD },
		returnHeaders: true,
	});
	// The in-process sign-up sets each session cookie twice; like a browser's cookie jar, keep the last value per name.
	const pairs = headers.getSetCookie().map((value) => value.split(";")[0] ?? "");
	const cookie = [...new Map(pairs.map((pair) => [pair.split("=")[0], pair])).values()].join("; ");
	return { cookie, id: response.user.id, token: response.token ?? "" };
};

const createContext = (headers: Record<string, string | undefined> = {}): TestContext => ({
	headers,
	logger: { error: vi.fn(), setUser: vi.fn() },
	mailer: { send: () => undefined },
});

const authenticate = (context: TestContext, deps: CreateSessionMiddlewareParams = { auth }) =>
	call(
		os
			.$context<TestContext>()
			.use(createSessionMiddleware<TestContext>(deps))
			.handler(({ context: authed }) => authed.principal),
		undefined,
		{ context }
	);

const unauthenticated = (cause: string) => ({ code: "USER_UNAUTHENTICATED", metadata: { cause } });

describe("createSessionMiddleware", () => {
	it("resolves a cookie session to the principal and names the caller in the log", async () => {
		const { cookie, id } = await signUp("cookie@example.com");
		const context = createContext({ cookie });

		await expect(authenticate(context)).resolves.toEqual({
			claims: { email: "cookie@example.com", emailVerified: false, image: undefined, name: "Person" },
			id,
			roles: ["user"],
		});
		expect(context.logger.setUser).toHaveBeenCalledWith(id);
	});

	it("reports whether the caller's address is verified", async () => {
		const { cookie, id } = await signUp("verified-claim@example.com");
		await (await auth.$context).internalAdapter.updateUser(id, { emailVerified: true });

		await expect(authenticate(createContext({ cookie }))).resolves.toMatchObject({ claims: { emailVerified: true } });
	});

	it("resolves a bearer session through the bearer plugin", async () => {
		const { id, token } = await signUp("bearer@example.com");

		await expect(authenticate(createContext({ authorization: `Bearer ${token}` }))).resolves.toMatchObject({ id });
	});

	it("rejects a request with neither a cookie nor an authorization header as missing_token, without asking Better Auth", async () => {
		const getSession = vi.fn();

		await expect(authenticate(createContext(), { auth: { api: { getSession } } as never })).rejects.toMatchObject(
			unauthenticated("missing_token")
		);
		expect(getSession).not.toHaveBeenCalled();
		expect(metrics.authFailures.add).toHaveBeenCalledWith(0, { cause: "invalid_token" });
		expect(metrics.authFailures.add).toHaveBeenCalledWith(0, { cause: "missing_token" });
		expect(metrics.authFailures.add).toHaveBeenCalledWith(1, { cause: "missing_token" });
	});

	it.each([
		["an unknown cookie", { cookie: "test-app.session_token=not-a-session" }],
		["an unknown bearer token", { authorization: "Bearer not-a-session" }],
		["a non-bearer authorization header", { authorization: "Basic dXNlcjpwYXNz" }],
	])("rejects %s as invalid_token", async (_label, headers) => {
		await expect(authenticate(createContext(headers))).rejects.toMatchObject(unauthenticated("invalid_token"));
	});

	it("rejects an expired session as invalid_token", async () => {
		const { token } = await signUp("expired@example.com");
		const user = await users().findOne({ email: "expired@example.com" });
		await client
			.db(DB_NAME)
			.collection("session")
			.updateMany({ userId: user?._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });

		await expect(authenticate(createContext({ authorization: `Bearer ${token}` }))).rejects.toMatchObject(
			unauthenticated("invalid_token")
		);
	});

	it("rejects a banned user even while the signed cookie cache still holds their session", async () => {
		const { cookie } = await signUp("banned@example.com");
		await expect(authenticate(createContext({ cookie }))).resolves.toBeDefined();
		// Set in the database so the session stays live: the admin ban endpoint would also revoke it.
		await users().updateOne({ email: "banned@example.com" }, { $set: { banned: true } });

		expect(cookie).toContain("session_data");
		await expect(authenticate(createContext({ cookie }))).rejects.toMatchObject(unauthenticated("invalid_token"));
	});

	it.each([
		["admin", ["admin"]],
		["user", ["user"]],
		["admin, user", ["admin", "user"]],
		["", []],
	])("maps the role %j to roles %j", async (role, roles) => {
		const email = `role-${roles.join("-") || "none"}@example.com`;
		const { token } = await signUp(email);
		await users().updateOne({ email }, { $set: { role } });

		await expect(authenticate(createContext({ authorization: `Bearer ${token}` }))).resolves.toMatchObject({ roles });
	});

	it("turns a Better Auth failure into invalid_token and logs neither the error nor the credential", async () => {
		const getSession = vi.fn(() => Promise.reject(new Error("boom Bearer secret-token")));
		const context = createContext({ authorization: "Bearer secret-token", cookie: "test-app.session_token=secret-cookie" });

		await expect(authenticate(context, { auth: { api: { getSession } } as never })).rejects.toMatchObject(
			unauthenticated("invalid_token")
		);
		expect(context.logger.error).toHaveBeenCalledWith("Better Auth getSession failed", { errorName: "Error" });
	});

	it("never passes the credential to the logger", async () => {
		const { cookie, token } = await signUp("quiet@example.com");
		const contexts = [createContext({ cookie }), createContext({ authorization: `Bearer ${token}` })];
		await Promise.all(contexts.map((context) => authenticate(context)));
		const failing = createContext({ authorization: `Bearer ${token}`, cookie });
		await authenticate(failing, { auth: { api: { getSession: () => Promise.reject(new Error(token)) } } as never }).catch(
			() => undefined
		);

		const logged = JSON.stringify(
			[...contexts, failing].flatMap((context) => [context.logger.error.mock.calls, context.logger.setUser.mock.calls])
		);
		expect(logged).not.toContain(token);
		expect(logged).not.toContain(cookie);
		expect(logged).not.toContain("session_token");
	});
});

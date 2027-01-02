import type { Server } from "node:http";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { getApps } from "firebase-admin/app";
import { MongoClient, ObjectId } from "mongodb";
import type { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { IamAuth } from "../src/lib/auth";
import { createIamAuth } from "../src/lib/auth";
import { startSignIn } from "../src/lib/sign-in/firebase";
import { startReplSet } from "./support/start-replset";

// The real firebase-admin and plugin. In emulator mode the SDK takes unsigned tokens but still checks their project, expiry and
// revocation, and it looks users up on the small server below, so no emulator, credential or network is needed.
const PROJECT_ID = "demo-unit";
const BASE_URL = "http://localhost:33001";
const DB_NAME = "firebase-method-test";
const EMAIL_PATH = "/firebase-auth/sign-in-with-email";
const GOOGLE_PATH = "/firebase-auth/sign-in-with-google";
const HOUR = 3600;

type FirebaseUser = { disabled?: boolean; email?: string; localId: string; validSince?: string };

const users = new Map<string, FirebaseUser>();
/** Lookups to answer before Firebase starts failing. Undefined means it never does. */
let lookupsLeft: number | undefined;
const recordAudit = vi.fn(() => Promise.resolve());
const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
const printed = [vi.spyOn(console, "error"), vi.spyOn(console, "warn"), vi.spyOn(console, "log")];

let google: Server;
let mongod: MongoMemoryReplSet;
let client: MongoClient;
let signIn: Awaited<ReturnType<typeof startSignIn>>;
let auth: IamAuth;

const db = () => client.db(DB_NAME);
const now = () => Math.floor(Date.now() / 1000);
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** An unsigned ID token for a user Firebase knows, valid unless `claims` says otherwise. */
const idTokenFor = (user: FirebaseUser, claims: Record<string, unknown> = {}, provider = "password") =>
	[
		encode({ alg: "none", typ: "JWT" }),
		encode({
			aud: PROJECT_ID,
			auth_time: now(),
			email: user.email,
			email_verified: true,
			exp: now() + HOUR,
			firebase: { identities: {}, sign_in_provider: provider },
			iat: now(),
			iss: `https://securetoken.google.com/${PROJECT_ID}`,
			sub: user.localId,
			user_id: user.localId,
			...claims,
		}),
		"",
	].join(".");

const addUser = (user: Partial<FirebaseUser> = {}): FirebaseUser => {
	const localId = crypto.randomUUID();
	const added = { email: `${localId}@example.com`, localId, validSince: String(now() - HOUR), ...user };
	users.set(added.localId, added);
	return added;
};

const call = (path: string, { body, headers }: { body?: unknown; headers?: Record<string, string> } = {}) =>
	auth.handler(
		new Request(`${BASE_URL}/api/auth${path}`, {
			body: body === undefined ? undefined : JSON.stringify(body),
			headers: { "content-type": "application/json", ...headers },
			method: body === undefined ? "GET" : "POST",
		})
	);

const post = (idToken: unknown, path = EMAIL_PATH) => call(path, { body: { idToken } });

const signedIn = async (idToken: string, path = EMAIL_PATH) => {
	const response = await post(idToken, path);
	if (response.status !== 200) {
		throw new Error(`The sign-in was refused: ${response.status}`);
	}
	return (await response.json()) as { session: { expiresAt: string; token: string }; user: { id: string } };
};

const sessionOf = async (token: string) => {
	const response = await call("/get-session", { headers: { authorization: `Bearer ${token}` } });
	return ((await response.json()) as { user: { email: string; id: string } } | null)?.user;
};

const setSessionAge = (token: string, createdAt: Date) => db().collection("session").updateOne({ token }, { $set: { createdAt } });

/** What a refused request may leave behind: nothing that signs anyone in. */
const NO_WAY_IN = { cookies: [], ok: false, sessions: 0, token: null };
const NOBODY_NEW = { ...NO_WAY_IN, accounts: 0, audits: 0, users: 0 };

const leftBy = async ({ headers, ok }: Response) => ({
	accounts: await db().collection("account").countDocuments(),
	audits: recordAudit.mock.calls.length,
	cookies: headers.getSetCookie(),
	ok,
	sessions: await db().collection("session").countDocuments(),
	token: headers.get("set-auth-token"),
	users: await db().collection("user").countDocuments(),
});

beforeAll(async () => {
	google = createServer((request, response) => {
		let text = "";
		request.on("data", (chunk) => {
			text += chunk;
		});
		request.on("end", () => {
			response.setHeader("content-type", "application/json");
			if (lookupsLeft === 0) {
				response.statusCode = 400;
				response.end(JSON.stringify({ error: { message: "PROJECT_NOT_FOUND" } }));
				return;
			}
			lookupsLeft = lookupsLeft === undefined ? undefined : lookupsLeft - 1;
			const { localId } = JSON.parse(text) as { localId: string[] };
			const user = users.get(localId[0] as string);
			response.end(JSON.stringify(user ? { users: [user] } : {}));
		});
	});
	await new Promise<void>((resolve) => {
		google.listen(0, "127.0.0.1", resolve);
	});
	vi.stubEnv("FIREBASE_AUTH_EMULATOR_HOST", `127.0.0.1:${(google.address() as AddressInfo).port}`);

	mongod = await startReplSet();
	client = new MongoClient(mongod.getUri());
	await client.connect();
}, 60_000);

beforeEach(async () => {
	vi.clearAllMocks();
	users.clear();
	lookupsLeft = undefined;
	await Promise.all(["account", "rateLimit", "session", "user"].map((name) => db().collection(name).deleteMany({})));
	// Built for every test, so the mutation check can tell which tests cover the options.
	signIn = await startSignIn({
		appName: "test-app",
		baseURL: BASE_URL,
		config: { accountRestoreDays: 30, emulatorHost: undefined, projectId: PROJECT_ID, usesEmulator: true },
		logger: logger as never,
		rateLimiter: {} as never,
	});
	auth = createIamAuth({
		appName: "test-app",
		auditRepository: { record: recordAudit },
		baseURL: BASE_URL,
		client,
		clientIpHeader: "x-test-ip",
		cookieCacheSeconds: 60,
		db: db(),
		logger,
		secret: "test-secret-test-secret-test-secret-1234",
		sessionExpiresDays: 2,
		signIn,
		trustedOrigins: ["http://localhost:4200"],
	});
	vi.clearAllMocks();
});

afterEach(async () => {
	await signIn.stop();
});

afterAll(async () => {
	vi.unstubAllEnvs();
	await client.close();
	await mongod.stop();
	google.close();
});

describe("a Firebase token that becomes a session", () => {
	it.each([
		["password", EMAIL_PATH],
		["google.com", GOOGLE_PATH],
		["apple.com", GOOGLE_PATH],
	])("signs a %s user in and records it", async (provider, path) => {
		const user = addUser();

		const { session, user: signedInUser } = await signedIn(idTokenFor(user, {}, provider), path);

		expect(await sessionOf(session.token)).toMatchObject({ email: user.email });
		expect(recordAudit).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ action: "signed_in", actor: expect.objectContaining({ id: signedInUser.id }) })
		);
	});

	it("follows the service's session length, not the plugin's", async () => {
		const { session } = await signedIn(idTokenFor(addUser()));

		const days = (Date.parse(session.expiresAt) - Date.now()) / 86_400_000;
		expect(days).toBeGreaterThan(1.9);
		expect(days).toBeLessThanOrEqual(2);
	});

	it("looks the person up only once on a first sign-in, which has no old sessions", async () => {
		lookupsLeft = 1;

		await signedIn(idTokenFor(addUser()));

		expect(lookupsLeft).toBe(0);
	});

	it("never stores the ID token, on the first sign-in or a later one", async () => {
		const user = addUser();
		const accounts = db().collection("account");

		await signedIn(idTokenFor(user));
		expect(await accounts.findOne({ accountId: user.localId })).toMatchObject({
			_id: expect.any(ObjectId),
			idToken: null,
			providerId: "firebase",
		});
		await signedIn(idTokenFor(user));

		expect(await accounts.find({ idToken: { $ne: null } }).toArray()).toEqual([]);
		expect(await accounts.countDocuments()).toBe(1);
	});
});

describe("first sign-ins that arrive together", () => {
	it("leave one person with one linked account, who can sign in again", async () => {
		// The request that loses the race fails on the database, which Better Auth prints itself.
		printed[0]?.mockImplementation(() => undefined);
		const idToken = idTokenFor(addUser());

		const responses = await Promise.all([post(idToken), post(idToken), post(idToken)]);

		expect(responses.map(({ status }) => status)).toContain(200);
		expect((await post(idToken)).status).toBe(200);
		expect(await leftBy(await post(idToken))).toMatchObject({ accounts: 1, users: 1 });
	});
});

describe("a Firebase token that is refused", () => {
	it.each([
		["phone", {}],
		["anonymous", { email: undefined }],
		["custom", {}],
		["github.com", {}],
		["password", { email_verified: false }],
		["password", { email_verified: undefined }],
		["password", { email: undefined }],
		["password", { exp: 1000, iat: 900 }],
		["password", { aud: "another-project" }],
		["password", { iss: "https://securetoken.google.com/another-project" }],
		["password", { firebase: { sign_in_provider: "password", tenant: "tenant-1" } }],
	])("gives a %s token with %j no session and no user", async (provider, claims) => {
		const idToken = idTokenFor(addUser(), claims, provider);

		for (const path of [EMAIL_PATH, GOOGLE_PATH]) {
			// biome-ignore lint/performance/noAwaitInLoops: one door at a time, so a failure names it
			const response = await post(idToken, path);
			expect(response.status).toBe(401);
			expect(await response.json()).toEqual({ message: "Firebase token verification failed" });
			expect(await leftBy(response)).toEqual(NOBODY_NEW);
		}
	});

	it("refuses a token from before the person's tokens were revoked", async () => {
		const user = addUser({ validSince: String(now()) });

		expect(await leftBy(await post(idTokenFor(user, { auth_time: now() - 60 })))).toEqual(NOBODY_NEW);
		expect(logger.warn).toHaveBeenCalledWith({ code: "auth/id-token-revoked", message: "Firebase sign-in refused" });
	});

	it("refuses a disabled user and one Firebase no longer has", async () => {
		expect(await leftBy(await post(idTokenFor(addUser({ disabled: true }))))).toEqual(NOBODY_NEW);
		expect(await leftBy(await post(idTokenFor({ email: "gone@example.com", localId: "gone" })))).toEqual(NOBODY_NEW);
	});

	it.each([
		["not-a-token", 401],
		["a.b.c", 401],
		["", 400],
		[7, 400],
		[null, 400],
		[{ $ne: null }, 400],
		[["x"], 400],
	])("refuses the malformed token %j", async (idToken, status) => {
		const response = await post(idToken);

		expect(response.status).toBe(status);
		expect(await leftBy(response)).toEqual(NOBODY_NEW);
	});

	it.each([null, [], {}, "text", { email: "ada@example.com", password: "a-test-password-12345" }])(
		"answers 400 to the body %j on both endpoints",
		async (body) => {
			for (const path of [EMAIL_PATH, GOOGLE_PATH]) {
				// biome-ignore lint/performance/noAwaitInLoops: one door at a time, so a failure names it
				const response = await call(path, { body });
				expect(response.status).toBe(400);
				expect(await response.json()).toEqual({ message: "idToken is required" });
				expect(await leftBy(response)).toEqual(NOBODY_NEW);
			}
		}
	);

	it("refuses a banned person", async () => {
		const user = addUser();
		const { user: person } = await signedIn(idTokenFor(user));
		await db().collection("session").deleteMany({});
		await db()
			.collection("user")
			.updateOne({ _id: new ObjectId(person.id) }, { $set: { banned: true } });

		expect(await leftBy(await post(idTokenFor(user)))).toMatchObject(NO_WAY_IN);
	});

	it("keeps tokens, claims and SDK errors out of the answer and every log", async () => {
		const user = addUser();
		const refused = [
			idTokenFor(user, { aud: "leaky-project" }),
			idTokenFor(user, { exp: 1000, iat: 900 }),
			idTokenFor(user, {}, "phone"),
		];
		const responses = await Promise.all(refused.map((idToken) => post(idToken)));
		lookupsLeft = 0;
		responses.push(await post(idTokenFor(user)));

		const answers = await Promise.all(responses.map((response) => response.text()));
		const logs = JSON.stringify([logger.error.mock.calls, logger.info.mock.calls, logger.warn.mock.calls]);
		for (const text of [...answers, logs]) {
			expect(text).not.toContain("eyJ");
			expect(text).not.toContain("leaky-project");
			expect(text).not.toContain(user.localId);
			expect(text).not.toContain("stack");
		}
		expect(logger.warn).toHaveBeenCalledTimes(3);
		// One error for the lookup that failed: the plugin's own line for each refusal is dropped.
		expect(logger.error).toHaveBeenCalledExactlyOnceWith({
			code: expect.any(String),
			message: "Firebase could not check a sign-in token",
		});
		for (const spy of printed) {
			expect(spy).not.toHaveBeenCalled();
		}
	});
});

describe("sessions from before a password reset", () => {
	it("end at the next sign-in, while newer ones and the new one stay", async () => {
		const reset = now() - 60;
		const user = addUser();
		const old = await signedIn(idTokenFor(user));
		const sameSecond = await signedIn(idTokenFor(user));
		const newer = await signedIn(idTokenFor(user));
		await setSessionAge(old.session.token, new Date((reset - 600) * 1000));
		await setSessionAge(sameSecond.session.token, new Date(reset * 1000 + 999));
		await setSessionAge(newer.session.token, new Date((reset + 1) * 1000));
		addUser({ ...user, validSince: String(reset) });

		const latest = await signedIn(idTokenFor(user));

		expect(await sessionOf(old.session.token)).toBeUndefined();
		expect(await sessionOf(sameSecond.session.token)).toBeUndefined();
		expect(await sessionOf(newer.session.token)).toBeDefined();
		expect(await sessionOf(latest.session.token)).toBeDefined();
		expect(logger.info).toHaveBeenCalledWith({ count: 2, message: "Ended sessions from before a Firebase token reset" });
	});

	it("never end the new session, even when the reset is in this very second", async () => {
		const user = addUser();
		const old = await signedIn(idTokenFor(user));
		await setSessionAge(old.session.token, new Date(Date.now() - 60_000));
		// Ahead of this clock, as Firebase's can be: a cleanup after the sign-in would end the new session too.
		addUser({ ...user, validSince: String(now() + 30) });

		const latest = await signedIn(idTokenFor(user, { auth_time: now() + 30 }));

		expect(await sessionOf(old.session.token)).toBeUndefined();
		expect(await sessionOf(latest.session.token)).toBeDefined();
	});

	it("leave other people's sessions alone", async () => {
		const other = await signedIn(idTokenFor(addUser()));
		const user = addUser();
		await signedIn(idTokenFor(user));
		await setSessionAge(other.session.token, new Date(0));
		addUser({ ...user, validSince: String(now()) });

		await signedIn(idTokenFor(user));

		expect(await sessionOf(other.session.token)).toBeDefined();
	});

	it("stay when Firebase never invalidated the person's tokens", async () => {
		const user = addUser({ validSince: undefined });
		const first = await signedIn(idTokenFor(user));
		await setSessionAge(first.session.token, new Date(0));

		await signedIn(idTokenFor(user));

		expect(await sessionOf(first.session.token)).toBeDefined();
		expect(logger.info).not.toHaveBeenCalled();
	});

	it("stop the sign-in when they can't be checked: no new session, and a 503", async () => {
		const user = addUser();
		await signedIn(idTokenFor(user));
		recordAudit.mockClear();
		// The token check may pass, the lookup for the cleanup fails.
		lookupsLeft = 1;

		const response = await post(idTokenFor(user));

		expect(response.status).toBe(503);
		expect(await response.json()).toEqual({
			code: "SIGN_IN_UNAVAILABLE",
			message: "Sign-in is not available right now. Try again.",
		});
		expect(response.headers.get("set-auth-token")).toBeNull();
		expect(response.headers.getSetCookie()).toEqual([]);
		expect(await db().collection("session").countDocuments()).toBe(1);
		expect(recordAudit).not.toHaveBeenCalled();
		expect(logger.error).toHaveBeenCalledExactlyOnceWith({
			code: expect.stringContaining("auth/"),
			message: "Firebase sign-in stopped",
			step: "end_old_sessions",
		});
	});
});

describe("an email address that changed hands", () => {
	it.each([
		["with another address", "moved@example.com"],
		["without one", undefined],
	])("does not open the earlier owner's account while they still use Firebase %s", async (_name, email) => {
		const owner = addUser({ email: "shared@example.com" });
		await signedIn(idTokenFor(owner));
		await db().collection("session").deleteMany({});
		addUser({ ...owner, email });

		const response = await post(idTokenFor(addUser({ email: "shared@example.com" })));

		expect(response.status).toBe(409);
		expect(await response.json()).toMatchObject({ code: "EMAIL_IN_USE" });
		expect(await leftBy(response)).toMatchObject(NO_WAY_IN);
		expect(await db().collection("account").countDocuments()).toBe(1);
		expect(logger.warn).toHaveBeenCalledWith({ message: "Firebase sign-in refused", reason: "email_moved" });
	});

	it("lets the earlier owner keep signing in after moving to another address", async () => {
		const owner = addUser();
		const first = await signedIn(idTokenFor(owner));
		const moved = addUser({ ...owner, email: "moved@example.com" });

		expect((await signedIn(idTokenFor(moved))).user.id).toBe(first.user.id);
	});

	it.each([
		["was deleted in Firebase and registered again", (owner: FirebaseUser) => users.delete(owner.localId)],
		["has a second Firebase user with the same address", (owner: FirebaseUser) => addUser({ ...owner, email: "Same@Example.com" })],
	])("links a person who %s", async (_name, change) => {
		const owner = addUser({ email: "same@example.com" });
		const first = await signedIn(idTokenFor(owner));
		change(owner);

		const second = await signedIn(idTokenFor(addUser({ email: "SAME@example.com" })));

		expect(second.user.id).toBe(first.user.id);
	});

	it("stops the sign-in when the linked account can't be checked", async () => {
		await signedIn(idTokenFor(addUser({ email: "same@example.com" })));
		await db().collection("session").deleteMany({});
		const second = addUser({ email: "same@example.com" });
		lookupsLeft = 1;

		const response = await post(idTokenFor(second));

		expect(response.status).toBe(503);
		expect(await leftBy(response)).toMatchObject(NO_WAY_IN);
		expect(await db().collection("account").countDocuments()).toBe(1);
		expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ step: "check_linked_account" }));
	});
});

describe("what an admin does besides", () => {
	const admin = async () => {
		const { session, user } = await signedIn(idTokenFor(addUser()));
		await db()
			.collection("user")
			.updateOne({ _id: new ObjectId(user.id) }, { $set: { role: "admin" } });
		return { authorization: `Bearer ${session.token}` };
	};

	it("still starts an impersonation, which is a session without a Firebase token", async () => {
		const headers = await admin();
		const person = await signedIn(idTokenFor(addUser()));

		const response = await call("/admin/impersonate-user", { body: { userId: person.user.id }, headers });

		expect(response.status).toBe(200);
		expect(await sessionOf(person.session.token)).toBeDefined();
	});

	it("still adds a person, whose own rows are not taken for Firebase ones", async () => {
		const body = { data: { emailVerified: true }, email: "new@example.com", name: "New", password: "a-test-password-12345" };
		const created = await call("/admin/create-user", { body, headers: await admin() });
		expect(created.status).toBe(200);
		// Enough for the token check alone: a lookup of the password row would fail.
		lookupsLeft = 1;

		const { user } = await signedIn(idTokenFor(addUser({ email: "new@example.com" })));

		expect(user.id).toBe(((await created.json()) as { user: { id: string } }).user.id);
	});
});

describe("the other doors", () => {
	// Every endpoint, so an update of Better Auth or the plugin that adds one fails here until someone has looked at it.
	it("leaves exactly these endpoints open", () => {
		const paths = Object.values(auth.api).flatMap(({ path }) => path ?? []);
		const { disabledPaths } = signIn.options;

		expect(disabledPaths.filter((path) => !(paths as string[]).includes(path))).toEqual([]);
		expect([...new Set(paths as string[])].filter((path) => !disabledPaths.includes(path)).sort()).toEqual([
			"/admin/ban-user",
			"/admin/create-user",
			"/admin/get-user",
			"/admin/has-permission",
			"/admin/impersonate-user",
			"/admin/list-user-sessions",
			"/admin/list-users",
			"/admin/remove-user",
			"/admin/revoke-user-session",
			"/admin/revoke-user-sessions",
			"/admin/set-role",
			"/admin/stop-impersonating",
			"/admin/unban-user",
			"/admin/update-user",
			"/callback/:id",
			"/error",
			EMAIL_PATH,
			GOOGLE_PATH,
			"/get-session",
			"/list-accounts",
			"/list-sessions",
			"/ok",
			"/open-api/generate-schema",
			"/reference",
			"/reset-password/:token",
			"/revoke-other-sessions",
			"/revoke-session",
			"/revoke-sessions",
			"/sign-out",
			"/update-session",
			"/update-user",
		]);
	});

	it.each([
		["/sign-up/email", { email: "a@example.com", name: "A", password: "a-test-password-12345" }],
		["/sign-in/email", { email: "a@example.com", password: "a-test-password-12345" }],
		["/sign-in/social", { idToken: { token: "x" }, provider: "google" }],
		["/firebase-auth/sign-in-with-phone", { idToken: "x" }],
		["/firebase-auth/send-password-reset", { email: "a@example.com" }],
		["/firebase-auth/confirm-password-reset", { newPassword: "x", oobCode: "x" }],
		["/firebase-auth/verify-password-reset-code", { oobCode: "x" }],
	])("answers 404 to %s, however the path is written", async (path, body) => {
		const variants = [path, `${path}/`, `/${path}`, path.replaceAll("/", "//"), path.replace("sign", "%73ign"), path.toUpperCase()];
		const responses = await Promise.all(variants.map((variant) => call(variant, { body })));

		expect(responses.map(({ status }) => status)).toEqual(variants.map(() => 404));
		expect(await db().collection("user").countDocuments()).toBe(0);
	});

	it("gives an OAuth callback no session", async () => {
		expect(await leftBy(await call("/callback/google?code=x&state=y"))).toEqual(NOBODY_NEW);
	});

	it.each([EMAIL_PATH, GOOGLE_PATH])("limits %s to ten requests a minute per client IP", async (path) => {
		const attempt = (ip: string) => call(path, { body: { idToken: "bad" }, headers: { "x-test-ip": ip } });
		const statuses: number[] = [];
		for (let index = 0; index < 11; index += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: the limit counts requests in order
			statuses.push((await attempt("203.0.113.1")).status);
		}

		expect(statuses).toEqual([...Array.from({ length: 10 }, () => 401), 429]);
		expect((await attempt("203.0.113.2")).status).toBe(401);
	});
});

describe("startSignIn for Firebase", () => {
	const start = (config: { projectId: string; usesEmulator: boolean }) =>
		startSignIn({
			appName: "a",
			baseURL: BASE_URL,
			config: { accountRestoreDays: 30, emulatorHost: undefined, ...config },
			logger: logger as never,
			rateLimiter: {} as never,
		});

	it("warns while the emulator is on, and has no health data of its own", async () => {
		const started = await start({ projectId: PROJECT_ID, usesEmulator: true });

		expect(logger.warn).toHaveBeenCalledExactlyOnceWith({ message: expect.stringContaining("Auth emulator") });
		expect(await started.getHealthData()).toEqual({});
	});

	it("does not warn without it", async () => {
		await start({ projectId: PROJECT_ID, usesEmulator: false });

		expect(logger.warn).not.toHaveBeenCalled();
	});

	it("closes its Firebase app on stop, and starts again for another project", async () => {
		await signIn.stop();
		expect(getApps()).toEqual([]);

		signIn = await start({ projectId: "demo-other", usesEmulator: true });

		expect(getApps().map(({ options }) => options.projectId)).toEqual(["demo-other"]);
	});

	it("sends Better Auth's own log lines to our logger, without their arguments", () => {
		const log: (level: "debug" | "error", message: string, ...details: unknown[]) => void = signIn.options.logger.log;

		log("error", "Something failed", new Error("secret"));
		log("debug", "Detail");

		expect(logger.error).toHaveBeenCalledExactlyOnceWith({ message: "Something failed" });
		expect(logger.info).toHaveBeenCalledExactlyOnceWith({ message: "Detail" });
	});
});

import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { admin, bearer } from "better-auth/plugins";
import { firebaseAuthPlugin } from "better-auth-firebase-auth";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { MongoClient } from "mongodb";
import type { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, beforeAll, describe, expect, it as test } from "vitest";
import { startReplSet } from "./support/start-replset";

// Needs the Firebase Auth emulator: `pnpm infra:firebase`, then set FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099.
const EMULATOR = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const PROJECT_ID = "demo-gentlemans-stack";
const BASE_URL = "http://localhost:33001";
const ORIGIN = "http://localhost:4200";
const PASSWORD = "a-test-password-12345";

/** Unique per run, so a long-running emulator never hands back an earlier run's user. */
const address = (name: string) => `${name}-${crypto.randomUUID()}@gmail.com`;

describe.skipIf(!EMULATOR)("Firebase sign-in through better-auth-firebase-auth", () => {
	let mongod: MongoMemoryReplSet;
	let client: MongoClient;

	const createAuth = () => {
		const app = initializeApp({ projectId: PROJECT_ID }, crypto.randomUUID());
		const firebaseAdminAuth = getAuth(app);
		const db = client.db("firebase-sign-in-test");
		const auth = betterAuth({
			baseURL: BASE_URL,
			database: mongodbAdapter(db, { client }),
			emailAndPassword: { enabled: true },
			plugins: [admin(), bearer(), firebaseAuthPlugin({ firebaseAdminAuth })],
			rateLimit: { enabled: false },
			secret: "test-secret-test-secret-test-secret-1234",
			trustedOrigins: [ORIGIN],
		});
		return { app, auth, firebaseAdminAuth };
	};

	let setup: ReturnType<typeof createAuth>;

	beforeAll(async () => {
		mongod = await startReplSet();
		client = new MongoClient(mongod.getUri());
		await client.connect();
		setup = createAuth();
	});

	afterAll(async () => {
		await deleteApp(setup.app);
		await client.close();
		await mongod.stop();
	});

	const emulator = async (method: string, body: Record<string, unknown>) => {
		const response = await fetch(`http://${EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:${method}?key=fake-key`, {
			body: JSON.stringify({ returnSecureToken: true, ...body }),
			headers: { "content-type": "application/json" },
			method: "POST",
		});
		if (!response.ok) {
			throw new Error(`The emulator refused ${method}: ${response.status}`);
		}
		return (await response.json()) as { idToken: string; localId: string };
	};

	const emailUser = async (email: string, { verified }: { verified: boolean }) => {
		const created = await emulator("signUp", { email, password: PASSWORD });
		if (!verified) {
			return created;
		}
		await setup.firebaseAdminAuth.updateUser(created.localId, { emailVerified: true });
		return await emulator("signInWithPassword", { email, password: PASSWORD });
	};

	const googleUser = (email: string) =>
		emulator("signInWithIdp", {
			postBody: new URLSearchParams({
				id_token: JSON.stringify({ email, email_verified: true, sub: crypto.randomUUID() }),
				providerId: "google.com",
			}).toString(),
			requestUri: "http://localhost",
		});

	const call = (path: string, init: { body?: unknown; headers?: Record<string, string> } = {}) =>
		setup.auth.handler(
			new Request(`${BASE_URL}/api/auth${path}`, {
				body: init.body ? JSON.stringify(init.body) : undefined,
				headers: { "content-type": "application/json", origin: ORIGIN, ...init.headers },
				method: init.body ? "POST" : "GET",
			})
		);

	const signIn = (method: "email" | "google", idToken: string) =>
		call(`/firebase-auth/sign-in-with-${method}`, { body: { idToken } });

	const sessionToken = async (response: Response) => ((await response.json()) as { session: { token: string } }).session.token;

	const sessionUser = async (token: string) => {
		const response = await call("/get-session", { headers: { authorization: `Bearer ${token}` } });
		return ((await response.json()) as { user?: { email: string; id: string } } | null)?.user;
	};

	test("turns a verified email token into a session that works as a bearer", async () => {
		const email = address("email");
		const { idToken } = await emailUser(email, { verified: true });

		const response = await signIn("email", idToken);

		expect(response.status).toBe(200);
		expect(await sessionUser(await sessionToken(response))).toMatchObject({ email });
	});

	test("turns a Google token into a session that works as a bearer", async () => {
		const email = address("google");
		const { idToken } = await googleUser(email);

		const response = await signIn("google", idToken);

		expect(response.status).toBe(200);
		expect(await sessionUser(await sessionToken(response))).toMatchObject({ email });
	});

	test("shows set-auth-token to a trusted browser origin", async () => {
		const { idToken } = await googleUser(address("browser"));

		const response = await signIn("google", idToken);

		expect(response.headers.get("access-control-expose-headers")).toContain("set-auth-token");
		expect(await sessionUser(response.headers.get("set-auth-token") as string)).toBeDefined();
	});

	test("keeps an unverified Firebase email out of an existing account", async () => {
		const email = address("owner");
		await call("/sign-up/email", { body: { email, name: "Owner", password: PASSWORD } });
		const { idToken } = await emailUser(email, { verified: false });

		const response = await signIn("email", idToken);

		expect(response.status).toBe(401);
		expect(response.headers.get("set-auth-token")).toBeNull();
	});

	test("keeps a verified Firebase email out of an account that never proved the address", async () => {
		const email = address("squatter");
		await call("/sign-up/email", { body: { email, name: "Squatter", password: PASSWORD } });
		const { idToken } = await emailUser(email, { verified: true });

		const response = await signIn("email", idToken);

		expect(response.status).toBe(401);
		expect(response.headers.get("set-auth-token")).toBeNull();
	});

	test("gives a banned user no session", async () => {
		const { idToken } = await googleUser(address("banned"));
		const first = (await (await signIn("google", idToken)).json()) as { user: { id: string } };
		const context = await setup.auth.$context;
		await context.internalAdapter.updateUser(first.user.id, { banned: true });

		const response = await signIn("google", idToken);

		expect(response.ok).toBe(false);
		expect(response.headers.get("set-auth-token")).toBeNull();
	});
});

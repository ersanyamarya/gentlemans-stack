import { createAuditDomainRepository } from "@gentlemans-stack/audit-domain";
import type { IntentMeta, RequireIntentContext } from "@gentlemans-stack/auth-iam";
import { createIamSessionAuthProvider, createRequireIntent } from "@gentlemans-stack/auth-iam";
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import {
	createInvitationDomainRepository,
	createWorkspaceDomainRepository,
	getWorkspaceModel,
} from "@gentlemans-stack/workspace-domain";
import type { WorkspaceIntent, WorkspaceRole } from "@gentlemans-stack/workspace-model";
import { isRoleAllowed } from "@gentlemans-stack/workspace-model";
import { call, os } from "@orpc/server";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection } from "mongoose";
import { afterAll, beforeAll, describe, expect, it as test } from "vitest";
import { createIamAuth } from "../src/lib/auth";
import { createIamServiceApp } from "../src/lib/create-app";
import { createFirebaseSignIn } from "../src/lib/sign-in/firebase/method";
import { testIdempotency } from "./support/idempotency";

// The whole service with Firebase sign-in, against the Auth emulator: `pnpm infra:firebase`, then set the host below.
const EMULATOR = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const PROJECT_ID = "demo-gentlemans-stack";
const BASE_URL = "http://localhost:33001";
const DB_NAME = "firebase-app-test";
const PASSWORD = "a-test-password-12345";

const silent = { error: () => undefined, info: () => undefined, warn: () => undefined };

/** Unique per run, so a long-running emulator never hands back an earlier run's user. */
const address = (name: string) => `${name}-${crypto.randomUUID()}@gmail.com`;

type Person = { id: string; token: string };

describe.skipIf(!EMULATOR)("iam-service with Firebase sign-in", () => {
	let mongod: MongoMemoryReplSet;
	let client: MongoClient;
	let connection: Connection;
	let firebaseApp: ReturnType<typeof initializeApp>;
	let auth: ReturnType<typeof createIamAuth>;
	let app: ReturnType<typeof createIamServiceApp>;

	beforeAll(async () => {
		mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
		client = new MongoClient(mongod.getUri());
		await client.connect();
		connection = await createConnection(mongod.getUri(), { dbName: DB_NAME }).asPromise();
		firebaseApp = initializeApp({ projectId: PROJECT_ID }, crypto.randomUUID());
		const audit = createAuditDomainRepository(connection, silent as never);
		auth = createIamAuth({
			appName: "test-app",
			auditRepository: audit,
			baseURL: BASE_URL,
			client,
			cookieCacheSeconds: 60,
			db: client.db(DB_NAME),
			logger: silent,
			secret: "test-secret-test-secret-test-secret-1234",
			sessionExpiresDays: 7,
			signIn: createFirebaseSignIn({ firebaseAuth: getAuth(firebaseApp), logger: silent }),
			trustedOrigins: ["http://localhost:4200"],
		});
		app = createIamServiceApp({
			auth,
			cache: createCacheStore(createMemoryCacheProvider()),
			corsOrigins: ["http://localhost:4200"],
			domains: {
				audit,
				invitation: createInvitationDomainRepository(connection, silent as never),
				workspace: createWorkspaceDomainRepository(connection, silent as never),
			},
			getHealthData: undefined,
			idempotency: testIdempotency(connection),
			rateLimiter: createRateLimiter(createMemoryRateLimitProvider()),
			serviceName: "iam-service",
			serviceVersion: "0.0.1",
		});
	}, 60_000);

	afterAll(async () => {
		await deleteApp(firebaseApp);
		await connection.close();
		await client.close();
		await mongod.stop();
	});

	const emulator = async (path: string, body: Record<string, unknown>) => {
		const response = await fetch(`http://${EMULATOR}/identitytoolkit.googleapis.com/v1/${path}?key=fake-key`, {
			body: JSON.stringify(body),
			headers: { "content-type": "application/json" },
			method: "POST",
		});
		if (!response.ok) {
			throw new Error(`The emulator refused ${path}: ${response.status}`);
		}
		return (await response.json()) as { idToken: string; localId: string };
	};

	const providerUser = (providerId: "apple.com" | "google.com", email: string) =>
		emulator("accounts:signInWithIdp", {
			postBody: new URLSearchParams({
				id_token: JSON.stringify({ email, email_verified: true, sub: crypto.randomUUID() }),
				providerId,
			}).toString(),
			requestUri: "http://localhost",
			returnSecureToken: true,
		});

	const passwordSignIn = (email: string, password: string) =>
		emulator("accounts:signInWithPassword", { email, password, returnSecureToken: true });

	/** The reset a person does from the mail Firebase sends them. */
	const resetPassword = async (email: string, newPassword: string) => {
		await emulator("accounts:sendOobCode", { email, requestType: "PASSWORD_RESET" });
		const response = await fetch(`http://${EMULATOR}/emulator/v1/projects/${PROJECT_ID}/oobCodes`);
		const { oobCodes } = (await response.json()) as { oobCodes: { email: string; oobCode: string }[] };
		const oobCode = oobCodes.filter((code) => code.email === email).at(-1)?.oobCode;
		await emulator("accounts:resetPassword", { newPassword, oobCode });
	};

	const request = (method: string, path: string, { body, token }: { body?: unknown; token?: string } = {}) =>
		app.fetch(
			new Request(`${BASE_URL}${path}`, {
				body: body === undefined ? undefined : JSON.stringify(body),
				headers: {
					"content-type": "application/json",
					origin: "http://localhost:4200",
					...(token ? { authorization: `Bearer ${token}` } : {}),
				},
				method,
			})
		);

	const signIn = async (method: "email" | "google", idToken: string): Promise<Person> => {
		const response = await request("POST", `/api/auth/firebase-auth/sign-in-with-${method}`, { body: { idToken } });
		if (!response.ok) {
			throw new Error(`Sign-in was refused: ${response.status}`);
		}
		const { session, user } = (await response.json()) as { session: { token: string }; user: { id: string } };
		return { id: user.id, token: session.token };
	};

	const sessionUser = async (token: string) => {
		const response = await request("GET", "/api/auth/get-session", { token });
		return ((await response.json()) as { user?: { email: string; id: string } } | null)?.user;
	};

	const auditActions = async (userId: string) =>
		(await connection.collection("audit_events").find({ "actor.id": userId }).toArray()).map(({ action }) => action);

	test("signs in an Apple user through the Google endpoint and records it", async () => {
		const email = address("apple");
		const { idToken } = await providerUser("apple.com", email);

		const person = await signIn("google", idToken);

		expect(await sessionUser(person.token)).toMatchObject({ email });
		expect(await auditActions(person.id)).toEqual(["signed_in"]);
	});

	test("ends a session from before a password reset at the next sign-in", async () => {
		const email = address("reset");
		const { localId } = await emulator("accounts:signUp", { email, password: PASSWORD, returnSecureToken: true });
		await getAuth(firebaseApp).updateUser(localId, { emailVerified: true });
		const before = await signIn("email", (await passwordSignIn(email, PASSWORD)).idToken);

		await resetPassword(email, "another-test-password-12345");
		expect(await sessionUser(before.token)).toBeDefined();
		const after = await signIn("email", (await passwordSignIn(email, "another-test-password-12345")).idToken);

		expect(await sessionUser(before.token)).toBeUndefined();
		expect(await sessionUser(after.token)).toMatchObject({ email });
	});

	test("ends a session as soon as an admin bans the person", async () => {
		const admin = await signIn("google", (await providerUser("google.com", address("admin"))).idToken);
		await (await auth.$context).internalAdapter.updateUser(admin.id, { role: "admin" });
		const { idToken } = await providerUser("google.com", address("banned"));
		const person = await signIn("google", idToken);

		const ban = await request("POST", "/api/auth/admin/ban-user", { body: { userId: person.id }, token: admin.token });

		expect(ban.status).toBe(200);
		expect(await sessionUser(person.token)).toBeUndefined();
		const again = await request("POST", "/api/auth/firebase-auth/sign-in-with-google", { body: { idToken } });
		expect(again.ok).toBe(false);
	});

	test("lets another service resolve the session and check the workspace role", async () => {
		const owner = await signIn("google", (await providerUser("google.com", address("owner"))).idToken);
		const viewer = await signIn("google", (await providerUser("google.com", address("viewer"))).idToken);
		const created = await request("POST", "/api/workspaces", { body: { name: "Home" }, token: owner.token });
		const { id: workspaceId } = (await created.json()) as { id: string };
		await getWorkspaceModel(connection).updateOne(
			{ _id: workspaceId },
			{ $push: { members: { role: "viewer", userId: viewer.id } } }
		);

		// What todo-service does: ask IAM who the bearer is, then check that person's role in the workspace.
		const provider = createIamSessionAuthProvider({
			cacheTtlMs: 0,
			fetch: (url, init) => Promise.resolve(app.fetch(new Request(url, init))),
			getSessionUrl: () => `${BASE_URL}/api/auth/get-session`,
		});
		const workspaces = createWorkspaceDomainRepository(connection, silent as never);
		const requireIntent = createRequireIntent<RequireIntentContext, WorkspaceIntent, WorkspaceRole>({
			isIntentAllowed: isRoleAllowed,
			resolveRole: ({ userId, workspaceId: id }) => workspaces.findMemberRole({ userId, workspaceId: id }),
		});
		const guarded = (intent: WorkspaceIntent) =>
			os
				.$context<RequireIntentContext>()
				.$meta<IntentMeta<WorkspaceIntent>>({})
				.meta({ intent })
				.use(requireIntent)
				.handler(() => "allowed");
		const run = async (person: Person, intent: WorkspaceIntent) => {
			const context = { headers: { authorization: `Bearer ${person.token}` }, logger: silent };
			const principal = await provider.verifyToken(person.token, { context, procedure: undefined });
			return await call(guarded(intent), { workspaceId }, { context: { logger: silent, principal } });
		};

		expect(await run(owner, "workspace:update")).toBe("allowed");
		await expect(run(viewer, "workspace:update")).rejects.toMatchObject({ code: "USER_UNAUTHORIZED" });
	});
});

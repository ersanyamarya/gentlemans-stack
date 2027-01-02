import type { IntentMeta, RequireIntentContext } from "@gentlemans-stack/auth-iam";
import { createIamSessionAuthProvider, createRequireIntent } from "@gentlemans-stack/auth-iam";
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { createWorkspaceDomainRepository, getWorkspaceModel } from "@gentlemans-stack/workspace-domain";
import type { WorkspaceIntent, WorkspaceRole } from "@gentlemans-stack/workspace-model";
import { isRoleAllowed } from "@gentlemans-stack/workspace-model";
import { call, os } from "@orpc/server";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import type { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection } from "mongoose";
import { afterAll, beforeAll, describe, expect, it as test } from "vitest";
import type { AccountDeletionFlow } from "../src/lib/account-deletion";
import type { IamAuth } from "../src/lib/auth";
import { createIamServiceApp } from "../src/lib/create-app";
import { createIam } from "../src/lib/create-iam";
import { createFirebaseAccounts } from "../src/lib/sign-in/firebase/accounts";
import { createFirebaseSignIn } from "../src/lib/sign-in/firebase/method";
import { testIdempotency } from "./support/idempotency";
import { startReplSet } from "./support/start-replset";

// The whole service with Firebase sign-in, against the Auth emulator: `pnpm infra:firebase`, then set the host below.
const EMULATOR = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const PROJECT_ID = "demo-gentlemans-stack";
const BASE_URL = "http://localhost:33001";
const DB_NAME = "firebase-app-test";
const PASSWORD = "a-test-password-12345";
const SECRET = "test-secret-test-secret-test-secret-1234";

const silent = { error: () => undefined, info: () => undefined, warn: () => undefined };

/** Unique per run, so a long-running emulator never hands back an earlier run's user. */
const address = (name: string) => `${name}-${crypto.randomUUID()}@gmail.com`;

type Person = { id: string; token: string };

describe.skipIf(!EMULATOR)("iam-service with Firebase sign-in", () => {
	let mongod: MongoMemoryReplSet;
	let connection: Connection;
	let firebaseApp: ReturnType<typeof initializeApp>;
	let accountDeletion: AccountDeletionFlow;
	let auth: IamAuth;
	let app: ReturnType<typeof createIamServiceApp>;

	beforeAll(async () => {
		mongod = await startReplSet();
		connection = await createConnection(mongod.getUri(), { dbName: DB_NAME }).asPromise();
		firebaseApp = initializeApp({ projectId: PROJECT_ID }, crypto.randomUUID());
		const firebaseAuth = getAuth(firebaseApp);
		const iam = createIam({
			config: {
				auth: {
					appName: "test-app",
					baseUrl: BASE_URL,
					cookieCacheSeconds: 60,
					secret: SECRET,
					sessionExpiresDays: 7,
					trustedOrigins: ["http://localhost:4200"],
				},
				signIn: { accountRestoreDays: 30 },
			},
			connection,
			logger: silent as never,
			signIn: {
				...createFirebaseSignIn({ firebaseAuth, logger: silent }),
				accounts: createFirebaseAccounts({ apiKey: "fake-key", emulatorHost: EMULATOR, firebaseAuth, logger: silent }),
			},
		});
		({ accountDeletion, auth } = iam);
		app = createIamServiceApp({
			accountDeletion,
			auth,
			cache: createCacheStore(createMemoryCacheProvider()),
			corsOrigins: ["http://localhost:4200"],
			domains: iam.domains,
			getHealthData: undefined,
			idempotency: testIdempotency(connection),
			rateLimiter: createRateLimiter(createMemoryRateLimitProvider()),
			secret: SECRET,
			serviceName: "iam-service",
			serviceVersion: "0.0.1",
		});
	}, 60_000);

	afterAll(async () => {
		await deleteApp(firebaseApp);
		await connection.close();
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

	/** Firebase counts in whole seconds, so what happens in the second of a token reset still counts as before it. */
	const nextSecond = () => new Promise((resolve) => setTimeout(resolve, 1100));

	const signUp = async (name: string) => {
		const email = address(name);
		const { localId } = await emulator("accounts:signUp", { email, password: PASSWORD, returnSecureToken: true });
		await getAuth(firebaseApp).updateUser(localId, { emailVerified: true });
		await nextSecond();
		const { idToken } = await passwordSignIn(email, PASSWORD);
		return { email, idToken, uid: localId, ...(await signIn("email", idToken)) };
	};

	test("blocks a deleted account everywhere, restores all of it, and erases it with its Firebase user", async () => {
		const person = await signUp("deleted");
		const other = await signUp("other");
		const second = await signIn("email", person.idToken);
		const own = (await (await request("POST", "/api/workspaces", { body: { name: "Own" }, token: person.token })).json()) as {
			id: string;
		};
		const shared = (await (await request("POST", "/api/workspaces", { body: { name: "Shared" }, token: other.token })).json()) as {
			id: string;
		};
		await getWorkspaceModel(connection).updateOne({ _id: shared.id }, { $push: { members: { role: "admin", userId: person.id } } });

		const stale = await request("POST", "/api/account/deletion", { body: {}, token: person.token });
		expect(await stale.json()).toMatchObject({ code: "USER_UNAUTHORIZED", data: { cause: "fresh_sign_in_required" } });
		const foreign = await request("POST", "/api/account/deletion", { body: { idToken: other.idToken }, token: person.token });
		expect(foreign.status).toBe(403);

		const deletion = await request("POST", "/api/account/deletion", { body: { idToken: person.idToken }, token: person.token });
		expect(deletion.status).toBe(200);
		expect(await deletion.json()).toMatchObject({ appleAccess: "not_needed" });

		// Signed out everywhere: both sessions, and Firebase's own tokens.
		expect(await sessionUser(person.token)).toBeUndefined();
		expect(await sessionUser(second.token)).toBeUndefined();
		await expect(getAuth(firebaseApp).verifyIdToken(person.idToken, true)).rejects.toMatchObject({ code: "auth/id-token-revoked" });
		await nextSecond();
		const { idToken } = await passwordSignIn(person.email, PASSWORD);
		const refused = await request("POST", "/api/auth/firebase-auth/sign-in-with-email", { body: { idToken } });
		expect(refused.status).toBe(403);
		const refusal = (await refused.json()) as { code: string; restoreToken: string };
		expect(refusal).toMatchObject({ appleAccess: "not_needed", code: "ACCOUNT_DELETED" });

		const restored = await request("POST", "/api/account/restore", { body: { restoreToken: refusal.restoreToken } });
		expect(await restored.json()).toEqual({ missingWorkspaces: [] });
		const back = await signIn("email", idToken);
		expect(back.id).toBe(person.id);
		const workspaces = (await (await request("GET", "/api/workspaces", { token: back.token })).json()) as { id: string }[];
		expect(workspaces.map(({ id }) => id).sort()).toEqual([own.id, shared.id].sort());

		await request("POST", "/api/account/deletion", { body: { idToken }, token: back.token });
		await connection.collection("accountDeletions").updateOne({ _id: person.id as never }, { $set: { purgeAt: new Date(0) } });
		expect(await accountDeletion.purgeDue({ dryRun: false })).toEqual({ due: 1, failed: 0, purged: 1 });
		expect(await accountDeletion.purgeDue({ dryRun: false })).toEqual({ due: 0, failed: 0, purged: 0 });

		await expect(getAuth(firebaseApp).getUser(person.uid)).rejects.toMatchObject({ code: "auth/user-not-found" });
		expect(await (await auth.$context).internalAdapter.findUserById(person.id)).toBeNull();
		expect(await getWorkspaceModel(connection).findById(own.id)).toBeNull();
		const kept = await request("GET", `/api/workspaces/${shared.id}`, { token: other.token });
		expect(((await kept.json()) as { members: unknown[] }).members).toEqual([{ role: "owner", userId: other.id }]);
	});

	test("records that Apple access could not be revoked, and takes another try", async () => {
		const email = address("apple-deleted");
		const { idToken } = await providerUser("apple.com", email);
		const person = await signIn("google", idToken);
		const appleToken = { type: "authorization_code", value: "a-code" };

		// The emulator has no revocation, which makes it the failure this is about.
		const deletion = await request("POST", "/api/account/deletion", { body: { appleToken, idToken }, token: person.token });
		const deleted = (await deletion.json()) as { appleAccess: string; restoreToken: string };
		expect(deleted.appleAccess).toBe("pending");

		const again = await request("POST", "/api/account/deletion/apple-access", {
			body: { appleToken, idToken, restoreToken: deleted.restoreToken },
		});
		expect(await again.json()).toEqual({ appleAccess: "pending" });
	});
});

import { createAuditDomainRepository } from "@gentlemans-stack/audit-domain";
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import {
	createInvitationDomainRepository,
	createWorkspaceDomainRepository,
	getWorkspaceModel,
} from "@gentlemans-stack/workspace-domain";
import { MongoClient } from "mongodb";
import type { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection, Types } from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { IamAuth } from "../src/lib/auth";
import { createIamAuth } from "../src/lib/auth";
import { createIamServiceApp } from "../src/lib/create-app";
import { noAccountDeletion } from "./support/account-deletion";
import { testIdempotency } from "./support/idempotency";
import { startReplSet } from "./support/start-replset";
import { createTestSignIn } from "./support/test-sign-in";

const BASE_URL = "http://localhost:33001";
const DB_NAME = "workspaces-test";
const PASSWORD = "a-test-password-12345";

let mongod: MongoMemoryReplSet;
let client: MongoClient;
let connection: Connection;
let auth: IamAuth;
let app: ReturnType<typeof createIamServiceApp>;

beforeAll(async () => {
	mongod = await startReplSet();
	client = new MongoClient(mongod.getUri());
	await client.connect();
	connection = await createConnection(mongod.getUri(), { dbName: DB_NAME }).asPromise();
	auth = createIamAuth({
		appName: "test-app",
		baseURL: BASE_URL,
		client,
		cookieCacheSeconds: 60,
		db: client.db(DB_NAME),
		logger: { info: () => undefined },
		secret: "test-secret-test-secret-test-secret-1234",
		sessionExpiresDays: 7,
		signIn: createTestSignIn(),
		trustedOrigins: ["http://localhost:4200"],
	});
	app = createIamServiceApp({
		...noAccountDeletion,
		auth,
		cache: createCacheStore(createMemoryCacheProvider()),
		corsOrigins: ["http://localhost:4200"],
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
}, 60_000);

afterAll(async () => {
	await connection.close();
	await client.close();
	await mongod.stop();
});

const OWNER_EMAIL = /^o8-\d+@example\.com$/u;

type Person = { cookie: string; id: string; token: string };

/** Signs a user up in process and returns their id, cookie header and bearer token. */
const signUp = async (name: string): Promise<Person> => {
	const { headers, response } = await auth.api.signUpEmail({
		body: { email: `${name}-${Date.now()}@example.com`, name, password: PASSWORD },
		returnHeaders: true,
	});
	const pairs = headers.getSetCookie().map((value) => value.split(";")[0] ?? "");
	const cookie = [...new Map(pairs.map((pair) => [pair.split("=")[0], pair])).values()].join("; ");
	return { cookie, id: response.user.id, token: response.token ?? "" };
};

const request = (person: Person | undefined, method: string, path: string, body?: unknown) =>
	app.fetch(
		new Request(`${BASE_URL}/api${path}`, {
			body: body === undefined ? undefined : JSON.stringify(body),
			headers: { "content-type": "application/json", ...(person ? { cookie: person.cookie } : {}) },
			method,
		})
	);

const json = async (response: Response) => (await response.json()) as Record<string, unknown>;

/** Creates a workspace owned by `owner` and adds the others with the given roles directly in the database. */
const seed = async (owner: Person, others: [Person, "admin" | "member" | "viewer"][] = []) => {
	const created = await json(await request(owner, "POST", "/workspaces", { name: "Home" }));
	const workspaceId = created.id as string;
	await getWorkspaceModel(connection).updateOne(
		{ _id: workspaceId },
		{ $push: { members: { $each: others.map(([person, role]) => ({ role, userId: person.id })) } } }
	);
	return workspaceId;
};

describe("CORS", () => {
	const preflight = (origin: string) =>
		app.fetch(
			new Request(`${BASE_URL}/api/workspaces`, {
				headers: { "access-control-request-headers": "content-type", "access-control-request-method": "POST", origin },
				method: "OPTIONS",
			})
		);

	it("lets the trusted origin send credentials to the workspace routes", async () => {
		const response = await preflight("http://localhost:4200");

		expect(response.headers.get("access-control-allow-origin")).toBe("http://localhost:4200");
		expect(response.headers.get("access-control-allow-credentials")).toBe("true");
	});

	it("gives another origin no allow-origin header", async () => {
		expect((await preflight("http://evil.example")).headers.get("access-control-allow-origin")).toBeNull();
	});
});

describe("authentication", () => {
	it("refuses a request with no session as 401", async () => {
		const response = await request(undefined, "GET", "/workspaces");

		expect(response.status).toBe(401);
	});

	it("accepts a bearer session as well as a cookie", async () => {
		const person = await signUp("bearer");

		const response = await app.fetch(
			new Request(`${BASE_URL}/api/workspaces`, { headers: { authorization: `Bearer ${person.token}` } })
		);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual([]);
	});
});

describe("workspaces", () => {
	it("makes the creator the only owner and lists it under 'mine' for them alone", async () => {
		const [creator, other] = [await signUp("creator"), await signUp("other")];

		const created = await json(await request(creator, "POST", "/workspaces", { name: "Home" }));

		expect(created.members).toEqual([{ role: "owner", userId: creator.id }]);
		expect(await (await request(creator, "GET", "/workspaces")).json()).toHaveLength(1);
		expect(await (await request(other, "GET", "/workspaces")).json()).toEqual([]);
	});

	it("rejects an empty name as 400", async () => {
		const creator = await signUp("empty");

		expect((await request(creator, "POST", "/workspaces", { name: "   " })).status).toBe(400);
	});

	it("lets an admin rename but refuses a viewer", async () => {
		const [owner, admin, viewer] = [await signUp("o1"), await signUp("a1"), await signUp("v1")];
		const workspaceId = await seed(owner, [
			[admin, "admin"],
			[viewer, "viewer"],
		]);

		expect((await request(viewer, "PATCH", `/workspaces/${workspaceId}`, { name: "Nope", version: 0 })).status).toBe(403);
		const renamed = await request(admin, "PATCH", `/workspaces/${workspaceId}`, { name: "Office", version: 0 });
		expect(renamed.status).toBe(200);
		expect((await json(renamed)).name).toBe("Office");
	});

	it("refuses a non-member as 403 and an unknown workspace as 403 too (no existence leak)", async () => {
		const [owner, stranger] = [await signUp("o2"), await signUp("s2")];
		const workspaceId = await seed(owner);

		expect((await request(stranger, "GET", `/workspaces/${workspaceId}`)).status).toBe(403);
		expect((await request(stranger, "GET", `/workspaces/${new Types.ObjectId().toHexString()}`)).status).toBe(403);
	});

	it("lets only the owner delete", async () => {
		const [owner, admin] = [await signUp("o3"), await signUp("a3")];
		const workspaceId = await seed(owner, [[admin, "admin"]]);

		expect((await request(admin, "DELETE", `/workspaces/${workspaceId}`)).status).toBe(403);
		expect((await request(owner, "DELETE", `/workspaces/${workspaceId}`)).status).toBe(200);
		expect((await request(owner, "GET", `/workspaces/${workspaceId}`)).status).toBe(403);
	});

	it("removes the workspace's invites when it is deleted", async () => {
		const owner = await signUp("o4");
		const workspaceId = await seed(owner);
		await request(owner, "POST", `/workspaces/${workspaceId}/invitations`, { email: "gone@example.com", role: "member" });
		const invites = connection.collection("workspaceInvitations");
		expect(await invites.countDocuments({ workspaceId: new Types.ObjectId(workspaceId) })).toBe(1);

		await request(owner, "DELETE", `/workspaces/${workspaceId}`);

		expect(await invites.countDocuments({ workspaceId: new Types.ObjectId(workspaceId) })).toBe(0);
	});

	it("transfers ownership: the target becomes owner and the caller an admin", async () => {
		const [owner, member] = [await signUp("o4"), await signUp("m4")];
		const workspaceId = await seed(owner, [[member, "member"]]);

		const response = await request(owner, "POST", `/workspaces/${workspaceId}/transfer-owner`, { userId: member.id });

		expect(response.status).toBe(200);
		expect((await json(response)).members).toEqual([
			{ role: "admin", userId: owner.id },
			{ role: "owner", userId: member.id },
		]);
		expect((await request(owner, "POST", `/workspaces/${workspaceId}/transfer-owner`, { userId: member.id })).status).toBe(403);
	});

	it("refuses transferring to yourself or to a non-member", async () => {
		const [owner, stranger] = [await signUp("o5"), await signUp("s5")];
		const workspaceId = await seed(owner);

		expect((await request(owner, "POST", `/workspaces/${workspaceId}/transfer-owner`, { userId: owner.id })).status).toBe(409);
		expect((await request(owner, "POST", `/workspaces/${workspaceId}/transfer-owner`, { userId: stranger.id })).status).toBe(404);
	});
});

describe("members", () => {
	it("lets every role list members", async () => {
		const [owner, viewer] = [await signUp("o6"), await signUp("v6")];
		const workspaceId = await seed(owner, [[viewer, "viewer"]]);

		const response = await request(viewer, "GET", `/workspaces/${workspaceId}/members`);

		expect(response.status).toBe(200);
		expect(await response.json()).toHaveLength(2);
	});

	it("lists members with their name and email", async () => {
		const [owner, viewer] = [await signUp("o8"), await signUp("v8")];
		const workspaceId = await seed(owner, [[viewer, "viewer"]]);

		const response = await request(viewer, "GET", `/workspaces/${workspaceId}/members`);
		const members = (await response.json()) as { email: string; name: string; role: string; userId: string }[];

		expect(response.status).toBe(200);
		expect(members.find((member) => member.userId === owner.id)).toMatchObject({ name: "o8", role: "owner" });
		expect(members.find((member) => member.userId === owner.id)?.email).toMatch(OWNER_EMAIL);
	});

	it("lets an admin change a member's role but never grant owner", async () => {
		const [owner, admin, member] = [await signUp("o7"), await signUp("a7"), await signUp("m7")];
		const workspaceId = await seed(owner, [
			[admin, "admin"],
			[member, "member"],
		]);
		const path = `/workspaces/${workspaceId}/members/${member.id}`;

		expect((await request(admin, "PATCH", path, { role: "viewer" })).status).toBe(200);
		expect((await request(admin, "PATCH", path, { role: "owner" })).status).toBe(400);
		expect((await request(member, "PATCH", path, { role: "admin" })).status).toBe(403);
	});

	it("refuses an admin changing or removing an owner, and lets an owner demote another owner only while one remains", async () => {
		const [owner, admin] = [await signUp("o8"), await signUp("a8")];
		const workspaceId = await seed(owner, [[admin, "admin"]]);
		const ownerPath = `/workspaces/${workspaceId}/members/${owner.id}`;

		expect((await request(admin, "PATCH", ownerPath, { role: "viewer" })).status).toBe(403);
		expect((await request(admin, "DELETE", ownerPath)).status).toBe(403);
		expect((await request(owner, "PATCH", ownerPath, { role: "admin" })).status).toBe(409);
		expect((await request(owner, "DELETE", ownerPath)).status).toBe(409);
	});

	it("removes a member, and a viewer cannot remove anyone", async () => {
		const [owner, member, viewer] = [await signUp("o9"), await signUp("m9"), await signUp("v9")];
		const workspaceId = await seed(owner, [
			[member, "member"],
			[viewer, "viewer"],
		]);

		expect((await request(viewer, "DELETE", `/workspaces/${workspaceId}/members/${member.id}`)).status).toBe(403);
		const removed = await request(owner, "DELETE", `/workspaces/${workspaceId}/members/${member.id}`);
		expect(removed.status).toBe(200);
		expect(((await json(removed)).members as unknown[]).length).toBe(2);
		expect((await request(member, "GET", `/workspaces/${workspaceId}`)).status).toBe(403);
	});

	it("reports an unknown member as 404", async () => {
		const owner = await signUp("o10");
		const workspaceId = await seed(owner);

		expect((await request(owner, "PATCH", `/workspaces/${workspaceId}/members/nobody`, { role: "viewer" })).status).toBe(404);
	});
});

describe("versions and Idempotency-Key", () => {
	const keyed = (person: Person, method: string, path: string, key: string, body: unknown) =>
		app.fetch(
			new Request(`${BASE_URL}/api${path}`, {
				body: JSON.stringify(body),
				headers: { "content-type": "application/json", cookie: person.cookie, "idempotency-key": key },
				method,
			})
		);
	const workspaces = () => getWorkspaceModel(connection);

	it("creates once for a repeated key and gives the first answer", async () => {
		const owner = await signUp("replay");

		const first = await json(await keyed(owner, "POST", "/workspaces", "create-1", { name: "Once" }));
		const second = await json(await keyed(owner, "POST", "/workspaces", "create-1", { name: "Once" }));

		expect(first).toMatchObject({ name: "Once", version: 0 });
		expect(second).toEqual(first);
		await expect(workspaces().countDocuments({ name: "Once" })).resolves.toBe(1);
	});

	it("refuses the same key with another input", async () => {
		const owner = await signUp("reused");
		await keyed(owner, "POST", "/workspaces", "create-2", { name: "Kept" });

		const response = await keyed(owner, "POST", "/workspaces", "create-2", { name: "Changed" });

		expect(response.status).toBe(409);
		expect(await json(response)).toMatchObject({ data: { cause: "idempotency_key_reused" } });
	});

	it("applies a repeated rename once and refuses an old version", async () => {
		const owner = await signUp("versions");
		const id = await seed(owner);
		const path = `/workspaces/${id}`;

		const first = await json(await keyed(owner, "PATCH", path, "rename-1", { name: "Office", version: 0 }));
		const replay = await json(await keyed(owner, "PATCH", path, "rename-1", { name: "Office", version: 0 }));
		const stale = await keyed(owner, "PATCH", path, "rename-2", { name: "Shed", version: 0 });

		expect(replay).toEqual(first);
		expect(first).toMatchObject({ name: "Office", version: 1 });
		expect(stale.status).toBe(409);
		expect(await json(stale)).toMatchObject({ data: { cause: "version_outdated", resource: "workspace" } });
		await expect(workspaces().findById(id).lean()).resolves.toMatchObject({ name: "Office", version: 1 });
		// The refused call freed its key, so the same key is judged again.
		const retried = await keyed(owner, "PATCH", path, "rename-2", { name: "Shed", version: 0 });
		expect(await json(retried)).toMatchObject({ data: { cause: "version_outdated" } });
	});

	it("requires a version to rename", async () => {
		const owner = await signUp("unversioned");
		const id = await seed(owner);

		expect((await request(owner, "PATCH", `/workspaces/${id}`, { name: "Office" })).status).toBe(400);
	});

	it("deletes only the sent version", async () => {
		const owner = await signUp("delete-version");
		const id = await seed(owner);

		const stale = await request(owner, "DELETE", `/workspaces/${id}`, { version: 4 });

		expect(stale.status).toBe(409);
		expect((await request(owner, "DELETE", `/workspaces/${id}`, { version: 0 })).status).toBe(200);
	});
});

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
import { MongoClient, ObjectId } from "mongodb";
import type { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection } from "mongoose";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { IamAuth } from "../src/lib/auth";
import { createIamAuth } from "../src/lib/auth";
import { createIamServiceApp } from "../src/lib/create-app";
import { noAccountDeletion } from "./support/account-deletion";
import { testIdempotency } from "./support/idempotency";
import { startReplSet } from "./support/start-replset";
import { createTestSignIn } from "./support/test-sign-in";

const BASE_URL = "http://localhost:33001";
const DB_NAME = "audit-events-test";
const PASSWORD = "a-test-password-12345";

let mongod: MongoMemoryReplSet;
let client: MongoClient;
let connection: Connection;
let auth: IamAuth;
let audit: ReturnType<typeof createAuditDomainRepository>;
let app: ReturnType<typeof createIamServiceApp>;

beforeAll(async () => {
	mongod = await startReplSet();
	client = new MongoClient(mongod.getUri());
	await client.connect();
	connection = await createConnection(mongod.getUri(), { dbName: DB_NAME }).asPromise();
	audit = createAuditDomainRepository(connection, { info: () => undefined } as never);
	auth = createIamAuth({
		appName: "test-app",
		auditRepository: audit,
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
			audit,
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

/** Every audit row whose actor is `userId`, newest first: account events have no workspace to list them under. */
const getAuditRows = async (userId: string) =>
	(await connection.collection("audit_events").find({ "actor.id": userId }).sort({ at: -1 }).toArray()).map(
		({ action, workspaceId }) => ({ action: action as string, workspaceId: workspaceId as string | undefined })
	);

const rowsFor = async (workspaceId: string) => (await audit.list({ workspaceId })).items;

describe("workspace audit rows", () => {
	it("records a role change once, with before and after, in the change's own transaction", async () => {
		const owner = await signUp("owner");
		const member = await signUp("member");
		const workspaceId = await seed(owner, [[member, "member"]]);

		const response = await request(owner, "PATCH", `/workspaces/${workspaceId}/members/${member.id}`, { role: "admin" });

		expect(response.status).toBe(200);
		const rows = await rowsFor(workspaceId);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			action: "member.role_changed",
			actor: { id: owner.id, type: "user" },
			changes: { after: { role: "admin" }, before: { role: "member" } },
			outcome: "success",
			target: { id: member.id, type: "user" },
			workspaceId,
		});
		expect(rows[0]?.context.service).toBe("iam-service");
	});

	it("records a denied attempt when the caller's role does not allow it", async () => {
		const owner = await signUp("owner");
		const member = await signUp("member");
		const workspaceId = await seed(owner, [[member, "member"]]);

		const response = await request(member, "PATCH", `/workspaces/${workspaceId}/members/${owner.id}`, { role: "viewer" });

		expect(response.status).toBe(403);
		const [row] = await rowsFor(workspaceId);
		expect(row).toMatchObject({ action: "member.role_changed", actor: { id: member.id }, outcome: "denied" });
		expect(row?.changes).toBeUndefined();
	});

	it("records a failed attempt and no change when the last owner is removed", async () => {
		const owner = await signUp("owner");
		const workspaceId = await seed(owner);

		const response = await request(owner, "DELETE", `/workspaces/${workspaceId}/members/${owner.id}`);

		expect(response.status).toBe(409);
		const rows = await rowsFor(workspaceId);
		expect(rows.map(({ action, outcome }) => `${action}:${outcome}`)).toEqual(["member.removed:failed"]);
	});

	it("records a removal with the member's former role", async () => {
		const owner = await signUp("owner");
		const viewer = await signUp("viewer");
		const workspaceId = await seed(owner, [[viewer, "viewer"]]);

		await request(owner, "DELETE", `/workspaces/${workspaceId}/members/${viewer.id}`);

		const [row] = await rowsFor(workspaceId);
		expect(row).toMatchObject({ action: "member.removed", changes: { before: { role: "viewer" } }, outcome: "success" });
	});

	it("records a rename through the middleware's own row, with the new name", async () => {
		const owner = await signUp("owner");
		const workspaceId = await seed(owner);

		await request(owner, "PATCH", `/workspaces/${workspaceId}`, { name: "Renamed", version: 0 });

		const rows = (await rowsFor(workspaceId)).filter(({ action }) => action === "workspace.renamed");
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ changes: { after: { name: "Renamed" } }, outcome: "success", target: { id: workspaceId } });
	});

	it("records an accepted invite in the workspace feed, joined with the member", async () => {
		const owner = await signUp("owner");
		const invitee = await signUp("invitee");
		await (await auth.$context).internalAdapter.updateUser(invitee.id, { emailVerified: true });
		const workspaceId = await seed(owner);
		const email = (await auth.api.getSession({ headers: new Headers({ cookie: invitee.cookie }) }))?.user.email ?? "";
		const invite = await json(await request(owner, "POST", `/workspaces/${workspaceId}/invitations`, { email, role: "member" }));

		const accepted = await request(invitee, "POST", "/invitations/accept", { token: invite.token });

		expect(accepted.status).toBe(200);
		const actions = (await rowsFor(workspaceId)).map(({ action }) => action).sort();
		expect(actions).toEqual(["invite.accepted", "member.invited"]);
		const row = (await rowsFor(workspaceId)).find(({ action }) => action === "invite.accepted");
		expect(row).toMatchObject({ actor: { id: invitee.id }, changes: { after: { role: "member" } }, outcome: "success" });
	});
});

const cookieFrom = (headers: Headers) =>
	headers
		.getSetCookie()
		.map((value) => value.split(";")[0] ?? "")
		.filter((pair) => !pair.endsWith("="))
		.join("; ");

const postAuth = (path: string, cookie: string, body: unknown) =>
	auth.handler(
		new Request(`${BASE_URL}/api/auth${path}`, {
			body: JSON.stringify(body),
			headers: { "content-type": "application/json", cookie, origin: "http://localhost:4200" },
			method: "POST",
		})
	);

describe("impersonation audit rows", () => {
	it("records the admin as the actor and the impersonated user as the target, at the start and at the end", async () => {
		const admin = await signUp("admin");
		const user = await signUp("impersonated");
		await client
			.db(DB_NAME)
			.collection("user")
			.updateOne({ _id: new ObjectId(admin.id) }, { $set: { role: "admin" } });
		const email = (await auth.api.getSession({ headers: new Headers({ cookie: admin.cookie }) }))?.user.email ?? "";
		// A new sign-in: the cookie from sign-up still says the role is "user".
		const signIn = await auth.api.signInEmail({ body: { email, password: PASSWORD }, returnHeaders: true });

		const started = await postAuth("/admin/impersonate-user", cookieFrom(signIn.headers), { userId: user.id });
		expect(started.status).toBe(200);
		const stopped = await postAuth("/admin/stop-impersonating", cookieFrom(started.headers), {});
		expect(stopped.status).toBe(200);

		const rows = await connection
			.collection("audit_events")
			.find({ action: { $regex: "^impersonation" } })
			.sort({ at: 1, _id: 1 })
			.toArray();
		expect(rows.map(({ action, actor, target }) => ({ action, actor: actor.id, target: target?.id }))).toEqual([
			{ action: "impersonation_started", actor: admin.id, target: user.id },
			{ action: "impersonation_stopped", actor: admin.id, target: user.id },
		]);
		expect((await getAuditRows(user.id)).map(({ action }) => action)).not.toContain("impersonation_started");
	});
});

describe("audit.list", () => {
	it("gives an owner the workspace's trail, newest first, without trace ids or ip", async () => {
		const owner = await signUp("owner");
		const workspaceId = await seed(owner);
		await request(owner, "PATCH", `/workspaces/${workspaceId}`, { name: "First", version: 0 });
		await request(owner, "PATCH", `/workspaces/${workspaceId}`, { name: "Second", version: 1 });

		const response = await request(owner, "GET", `/workspaces/${workspaceId}/audit`);

		expect(response.status).toBe(200);
		const page = (await json(response)) as { items: Record<string, unknown>[] };
		expect(page.items.map((item) => (item.changes as { after: { name: string } }).after.name)).toEqual(["Second", "First"]);
		for (const item of page.items) {
			expect(item.context).not.toHaveProperty("traceId");
			expect(item.context).not.toHaveProperty("spanId");
			expect(item.context).not.toHaveProperty("ip");
			expect(item.context).toMatchObject({ service: "iam-service" });
		}
	});

	it("filters by action and pages with a cursor", async () => {
		const owner = await signUp("owner");
		const workspaceId = await seed(owner);
		for (const [version, name] of ["A", "B", "C"].entries()) {
			// biome-ignore lint/performance/noAwaitInLoops: the renames must land in order for the paging assertions
			await request(owner, "PATCH", `/workspaces/${workspaceId}`, { name, version });
		}

		const first = (await json(
			await request(owner, "GET", `/workspaces/${workspaceId}/audit?action=workspace.renamed&limit=2`)
		)) as {
			items: unknown[];
			nextCursor?: string;
		};
		expect(first.items).toHaveLength(2);
		expect(first.nextCursor).toBeTruthy();
		const second = (await json(
			await request(owner, "GET", `/workspaces/${workspaceId}/audit?action=workspace.renamed&limit=2&cursor=${first.nextCursor}`)
		)) as { items: unknown[] };
		expect(second.items).toHaveLength(1);
	});

	it("refuses a member and a viewer, and does not record the read", async () => {
		const owner = await signUp("owner");
		const member = await signUp("member");
		const viewer = await signUp("viewer");
		const workspaceId = await seed(owner, [
			[member, "member"],
			[viewer, "viewer"],
		]);
		const before = (await rowsFor(workspaceId)).length;

		expect((await request(member, "GET", `/workspaces/${workspaceId}/audit`)).status).toBe(403);
		expect((await request(viewer, "GET", `/workspaces/${workspaceId}/audit`)).status).toBe(403);
		expect((await request(owner, "GET", `/workspaces/${workspaceId}/audit`)).status).toBe(200);

		const rows = await rowsFor(workspaceId);
		expect(rows.filter(({ outcome }) => outcome === "denied")).toHaveLength(0);
		expect(rows).toHaveLength(before);
	});
});

describe("request pipeline", () => {
	it("runs the session lookup, and so every middleware, once per guarded request", async () => {
		const owner = await signUp("owner");
		const workspaceId = await seed(owner);
		const getSession = vi.spyOn(auth.api, "getSession");

		await request(owner, "PATCH", `/workspaces/${workspaceId}`, { name: "Once", version: 0 });

		expect(getSession).toHaveBeenCalledTimes(1);
		getSession.mockRestore();
	});
});

describe("account audit rows", () => {
	it("records a sign-in and a password change for the user, with no workspace", async () => {
		const person = await signUp("account");
		const email = (await auth.api.getSession({ headers: new Headers({ cookie: person.cookie }) }))?.user.email ?? "";

		await auth.api.signInEmail({ body: { email, password: PASSWORD } });
		await auth.api.changePassword({
			body: { currentPassword: PASSWORD, newPassword: "another-test-password-12345" },
			headers: new Headers({ cookie: person.cookie }),
		});

		const rows = await getAuditRows(person.id);
		expect(rows.map(({ action }) => action)).toEqual(expect.arrayContaining(["signed_in", "password_changed"]));
		expect(rows.every(({ workspaceId }) => workspaceId === undefined)).toBe(true);
	});

	// Each builds its own instance, so the mutation check ties the hook's wiring to these tests.
	it.each([
		{ error: vi.fn(), name: "logs a failed audit write and still signs the person in" },
		{ error: undefined, name: "still signs the person in when the logger cannot report the failed write" },
	])("$name", async ({ error }) => {
		const record = vi.fn(() => Promise.reject(new Error("database down")));
		const own = createIamAuth({
			appName: "test-app",
			auditRepository: { record },
			baseURL: BASE_URL,
			client,
			cookieCacheSeconds: 60,
			db: client.db(DB_NAME),
			logger: { error, info: () => undefined },
			secret: "test-secret-test-secret-test-secret-1234",
			sessionExpiresDays: 7,
			signIn: createTestSignIn(),
			trustedOrigins: ["http://localhost:4200"],
		});
		const email = `unrecorded-${crypto.randomUUID()}@example.com`;
		await own.api.signUpEmail({ body: { email, name: "Unrecorded", password: PASSWORD } });

		const signedIn = await own.api.signInEmail({ body: { email, password: PASSWORD } });

		expect(signedIn.token).toBeTruthy();
		expect(record).toHaveBeenCalledWith(expect.objectContaining({ action: "signed_in" }));
		expect(error?.mock.calls ?? []).toEqual(error ? [[expect.objectContaining({ message: "Audit write failed" })]] : []);
	});
});

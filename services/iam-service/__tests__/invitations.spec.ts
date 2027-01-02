import { createHash } from "node:crypto";
import { createAuditDomainRepository } from "@gentlemans-stack/audit-domain";
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import {
	createInvitationDomainRepository,
	createWorkspaceDomainRepository,
	getInvitationModel,
	getWorkspaceModel,
} from "@gentlemans-stack/workspace-domain";
import { MongoClient } from "mongodb";
import type { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection, Types } from "mongoose";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { IamAuth } from "../src/lib/auth";
import { createIamAuth } from "../src/lib/auth";
import { createIamServiceApp } from "../src/lib/create-app";
import { noAccountDeletion } from "./support/account-deletion";
import { testIdempotency } from "./support/idempotency";
import { startReplSet } from "./support/start-replset";
import { createTestSignIn } from "./support/test-sign-in";

const metrics = vi.hoisted(() => ({ authFailures: { add: vi.fn() }, invitesAccepted: { add: vi.fn() } }));
vi.mock("@gentlemans-stack/observability", () => ({ createMetrics: () => metrics, getTraceContext: () => undefined }));

const BASE_URL = "http://localhost:33001";
const DB_NAME = "invitations-test";
const PASSWORD = "a-test-password-12345";
const OBJECT_ID = /^[0-9a-f]{24}$/u;
const TOKEN = /^[A-Za-z0-9_-]{43}$/u;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

let mongod: MongoMemoryReplSet;
let client: MongoClient;
let connection: Connection;
let auth: IamAuth;
let app: ReturnType<typeof createIamServiceApp>;
let appWithoutMail: ReturnType<typeof createIamServiceApp>;
/** What was counted while the app started, before any request. */
let countedAtStart: unknown[][];
const sendInvitation = vi.fn();

beforeAll(async () => {
	// Accept writes the invite and the workspace in one transaction, which needs a replica set.
	mongod = await startReplSet();
	client = new MongoClient(mongod.getUri());
	await client.connect();
	connection = await createConnection(mongod.getUri(), { dbName: DB_NAME }).asPromise();
	await getWorkspaceModel(connection).init();
	await getInvitationModel(connection).init();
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
	const params = {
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
	};
	app = createIamServiceApp({ ...params, sendInvitation });
	countedAtStart = [...metrics.invitesAccepted.add.mock.calls];
	// A sign-in method without mail, as Firebase is.
	appWithoutMail = createIamServiceApp(params);
}, 60_000);

afterAll(async () => {
	await connection.close();
	await client.close();
	await mongod.stop();
});

type Person = { cookie: string; email: string; id: string };

let sequence = 0;

/** Signs a user up in process with a unique email and returns their id, email and cookie header. Verified unless `verified` is false. */
const signUp = async (name: string, { verified = true }: { verified?: boolean } = {}): Promise<Person> => {
	sequence += 1;
	const email = `${name}-${sequence}-${Date.now()}@example.com`;
	const { headers, response } = await auth.api.signUpEmail({ body: { email, name, password: PASSWORD }, returnHeaders: true });
	if (verified) {
		await (await auth.$context).internalAdapter.updateUser(response.user.id, { emailVerified: true });
	}
	const pairs = headers.getSetCookie().map((value) => value.split(";")[0] ?? "");
	const cookie = [...new Map(pairs.map((pair) => [pair.split("=")[0], pair])).values()].join("; ");
	return { cookie, email, id: response.user.id };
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

const invite = (inviter: Person | undefined, workspaceId: string, email: string, role = "member") =>
	request(inviter, "POST", `/workspaces/${workspaceId}/invitations`, { email, role });

/** A workspace owned by a new user, and an invite for a second new user, the invitee. */
const seedInvite = async (role = "member") => {
	const [owner, invitee] = [await signUp("owner"), await signUp("invitee")];
	const workspaceId = await seed(owner);
	const created = await json(await invite(owner, workspaceId, invitee.email.toUpperCase(), role));
	return { id: created.id as string, invitee, owner, token: created.token as string, workspaceId };
};

const accept = (person: Person | undefined, token: string) => request(person, "POST", "/invitations/accept", { token });

/** The parts of an error response a client branches on. */
const errorOf = async (response: Response) => {
	const { code, data } = await json(response);
	return { code, data, status: response.status };
};

const memberIds = async (workspaceId: string) =>
	((await getWorkspaceModel(connection).findById(workspaceId))?.members ?? []).map(({ userId }) => userId);

describe("invitations.create", () => {
	it("returns the invite and a token once, stores only the token's SHA-256 hash, lowercased email, 7-day expiry", async () => {
		const [owner, invitee] = [await signUp("owner"), await signUp("invitee")];
		const workspaceId = await seed(owner);
		const before = Date.now();

		const response = await invite(owner, workspaceId, invitee.email.toUpperCase(), "admin");

		expect(response.status).toBe(200);
		const created = await json(response);
		expect(created).toEqual({
			createdAt: expect.any(String),
			email: invitee.email,
			expiresAt: expect.any(String),
			id: expect.stringMatching(OBJECT_ID),
			invitedBy: owner.id,
			mailed: true,
			role: "admin",
			token: expect.stringMatching(TOKEN),
			workspaceId,
		});
		const expiresAt = Date.parse(created.expiresAt as string);
		expect(expiresAt).toBeGreaterThanOrEqual(before + SEVEN_DAYS_MS);
		expect(expiresAt).toBeLessThanOrEqual(Date.now() + SEVEN_DAYS_MS);

		const raw = await getInvitationModel(connection).collection.findOne({ _id: new Types.ObjectId(created.id as string) });
		expect(raw?.tokenHash).toBe(
			createHash("sha256")
				.update(created.token as string)
				.digest("hex")
		);
		expect(JSON.stringify(raw)).not.toContain(created.token as string);
		expect(raw).not.toHaveProperty("token");

		const listed = await json(await request(owner, "GET", `/workspaces/${workspaceId}/invitations`));
		expect(JSON.stringify(listed)).not.toContain(created.token as string);
	});

	it("mails the invitee the token it returns, with the inviter's and the workspace's names", async () => {
		const [owner, invitee] = [await signUp("owner"), await signUp("invitee")];
		const workspaceId = await seed(owner);
		sendInvitation.mockClear();

		const { mailed, token } = await json(await invite(owner, workspaceId, invitee.email.toUpperCase()));

		expect(mailed).toBe(true);
		expect(sendInvitation).toHaveBeenCalledExactlyOnceWith({
			expiresInDays: 7,
			inviterName: "owner",
			to: invitee.email.toLowerCase(),
			token,
			userId: owner.id,
			workspaceName: "Home",
		});
	});

	it("names an inviter without a name Someone", async () => {
		const owner = await signUp("");
		const workspaceId = await seed(owner);
		sendInvitation.mockClear();

		await invite(owner, workspaceId, "nameless-invitee@example.com");

		expect(sendInvitation).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ inviterName: "Someone" }));
	});

	it("still returns the token when the sign-in method has no mail", async () => {
		const owner = await signUp("owner");
		const workspaceId = await seed(owner);
		sendInvitation.mockClear();

		const response = await appWithoutMail.fetch(
			new Request(`${BASE_URL}/api/workspaces/${workspaceId}/invitations`, {
				body: JSON.stringify({ email: "no-mail@example.com", role: "member" }),
				headers: { "content-type": "application/json", cookie: owner.cookie },
				method: "POST",
			})
		);

		const created = await json(response);
		expect(created.token).toMatch(TOKEN);
		expect(created.mailed).toBe(false);
		expect(sendInvitation).not.toHaveBeenCalled();
	});

	it("creates the invite but mails nothing while the inviter's email is unverified", async () => {
		const owner = await signUp("owner", { verified: false });
		const workspaceId = await seed(owner);
		sendInvitation.mockClear();

		const response = await invite(owner, workspaceId, "unmailed@example.com");

		expect(response.status).toBe(200);
		const created = await json(response);
		expect(created.token).toMatch(TOKEN);
		expect(created.mailed).toBe(false);
		expect(sendInvitation).not.toHaveBeenCalled();
	});

	it("sends nothing for a refused invitation", async () => {
		const [owner, stranger] = [await signUp("owner"), await signUp("stranger")];
		const workspaceId = await seed(owner);
		sendInvitation.mockClear();

		await invite(stranger, workspaceId, "someone@example.com");

		expect(sendInvitation).not.toHaveBeenCalled();
	});

	it("refuses owner as an invite role and a malformed email as 400", async () => {
		const owner = await signUp("owner");
		const workspaceId = await seed(owner);

		expect((await invite(owner, workspaceId, "someone@example.com", "owner")).status).toBe(400);
		expect((await invite(owner, workspaceId, "not-an-email")).status).toBe(400);
	});

	it("lets an admin invite and refuses a member, a viewer and a non-member as 403", async () => {
		const [owner, admin, member, viewer, stranger] = [
			await signUp("owner"),
			await signUp("admin"),
			await signUp("member"),
			await signUp("viewer"),
			await signUp("stranger"),
		];
		const workspaceId = await seed(owner, [
			[admin, "admin"],
			[member, "member"],
			[viewer, "viewer"],
		]);

		expect((await invite(admin, workspaceId, "new@example.com")).status).toBe(200);
		const refused = await Promise.all(
			[member, viewer, stranger].flatMap((person) => [
				invite(person, workspaceId, "new@example.com"),
				request(person, "GET", `/workspaces/${workspaceId}/invitations`),
			])
		);
		expect(refused.map(({ status }) => status)).toEqual([403, 403, 403, 403, 403, 403]);
	});

	it("refuses a caller with no session as 401", async () => {
		expect((await invite(undefined, new Types.ObjectId().toHexString(), "x@example.com")).status).toBe(401);
	});
});

describe("invitations.list and invitations.revoke", () => {
	it("lists pending invites without tokens and drops one once revoked", async () => {
		const { id, owner, workspaceId } = await seedInvite();

		const listed = (await (await request(owner, "GET", `/workspaces/${workspaceId}/invitations`)).json()) as { id: string }[];
		expect(listed.map((invitation) => invitation.id)).toEqual([id]);
		expect(listed[0]).not.toHaveProperty("token");

		const revoked = await request(owner, "DELETE", `/workspaces/${workspaceId}/invitations/${id}`);
		expect(revoked.status).toBe(200);
		expect((await json(revoked)).id).toBe(id);
		expect(await (await request(owner, "GET", `/workspaces/${workspaceId}/invitations`)).json()).toEqual([]);

		expect(await errorOf(await request(owner, "DELETE", `/workspaces/${workspaceId}/invitations/${id}`))).toEqual({
			code: "RESOURCE_NOT_FOUND",
			data: {
				resource: "invitation",
			},
			status: 404,
		});
	});

	it("refuses revoking another workspace's invite as 404 and leaves it usable", async () => {
		const { id, invitee, token, workspaceId } = await seedInvite();
		const otherOwner = await signUp("other-owner");
		const otherWorkspaceId = await seed(otherOwner);

		expect(await errorOf(await request(otherOwner, "DELETE", `/workspaces/${otherWorkspaceId}/invitations/${id}`))).toEqual({
			code: "RESOURCE_NOT_FOUND",
			data: { resource: "invitation" },
			status: 404,
		});
		expect((await accept(invitee, token)).status).toBe(200);
		expect(await memberIds(workspaceId)).toContain(invitee.id);
	});

	it("refuses a member or viewer revoking as 403", async () => {
		const { id, owner, workspaceId } = await seedInvite();
		const [member, viewer] = [await signUp("member"), await signUp("viewer")];
		await getWorkspaceModel(connection).updateOne(
			{ _id: workspaceId },
			{
				$push: {
					members: {
						$each: [
							{ role: "member", userId: member.id },
							{ role: "viewer", userId: viewer.id },
						],
					},
				},
			}
		);

		const refused = await Promise.all(
			[member, viewer].map((person) => request(person, "DELETE", `/workspaces/${workspaceId}/invitations/${id}`))
		);
		expect(refused.map(({ status }) => status)).toEqual([403, 403]);
		expect(await (await request(owner, "GET", `/workspaces/${workspaceId}/invitations`)).json()).toHaveLength(1);
	});
});

describe("invitations.accept", () => {
	it("refuses the 31st accept from one address within a minute as 429, and counts another address apart", async () => {
		const person = await signUp("limited");
		const acceptFrom = (ip: string) =>
			app.fetch(
				new Request(`${BASE_URL}/api/invitations/accept`, {
					body: JSON.stringify({ token: "x".repeat(43) }),
					headers: { "content-type": "application/json", cookie: person.cookie, "x-forwarded-for": ip },
					method: "POST",
				})
			);
		const statuses = await Promise.all(
			Array.from({ length: 31 }, () => acceptFrom("203.0.113.9")).map(async (p) => (await p).status)
		);

		expect(statuses.filter((status) => status === 429)).toHaveLength(1);
		expect((await acceptFrom("203.0.113.10")).status).not.toBe(429);
	});

	it("joins the invitee with the invited role and returns the workspace", async () => {
		const { invitee, owner, token, workspaceId } = await seedInvite("viewer");

		const response = await accept(invitee, token);

		expect(response.status).toBe(200);
		const workspace = await json(response);
		expect(workspace.id).toBe(workspaceId);
		expect(workspace.members).toEqual([
			{ role: "owner", userId: owner.id },
			{ role: "viewer", userId: invitee.id },
		]);
		expect(await (await request(owner, "GET", `/workspaces/${workspaceId}/invitations`)).json()).toEqual([]);
		expect(countedAtStart).toEqual([[0]]);
		expect(metrics.invitesAccepted.add).toHaveBeenCalledWith(1);
	});

	it("refuses a caller with no session as 401 and leaves the invite usable", async () => {
		const { invitee, token } = await seedInvite();

		expect((await accept(undefined, token)).status).toBe(401);
		expect((await accept(invitee, token)).status).toBe(200);
	});

	it("refuses an unverified address as 403 email_unverified, and accepts once it is verified", async () => {
		const owner = await signUp("owner");
		const workspaceId = await seed(owner);
		const unverified = await signUp("unverified", { verified: false });
		const { token } = (await json(await invite(owner, workspaceId, unverified.email))) as { token: string };

		expect(await errorOf(await accept(unverified, token))).toEqual({
			code: "USER_UNAUTHORIZED",
			data: { cause: "email_unverified" },
			status: 403,
		});
		expect(await memberIds(workspaceId)).not.toContain(unverified.id);

		await (await auth.$context).internalAdapter.updateUser(unverified.id, { emailVerified: true });
		expect((await accept(unverified, token)).status).toBe(200);
	});

	it("refuses a signed-in user with another email as 403 email_mismatch", async () => {
		const { token, workspaceId } = await seedInvite();
		const intruder = await signUp("intruder");

		expect(await errorOf(await accept(intruder, token))).toEqual({
			code: "USER_UNAUTHORIZED",
			data: { cause: "email_mismatch" },
			status: 403,
		});
		expect(await memberIds(workspaceId)).not.toContain(intruder.id);
	});

	it("refuses an unknown token as 404 and a malformed one as 400", async () => {
		const invitee = await signUp("invitee");

		expect(await errorOf(await accept(invitee, "A".repeat(43)))).toEqual({
			code: "RESOURCE_NOT_FOUND",
			data: { resource: "invitation" },
			status: 404,
		});
		expect((await accept(invitee, "short")).status).toBe(400);
	});

	it("refuses an expired invite as 409 invite_expired", async () => {
		const { id, invitee, token, workspaceId } = await seedInvite();
		await getInvitationModel(connection).updateOne({ _id: id }, { expiresAt: new Date(Date.now() - 1000) });

		expect(await errorOf(await accept(invitee, token))).toEqual({
			code: "RESOURCE_CONFLICT",
			data: { cause: "invite_expired", resource: "invitation" },
			status: 409,
		});
		expect(await memberIds(workspaceId)).not.toContain(invitee.id);
	});

	it("refuses a second accept as 409 invite_used", async () => {
		const { invitee, token, workspaceId } = await seedInvite();
		expect((await accept(invitee, token)).status).toBe(200);

		expect(await errorOf(await accept(invitee, token))).toEqual({
			code: "RESOURCE_CONFLICT",
			data: { cause: "invite_used", resource: "invitation" },
			status: 409,
		});
		expect((await memberIds(workspaceId)).filter((userId) => userId === invitee.id)).toHaveLength(1);
	});

	it("refuses a revoked invite as 409 invite_used", async () => {
		const { id, invitee, owner, token, workspaceId } = await seedInvite();
		await request(owner, "DELETE", `/workspaces/${workspaceId}/invitations/${id}`);

		expect(await errorOf(await accept(invitee, token))).toEqual({
			code: "RESOURCE_CONFLICT",
			data: { cause: "invite_used", resource: "invitation" },
			status: 409,
		});
		expect(await memberIds(workspaceId)).not.toContain(invitee.id);
	});

	it("refuses an existing member as 409 already_member and keeps the invite unused", async () => {
		const [owner, member] = [await signUp("owner"), await signUp("member")];
		const workspaceId = await seed(owner, [[member, "viewer"]]);
		const created = await json(await invite(owner, workspaceId, member.email, "admin"));

		expect(await errorOf(await accept(member, created.token as string))).toEqual({
			code: "RESOURCE_CONFLICT",
			data: {
				cause: "already_member",
				resource: "workspace",
			},
			status: 409,
		});

		const raw = await getInvitationModel(connection).collection.findOne({ _id: new Types.ObjectId(created.id as string) });
		expect(raw?.usedAt).toBeNull();
		const members = (await getWorkspaceModel(connection).findById(workspaceId))?.members;
		expect(members?.map(({ role, userId }) => ({ role, userId }))).toEqual([
			{ role: "owner", userId: owner.id },
			{ role: "viewer", userId: member.id },
		]);
	});

	it("refuses an invite whose workspace was deleted as 404, because its invites went with it", async () => {
		const { invitee, owner, token, workspaceId } = await seedInvite();
		expect((await request(owner, "DELETE", `/workspaces/${workspaceId}`)).status).toBe(200);

		expect(await errorOf(await accept(invitee, token))).toEqual({
			code: "RESOURCE_NOT_FOUND",
			data: { resource: "invitation" },
			status: 404,
		});
	});
});

describe("invitations.listMine and acceptMine", () => {
	it("lists the invites addressed to the caller with the workspace name, and nothing for anyone else", async () => {
		const { id, invitee, owner, workspaceId } = await seedInvite("admin");

		const mine = (await (await request(invitee, "GET", "/invitations/mine")).json()) as Record<string, unknown>[];

		expect(mine).toHaveLength(1);
		expect(mine[0]).toMatchObject({ id, role: "admin", workspaceId, workspaceName: "Home" });
		expect(mine[0]?.token).toBeUndefined();
		expect(await (await request(owner, "GET", "/invitations/mine")).json()).toEqual([]);
		expect((await request(undefined, "GET", "/invitations/mine")).status).toBe(401);
	});

	it("joins through the invitation id, then drops it from the list", async () => {
		const { id, invitee, workspaceId } = await seedInvite("viewer");

		const response = await request(invitee, "POST", `/invitations/${id}/accept`);

		expect(response.status).toBe(200);
		expect(await memberIds(workspaceId)).toContain(invitee.id);
		expect(await (await request(invitee, "GET", "/invitations/mine")).json()).toEqual([]);
	});

	it("refuses to accept someone else's invitation as 403 email_mismatch", async () => {
		const { id, workspaceId } = await seedInvite();
		const intruder = await signUp("intruder");

		expect(await errorOf(await request(intruder, "POST", `/invitations/${id}/accept`))).toEqual({
			code: "USER_UNAUTHORIZED",
			data: { cause: "email_mismatch" },
			status: 403,
		});
		expect(await memberIds(workspaceId)).not.toContain(intruder.id);
	});

	it("lists nothing for an unverified address, and acceptMine refuses it as 403 email_unverified", async () => {
		const owner = await signUp("owner");
		const workspaceId = await seed(owner);
		const unverified = await signUp("unverified", { verified: false });
		const { id } = (await json(await invite(owner, workspaceId, unverified.email))) as { id: string };

		expect(await (await request(unverified, "GET", "/invitations/mine")).json()).toEqual([]);
		expect(await errorOf(await request(unverified, "POST", `/invitations/${id}/accept`))).toEqual({
			code: "USER_UNAUTHORIZED",
			data: { cause: "email_unverified" },
			status: 403,
		});
	});

	it("hides an invite whose workspace was deleted", async () => {
		const { invitee, owner, workspaceId } = await seedInvite();
		await request(owner, "DELETE", `/workspaces/${workspaceId}`);

		expect(await (await request(invitee, "GET", "/invitations/mine")).json()).toEqual([]);
	});
});

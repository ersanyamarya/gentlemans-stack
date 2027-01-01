import { getWorkspaceModel } from "@gentlemans-stack/workspace-domain";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SignInAccounts } from "../src/lib/sign-in/types";
import { createTestAccounts } from "./support/account-deletion";
import { startApp } from "./support/start-app";
import { createTestSignIn } from "./support/test-sign-in";

// What deleting an account does with either sign-in method, on the service as `main.ts` wires it.
const BASE_URL = "http://localhost:33001";
const ORIGIN = "http://localhost:4200";
const PASSWORD = "a-test-password-12345";
const DAY_MS = 86_400_000;

const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
const accounts = {
	erase: vi.fn<SignInAccounts["erase"]>(),
	isFreshSignIn: vi.fn<SignInAccounts["isFreshSignIn"]>(),
	revokeAppleAccess: vi.fn<SignInAccounts["revokeAppleAccess"]>(),
	signOut: vi.fn<SignInAccounts["signOut"]>(),
};
const signIn = { ...createTestSignIn(), options: { ...createTestSignIn().options, user: { deleteUser: { enabled: true } } } };
const start = (restoreDays: number) =>
	startApp({ accounts, baseURL: BASE_URL, logger: logger as never, restoreDays, signIn, trustedOrigins: [ORIGIN] });

let app: Awaited<ReturnType<typeof start>>;
/** The same service with the restore period off. */
let direct: Awaited<ReturnType<typeof start>>;

beforeAll(async () => {
	[app, direct] = await Promise.all([start(30), start(0)]);
}, 60_000);

beforeEach(() => {
	vi.resetAllMocks();
	for (const [name, implementation] of Object.entries(createTestAccounts())) {
		accounts[name as keyof SignInAccounts].mockImplementation(implementation as never);
	}
});

afterAll(async () => {
	await Promise.all([app.close(), direct.close()]);
});

type Person = { email: string; id: string; token: string };
type Target = typeof app;

let calls = 0;
const call = async (target: Target, method: string, path: string, { body, token }: { body?: unknown; token?: string } = {}) => {
	calls += 1;
	const response = await target.fetch(
		new Request(`${BASE_URL}${path}`, {
			body: body === undefined ? undefined : JSON.stringify(body),
			headers: {
				"content-type": "application/json",
				origin: ORIGIN,
				"user-agent": "A Browser",
				// Another address each time, so no rate limit gets in the way.
				"x-forwarded-for": `10.0.${Math.floor(calls / 250)}.${calls % 250}`,
				...(token ? { authorization: `Bearer ${token}` } : {}),
			},
			method,
		})
	);
	const text = await response.text();
	const isJson = response.headers.get("content-type")?.includes("json");
	return { body: isJson && text ? JSON.parse(text) : undefined, status: response.status };
};

const signUp = async (target: Target, name = "person"): Promise<Person> => {
	const email = `${name}-${crypto.randomUUID()}@example.com`;
	const { body } = await call(target, "POST", "/api/auth/sign-up/email", {
		body: { email, name: `Name of ${name}`, password: PASSWORD },
	});
	return { email, id: body.user.id, token: body.token };
};
const logIn = (target: Target, { email }: Person) =>
	call(target, "POST", "/api/auth/sign-in/email", { body: { email, password: PASSWORD } });
const createWorkspace = async (target: Target, { token }: Person, name: string): Promise<string> =>
	(await call(target, "POST", "/api/workspaces", { body: { name }, token })).body.id;
const join = (target: Target, workspaceId: string, { id }: Person, role: string) =>
	getWorkspaceModel(target.connection).updateOne({ _id: workspaceId }, { $push: { members: { role, userId: id } } });
const membersOf = async (target: Target, workspaceId: string) =>
	(await target.domains.workspace.findById(workspaceId))?.members.map(({ role, userId }) => `${userId} ${role}`);
const requestDeletion = (target: Target, { token }: Person, body: unknown = {}) =>
	call(target, "POST", "/api/account/deletion", { body, token });
const restore = (target: Target, restoreToken: string) => call(target, "POST", "/api/account/restore", { body: { restoreToken } });
const deletions = (target: Target) => target.connection.collection<{ _id: string }>("accountDeletions");
/** As if the restore period ended `days` ago. */
const makeDue = (target: Target, { id }: Person, days = 0) =>
	deletions(target).updateOne({ _id: id }, { $set: { purgeAt: new Date(Date.now() - days * DAY_MS - 1) } });
const purgeDue = (target: Target) => target.accountDeletion.purgeDue({ dryRun: false });

describe("deleting an account", () => {
	it("previews what happens to each workspace", async () => {
		const [person, other] = [await signUp(app), await signUp(app, "other")];
		const alone = await createWorkspace(app, person, "Alone");
		const mine = await createWorkspace(app, person, "Mine");
		const theirs = await createWorkspace(app, other, "Theirs");
		await join(app, mine, other, "admin");
		await join(app, theirs, person, "member");

		expect(await call(app, "GET", "/api/account/deletion", { token: person.token })).toEqual({
			body: {
				restoreDays: 30,
				workspaces: [
					{ id: alone, name: "Alone", outcome: "deleted" },
					{ id: mine, name: "Mine", outcome: "new_owner_required" },
					{ id: theirs, name: "Theirs", outcome: "left" },
				],
			},
			status: 200,
		});
	});

	it("needs a session and a fresh sign-in", async () => {
		const person = await signUp(app);
		accounts.isFreshSignIn.mockResolvedValue(false);

		expect((await requestDeletion(app, { ...person, token: "wrong" })).status).toBe(401);
		expect(await requestDeletion(app, person, { idToken: "a-token" })).toMatchObject({
			body: { code: "USER_UNAUTHORIZED", data: { cause: "fresh_sign_in_required" } },
			status: 403,
		});
		expect(accounts.isFreshSignIn).toHaveBeenCalledWith(
			expect.objectContaining({ idToken: "a-token", signedInAt: expect.any(Date), userId: person.id })
		);
		expect(await deletions(app).countDocuments({ _id: person.id })).toBe(0);
	});

	it("refuses an admin who acts as the person, on both ways to delete an account", async () => {
		const actAs = async (target: Target) => {
			const [admin, person] = [await signUp(target, "admin"), await signUp(target)];
			await (await target.auth.$context).internalAdapter.updateUser(admin.id, { role: "admin" });
			const body = { userId: person.id };
			const acting = await call(target, "POST", "/api/auth/admin/impersonate-user", { body, token: admin.token });
			return { ...person, token: acting.body.session.token as string };
		};
		const [acting, actingDirect] = [await actAs(app), await actAs(direct)];

		expect((await requestDeletion(app, acting)).body).toMatchObject({ data: { cause: "impersonating" } });
		expect(await call(direct, "POST", "/api/auth/delete-user", { body: {}, token: actingDirect.token })).toMatchObject({
			body: { code: "IMPERSONATING" },
			status: 403,
		});
		expect(await app.accountDeletion.findDeleted(acting.id)).toBeUndefined();
		expect(await (await direct.auth.$context).internalAdapter.findUserById(actingDirect.id)).not.toBeNull();
	});

	it("changes nothing until a workspace with other members has a new owner", async () => {
		const [person, other] = [await signUp(app), await signUp(app, "other")];
		const shared = await createWorkspace(app, person, "Shared");
		const second = await createWorkspace(app, other, "Second");
		await join(app, shared, other, "member");
		await join(app, second, person, "viewer");

		expect(await requestDeletion(app, person)).toMatchObject({
			body: { code: "RESOURCE_CONFLICT", data: { cause: "new_owner_required", resource: "workspace" } },
			status: 409,
		});
		expect(await membersOf(app, second)).toEqual([`${other.id} owner`, `${person.id} viewer`]);

		await call(app, "POST", `/api/workspaces/${shared}/transfer-owner`, { body: { userId: other.id }, token: person.token });
		expect((await requestDeletion(app, person)).status).toBe(200);
		expect(await membersOf(app, shared)).toEqual([`${other.id} owner`]);
		expect(await membersOf(app, second)).toEqual([`${other.id} owner`]);
	});

	it("never leaves a workspace without an owner when somebody joins at the same moment", async () => {
		for (let round = 0; round < 8; round += 1) {
			// biome-ignore-start lint/performance/noAwaitInLoops: each round is a race of its own
			const [person, guest] = [await signUp(app), await signUp(app, "guest")];
			await (await app.auth.$context).internalAdapter.updateUser(guest.id, { emailVerified: true });
			const workspaceId = await createWorkspace(app, person, "Alone");
			const body = { email: guest.email, role: "member" };
			const { token } = (await call(app, "POST", `/api/workspaces/${workspaceId}/invitations`, { body, token: person.token })).body;

			const [joined, deleted] = await Promise.all([
				call(app, "POST", "/api/invitations/accept", { body: { token }, token: guest.token }),
				requestDeletion(app, person),
			]);

			expect([joined.status, deleted.status].sort()).toEqual([200, 409]);
			expect(await membersOf(app, workspaceId)).toContain(`${person.id} owner`);
			// biome-ignore-end lint/performance/noAwaitInLoops: each round is a race of its own
		}
		// Eight races, each with two sign-ups: too much for the default limit on a busy machine.
	}, 30_000);

	it("signs the person out everywhere and refuses every new session", async () => {
		const [admin, person] = [await signUp(app, "admin"), await signUp(app)];
		await (await app.auth.$context).internalAdapter.updateUser(admin.id, { role: "admin" });
		const other = { ...person, token: (await logIn(app, person)).body.token as string };
		const before = Date.now();

		const { body, status } = await requestDeletion(app, person);

		expect(status).toBe(200);
		expect(Date.parse(body.purgeAt) - Date.parse(body.deletedAt)).toBe(30 * DAY_MS);
		expect(Date.parse(body.deletedAt)).toBeGreaterThanOrEqual(before);
		expect(body).toMatchObject({ appleAccess: "not_needed", restoreToken: expect.any(String) });
		expect(accounts.signOut).toHaveBeenCalledWith(expect.objectContaining({ userId: person.id }));
		for (const { token } of [person, other]) {
			// biome-ignore lint/performance/noAwaitInLoops: one after another, so a failure names the session
			expect((await call(app, "GET", "/api/auth/get-session", { token })).body).toBeNull();
			expect((await call(app, "GET", "/api/workspaces", { token })).status).toBe(401);
		}
		expect(await logIn(app, person)).toEqual({
			body: {
				appleAccess: "not_needed",
				code: "ACCOUNT_DELETED",
				deletedAt: body.deletedAt,
				message: "This account is deleted.",
				purgeAt: body.purgeAt,
				restoreToken: expect.any(String),
			},
			status: 403,
		});
		const acting = await call(app, "POST", "/api/auth/admin/impersonate-user", { body: { userId: person.id }, token: admin.token });
		expect(acting.body.code).toBe("ACCOUNT_DELETED");
		expect(acting.body).not.toHaveProperty("restoreToken");
	});

	it("is blocked even when a crash left its sessions behind", async () => {
		const person = await signUp(app);
		const { internalAdapter } = await app.auth.$context;
		const ending = vi.spyOn(internalAdapter, "deleteUserSessions").mockRejectedValueOnce(new Error("The database went away"));
		expect((await requestDeletion(app, person)).status).toBe(200);
		ending.mockRestore();

		expect(await internalAdapter.listSessions(person.id)).toHaveLength(1);
		expect((await call(app, "GET", "/api/workspaces", { token: person.token })).status).toBe(401);
		expect((await call(app, "GET", "/api/auth/get-session?disableCookieCache=true", { token: person.token })).body).toBeNull();
		expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ step: "end_sessions" }));
	});
});

describe("restoring an account", () => {
	it("brings back workspaces, roles and open invitations, once per deletion", async () => {
		const [person, other, guest] = [await signUp(app), await signUp(app, "other"), await signUp(app, "guest")];
		await (await app.auth.$context).internalAdapter.updateUser(guest.id, { emailVerified: true });
		const alone = await createWorkspace(app, person, "Alone");
		const shared = await createWorkspace(app, other, "Shared");
		const gone = await createWorkspace(app, other, "Gone");
		await join(app, shared, person, "admin");
		await join(app, gone, person, "viewer");
		const invite = async (email: string): Promise<{ id: string; token: string }> =>
			(await call(app, "POST", `/api/workspaces/${alone}/invitations`, { body: { email, role: "member" }, token: person.token }))
				.body;
		const invitation = await invite(guest.email);
		const revoked = await invite("someone@example.com");
		await call(app, "DELETE", `/api/workspaces/${alone}/invitations/${revoked.id}`, { token: person.token });
		const accept = () => call(app, "POST", "/api/invitations/accept", { body: { token: invitation.token }, token: guest.token });

		const first = (await requestDeletion(app, person)).body.restoreToken as string;
		await call(app, "DELETE", `/api/workspaces/${gone}`, { token: other.token });
		// Nobody can move into a workspace that is about to go.
		expect((await accept()).body).toMatchObject({ data: { cause: "invite_used" } });
		const { restoreToken } = (await logIn(app, person)).body;

		expect(await restore(app, restoreToken)).toEqual({ body: { missingWorkspaces: ["Gone"] }, status: 200 });
		// An answer that got lost is asked for again.
		expect(await restore(app, restoreToken)).toEqual({ body: { missingWorkspaces: [] }, status: 200 });

		const back = (await logIn(app, person)).body.token as string;
		expect((await call(app, "GET", "/api/workspaces", { token: back })).body.map(({ id }: { id: string }) => id)).toEqual([
			alone,
			shared,
		]);
		expect(await membersOf(app, shared)).toEqual([`${other.id} owner`, `${person.id} admin`]);
		const open = await call(app, "GET", `/api/workspaces/${alone}/invitations`, { token: back });
		expect(open.body.map(({ id }: { id: string }) => id)).toEqual([invitation.id]);
		expect((await accept()).status).toBe(200);
		const rows = await app.connection.collection("audit_events").find({ "actor.id": person.id }).toArray();
		expect(rows.map(({ action }) => action)).toEqual(expect.arrayContaining(["account_deleted", "account_restored"]));

		// The old tokens do not undo a new deletion.
		await call(app, "POST", `/api/workspaces/${alone}/transfer-owner`, { body: { userId: guest.id }, token: back });
		expect((await requestDeletion(app, { ...person, token: back })).status).toBe(200);
		expect((await restore(app, first)).body).toMatchObject({ data: { cause: "account_not_restorable" } });
		expect(await app.accountDeletion.findDeleted(person.id)).toBeDefined();
	});

	it("refuses a token that is made up, changed or too old", async () => {
		const person = await signUp(app);
		const { restoreToken } = (await requestDeletion(app, person)).body;
		const [payload, signature] = (restoreToken as string).split(".") as [string, string];
		const [, ...rest] = JSON.parse(Buffer.from(payload, "base64url").toString());
		const forged = Buffer.from(JSON.stringify(["someone-else", ...rest])).toString("base64url");

		for (const token of ["nonsense", `${payload}.`, `${payload}.AAAA`, `${forged}.${signature}`]) {
			// biome-ignore lint/performance/noAwaitInLoops: one after another, so a failure names the token
			expect(await restore(app, token)).toMatchObject({ body: { data: { cause: "invalid_token" } }, status: 401 });
		}
		const now = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 15 * 60_000 + 1000);
		expect((await restore(app, restoreToken)).body).toMatchObject({ data: { cause: "expired_token" } });
		now.mockRestore();
		expect(await app.accountDeletion.findDeleted(person.id)).toBeDefined();
	});

	it("is refused once the account is due, even before the purge ran", async () => {
		const person = await signUp(app);
		const { restoreToken } = (await requestDeletion(app, person)).body;
		await makeDue(app, person);

		expect(await restore(app, restoreToken)).toMatchObject({
			body: { data: { cause: "account_not_restorable", resource: "account" } },
			status: 409,
		});
		expect((await logIn(app, person)).body).not.toHaveProperty("restoreToken");
		await purgeDue(app);
		expect((await restore(app, restoreToken)).status).toBe(409);
	});
});

describe("the purge", () => {
	/** A person with something in every place the purge has to reach, and someone they share a workspace with. */
	const populated = async () => {
		const [person, other] = [await signUp(app), await signUp(app, "other")];
		const alone = await createWorkspace(app, person, "Alone");
		const shared = await createWorkspace(app, other, "Shared");
		await call(app, "PATCH", `/api/workspaces/${alone}`, { body: { name: "Secret", version: 0 }, token: person.token });
		await call(app, "POST", `/api/workspaces/${alone}/invitations`, {
			body: { email: "friend@example.com", role: "member" },
			token: person.token,
		});
		await call(app, "POST", `/api/workspaces/${shared}/invitations`, {
			body: { email: person.email.toUpperCase(), role: "member" },
			token: other.token,
		});
		await join(app, shared, person, "member");
		for (const { id } of [person, other]) {
			// biome-ignore lint/performance/noAwaitInLoops: two writes
			await app.idempotencyStore.claim(`key-${id}`, { done: true, fingerprint: "f", output: { name: "x" }, subject: id }, DAY_MS);
		}
		return { alone, other, person, shared };
	};
	const count = (name: string, filter: object) => app.connection.collection(name).countDocuments(filter);

	it("erases what belongs to the person and leaves the others alone, and a second run changes nothing", async () => {
		const { alone, other, person, shared } = await populated();
		await requestDeletion(app, person);
		expect(await app.accountDeletion.purge(person.id)).toBe(false);
		await makeDue(app, person);

		expect(await app.accountDeletion.purgeDue({ dryRun: true })).toEqual({ due: 1, failed: 0, purged: 0 });
		expect(await app.domains.workspace.findById(alone)).toBeDefined();
		expect(accounts.erase).not.toHaveBeenCalled();
		expect(await purgeDue(app)).toEqual({ due: 1, failed: 0, purged: 1 });

		expect(accounts.erase).toHaveBeenCalledWith(expect.objectContaining({ userId: person.id }));
		expect(await app.domains.workspace.findById(alone)).toBeUndefined();
		expect(await membersOf(app, shared)).toEqual([`${other.id} owner`]);
		expect(await count("workspaceInvitations", { email: person.email })).toBe(0);
		expect(await count("workspaceInvitations", { email: "friend@example.com" })).toBe(0);
		expect(await count("idempotency_keys", { subject: person.id })).toBe(0);
		expect(await count("idempotency_keys", { subject: other.id })).toBe(1);
		expect(await (await app.auth.$context).internalAdapter.findUserById(person.id)).toBeNull();
		expect(await count("accountDeletions", { _id: person.id as never })).toBe(0);

		const rows = await app.connection
			.collection("audit_events")
			.find({ $or: [{ "actor.id": person.id }, { workspaceId: { $in: [alone, shared] } }] })
			.toArray();
		expect(rows.map(({ action }) => action)).toEqual(
			expect.arrayContaining(["account_deleted", "member.invited", "workspace.renamed"])
		);
		const text = JSON.stringify(rows).toLowerCase();
		for (const trace of [person.email, "name of person", "friend@example.com", "secret"]) {
			expect(text).not.toContain(trace);
		}
		expect(rows.filter(({ actor }) => actor.id === person.id).some(({ context }) => context.ip || context.userAgent)).toBe(false);
		expect(rows.find(({ actor }) => actor.id === other.id)).toMatchObject({
			actor: { email: other.email, name: "Name of other" },
			context: { ip: expect.any(String), userAgent: "A Browser" },
		});

		const snapshot = async () =>
			JSON.stringify(
				await Promise.all(
					["audit_events", "idempotency_keys", "user", "workspaceInvitations", "workspaces"].map((name) =>
						app.connection.collection(name).find().toArray()
					)
				)
			);
		const before = await snapshot();
		expect(await purgeDue(app)).toEqual({ due: 0, failed: 0, purged: 0 });
		expect(await snapshot()).toBe(before);
		expect((await call(app, "GET", `/api/workspaces/${shared}`, { token: other.token })).status).toBe(200);
		// The address is free again, and belongs to somebody new.
		const again = await call(app, "POST", "/api/auth/sign-up/email", {
			body: { email: person.email, name: "New", password: PASSWORD },
		});
		expect(again.body.user.id).not.toBe(person.id);
	});

	it.each(["erase", "transaction", "user", "record"] as const)("carries on after a crash at the step: %s", async (step) => {
		const { alone, person } = await populated();
		const { restoreToken } = (await requestDeletion(app, person)).body;
		await makeDue(app, person);
		const { internalAdapter } = await app.auth.$context;
		const crash = new Error("Crash");
		const broken = {
			erase: () => accounts.erase.mockRejectedValueOnce(crash),
			record: () => vi.spyOn(app.domains.accountDeletion, "finishPurge").mockRejectedValueOnce(crash),
			transaction: () => vi.spyOn(app.idempotencyStore, "deleteSubject").mockRejectedValueOnce(crash),
			user: () => vi.spyOn(internalAdapter, "deleteUser").mockRejectedValueOnce(crash),
		}[step]();

		expect(await purgeDue(app)).toEqual({ due: 1, failed: 1, purged: 0 });
		expect(logger.error).toHaveBeenCalledWith({ error: "Crash", message: "Account purge failed", userId: person.id });
		// Half erased is not restorable, whatever the clock says.
		await deletions(app).updateOne({ _id: person.id }, { $set: { purgeAt: new Date(Date.now() + DAY_MS) } });
		expect((await restore(app, restoreToken)).status).toBe(409);
		await makeDue(app, person);

		expect(await purgeDue(app)).toEqual({ due: 1, failed: 0, purged: 1 });
		broken.mockRestore();
		expect(await internalAdapter.findUserById(person.id)).toBeNull();
		expect(await app.domains.workspace.findById(alone)).toBeUndefined();
		expect(await count("accountDeletions", { _id: person.id as never })).toBe(0);
	});

	it("does not stop at an account that fails", async () => {
		const [first, second] = [await signUp(app, "first"), await signUp(app, "second")];
		await requestDeletion(app, first);
		await requestDeletion(app, second);
		await makeDue(app, first, 2);
		await makeDue(app, second, 1);
		accounts.erase.mockRejectedValueOnce(new Error("Firebase refused"));

		expect(await purgeDue(app)).toEqual({ due: 2, failed: 1, purged: 1 });
		expect(await purgeDue(app)).toEqual({ due: 1, failed: 0, purged: 1 });
	});

	it("takes the person out of a shared workspace they got into while being deleted", async () => {
		const [person, other] = [await signUp(app), await signUp(app, "other")];
		const shared = await createWorkspace(app, other, "Shared");
		await requestDeletion(app, person);
		await join(app, shared, person, "member");
		await makeDue(app, person);

		expect(await purgeDue(app)).toMatchObject({ purged: 1 });
		expect(await membersOf(app, shared)).toEqual([`${other.id} owner`]);
	});
});

describe("Sign in with Apple", () => {
	const appleToken = { type: "authorization_code", value: "a-code" };

	it("hands over what the app sent, before the provider's sign-out, and records the answer", async () => {
		const person = await signUp(app);
		accounts.revokeAppleAccess.mockResolvedValue("revoked");

		expect((await requestDeletion(app, person, { appleToken, idToken: "an-id-token" })).body.appleAccess).toBe("revoked");
		expect(accounts.revokeAppleAccess).toHaveBeenCalledWith(
			expect.objectContaining({ appleToken, idToken: "an-id-token", userId: person.id })
		);
		expect(accounts.revokeAppleAccess.mock.invocationCallOrder[0]).toBeLessThan(accounts.signOut.mock.invocationCallOrder[0] ?? 0);
		expect((await logIn(app, person)).body.appleAccess).toBe("revoked");
		await makeDue(app, person);
		await purgeDue(app);
		expect(accounts.revokeAppleAccess).toHaveBeenCalledTimes(1);
	});

	it("deletes the account although Apple fails, and tries again with a new code", async () => {
		const person = await signUp(app);
		accounts.revokeAppleAccess.mockRejectedValueOnce(new Error("Apple is down"));
		const { appleAccess, restoreToken } = (await requestDeletion(app, person, { appleToken })).body;
		expect(appleAccess).toBe("pending");
		expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ error: "Apple is down", step: "revoke_apple_access" }));
		expect((await logIn(app, person)).body).toMatchObject({ appleAccess: "pending", code: "ACCOUNT_DELETED" });

		accounts.revokeAppleAccess.mockResolvedValue("revoked");
		const retry = () =>
			call(app, "POST", "/api/account/deletion/apple-access", { body: { appleToken, idToken: "new", restoreToken } });
		expect(await retry()).toEqual({ body: { appleAccess: "revoked" }, status: 200 });
		expect(await retry()).toEqual({ body: { appleAccess: "revoked" }, status: 200 });
		expect(accounts.revokeAppleAccess).toHaveBeenCalledTimes(2);

		await restore(app, restoreToken);
		expect(await retry()).toMatchObject({ body: { data: { cause: "account_not_restorable" } }, status: 409 });
	});

	it("holds the purge back for three days while Apple fails, then erases the account anyway", async () => {
		const person = await signUp(app);
		accounts.revokeAppleAccess.mockRejectedValue(new Error("Apple is down"));
		await requestDeletion(app, person);
		await makeDue(app, person, 2);
		expect(await purgeDue(app)).toEqual({ due: 1, failed: 1, purged: 0 });
		expect(accounts.erase).not.toHaveBeenCalled();

		await makeDue(app, person, 3);
		expect(await purgeDue(app)).toEqual({ due: 1, failed: 0, purged: 1 });
	});

	it("does not hold the purge back for a code only the person could bring", async () => {
		const person = await signUp(app);
		accounts.revokeAppleAccess.mockResolvedValue("pending");
		await requestDeletion(app, person);
		await makeDue(app, person);

		expect(await purgeDue(app)).toEqual({ due: 1, failed: 0, purged: 1 });
		expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ userId: person.id }));
	});
});

describe("without a restore period", () => {
	const isErased = async ({ id }: Person) =>
		(await (await direct.auth.$context).internalAdapter.findUserById(id)) === null &&
		(await deletions(direct).countDocuments({ _id: id })) === 0;
	const auditText = async ({ id }: Person) =>
		JSON.stringify(await direct.connection.collection("audit_events").find({ "actor.id": id }).toArray());

	it("erases the account at once", async () => {
		const person = await signUp(direct);
		const alone = await createWorkspace(direct, person, "Alone");

		const { body, status } = await requestDeletion(direct, person);

		expect(status).toBe(200);
		expect(body.purgeAt).toBe(body.deletedAt);
		expect(body).not.toHaveProperty("restoreToken");
		expect(await isErased(person)).toBe(true);
		expect(await direct.domains.workspace.findById(alone)).toBeUndefined();
		expect(await auditText(person)).toContain("account_deleted");
		expect(await auditText(person)).not.toContain(person.email);
	});

	it("leaves an account whose erasing failed blocked, for the next purge", async () => {
		const person = await signUp(direct);
		accounts.erase.mockRejectedValueOnce(new Error("Crash"));

		expect((await requestDeletion(direct, person)).status).toBe(200);
		expect((await logIn(direct, person)).body.code).toBe("ACCOUNT_DELETED");
		expect(await purgeDue(direct)).toEqual({ due: 1, failed: 0, purged: 1 });
		expect(await isErased(person)).toBe(true);
	});

	it("does the same through Better Auth's own route, and leaves no name in the audit feed", async () => {
		const person = await signUp(direct);
		const alone = await createWorkspace(direct, person, "Alone");

		const deleted = await call(direct, "POST", "/api/auth/delete-user", { body: { password: PASSWORD }, token: person.token });

		expect(deleted).toMatchObject({ body: { success: true }, status: 200 });
		expect(await isErased(person)).toBe(true);
		expect(await direct.domains.workspace.findById(alone)).toBeUndefined();
		expect(await auditText(person)).toContain("account_deleted");
		for (const trace of [person.email, "Name of person", "A Browser"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one after another, so a failure names the trace
			expect(await auditText(person)).not.toContain(trace);
		}
	});

	it("asks for a new owner on Better Auth's own route too", async () => {
		const [person, other] = [await signUp(direct), await signUp(direct, "other")];
		await join(direct, await createWorkspace(direct, person, "Shared"), other, "member");

		const refused = await call(direct, "POST", "/api/auth/delete-user", { body: { password: PASSWORD }, token: person.token });

		expect(refused).toMatchObject({ body: { code: "NEW_OWNER_REQUIRED" }, status: 409 });
		expect((await logIn(direct, person)).status).toBe(200);
	});

	it("says so when Better Auth's own route could only block the account, and keeps the user for the purge", async () => {
		const person = await signUp(direct);
		accounts.erase.mockRejectedValueOnce(new Error("Crash"));

		const unfinished = await call(direct, "POST", "/api/auth/delete-user", { body: { password: PASSWORD }, token: person.token });

		expect(unfinished).toMatchObject({ body: { code: "ACCOUNT_DELETION_UNFINISHED" }, status: 503 });
		expect(await (await direct.auth.$context).internalAdapter.findUserById(person.id)).not.toBeNull();
		expect(await purgeDue(direct)).toMatchObject({ purged: 1 });
		expect(await isErased(person)).toBe(true);
	});

	it("turns Better Auth's own route off when there is a restore period", async () => {
		const person = await signUp(app);
		const body = { password: PASSWORD };

		expect((await call(app, "POST", "/api/auth/delete-user", { body, token: person.token })).status).toBe(404);
		expect((await logIn(app, person)).status).toBe(200);
	});
});

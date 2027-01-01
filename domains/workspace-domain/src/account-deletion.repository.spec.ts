import { createRunInTransaction } from "@gentlemans-stack/mongodb-connector/transaction";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { ClientSession, Connection } from "mongoose";
import { createConnection, Types } from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createAccountDeletionDomainRepository } from "./account-deletion.repository";
import { getAccountDeletionModel } from "./account-deletion.schema";
import { createInvitationDomainRepository } from "./invitation.repository";
import { getInvitationModel } from "./invitation.schema";
import { createWorkspaceDomainRepository } from "./workspace.repository";
import { getWorkspaceModel } from "./workspace.schema";

const DAY_MS = 86_400_000;
const DELETED_AT = new Date("2026-11-01T10:00:00.000Z");
const PURGE_AT = new Date("2026-12-01T10:00:00.000Z");
const shift = (date: Date, ms: number) => new Date(date.getTime() + ms);

let connection: Connection;
let replSet: MongoMemoryReplSet;
const logger = { info: vi.fn() } as unknown as Parameters<typeof createAccountDeletionDomainRepository>[1];

beforeAll(async () => {
	replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
	connection = await createConnection(replSet.getUri(), { dbName: `account-deletion-${process.pid}` }).asPromise();
	await Promise.all([getAccountDeletionModel, getInvitationModel, getWorkspaceModel].map((model) => model(connection).init()));
}, 60_000);

afterEach(async () => {
	await Promise.all(Object.values(connection.collections).map((collection) => collection.deleteMany({})));
});

afterAll(async () => {
	await connection?.close();
	await replSet?.stop();
});

const inTransaction = <T>(work: (session: ClientSession) => Promise<T>) => createRunInTransaction(connection)(work);

describe("createAccountDeletionDomainRepository", () => {
	const deletions = () => createAccountDeletionDomainRepository(connection, logger);
	const leftWorkspaces = [{ name: "Home", role: "admin" as const, workspaceId: new Types.ObjectId().toHexString() }];
	const create = (userId: string, purgeAt = PURGE_AT) =>
		inTransaction((session) => deletions().create({ deletedAt: DELETED_AT, leftWorkspaces, purgeAt, session, userId }));
	const restore = (now: Date, deletedAt = DELETED_AT) =>
		inTransaction((session) => deletions().restore({ deletedAt, now, session, userId: "ada" }));

	it("stores a deletion that waits for Apple and is not being erased", async () => {
		const expected = {
			appleAccess: "pending",
			deletedAt: DELETED_AT,
			leftWorkspaces,
			purgeAt: PURGE_AT,
			purgeStartedAt: null,
			userId: "ada",
		};
		expect(await create("ada")).toMatchObject(expected);
		expect(await deletions().find("ada")).toMatchObject(expected);
		expect(await deletions().find("grace")).toBeUndefined();
		await expect(create("ada")).rejects.toMatchObject({ code: 11_000 });
	});

	it("records what became of Apple's access, for that person only", async () => {
		await create("ada");
		await create("grace");
		await deletions().setAppleAccess({ appleAccess: "revoked", userId: "ada" });

		expect((await deletions().find("ada"))?.appleAccess).toBe("revoked");
		expect((await deletions().find("grace"))?.appleAccess).toBe("pending");
	});

	it("lists the accounts that are due, the longest overdue first", async () => {
		await create("later", shift(PURGE_AT, 1));
		await create("now");
		await create("first", shift(PURGE_AT, -DAY_MS));

		expect(await deletions().listDue(PURGE_AT)).toEqual(["first", "now"]);
	});

	it("restores exactly one deletion, until the moment it is due", async () => {
		await create("ada");
		expect(await restore(PURGE_AT)).toBeUndefined();
		expect(await restore(shift(PURGE_AT, -1), shift(DELETED_AT, 1))).toBeUndefined();

		expect(await restore(shift(PURGE_AT, -1))).toMatchObject({ leftWorkspaces, userId: "ada" });
		expect(await deletions().find("ada")).toBeUndefined();
	});

	it("starts a purge only when it is due, and then refuses a restore", async () => {
		await create("ada");
		expect(await deletions().claimForPurge({ now: shift(PURGE_AT, -1), userId: "ada" })).toBeUndefined();
		await deletions().finishPurge("ada");
		expect(await deletions().find("ada")).toBeDefined();

		expect(await deletions().claimForPurge({ now: PURGE_AT, userId: "ada" })).toMatchObject({ purgeStartedAt: PURGE_AT });
		expect(await restore(shift(PURGE_AT, -1))).toBeUndefined();
		// What a crash left behind is picked up again.
		expect(await deletions().claimForPurge({ now: shift(PURGE_AT, DAY_MS), userId: "ada" })).toBeDefined();
		await deletions().finishPurge("ada");
		expect(await deletions().find("ada")).toBeUndefined();
	});
});

describe("workspaces of a deleted account", () => {
	const workspaces = () => createWorkspaceDomainRepository(connection, logger);
	const invitations = () => createInvitationDomainRepository(connection, logger);
	const join = (workspaceId: string, userId: string) =>
		getWorkspaceModel(connection).updateOne({ _id: workspaceId }, { $push: { members: { role: "member", userId } } });
	const invite = (workspaceId: string, email: string) =>
		invitations().create({
			email,
			expiresAt: PURGE_AT,
			invitedBy: "x",
			role: "member",
			tokenHash: crypto.randomUUID(),
			workspaceId,
		});
	const emails = async () => (await getInvitationModel(connection).find().sort({ email: 1 })).map(({ email }) => email);

	it("lets a member leave, but never the last owner", async () => {
		const { id } = await workspaces().create({ name: "Home", ownerId: "owner" });
		await join(id, "ada");
		const leave = (userId: string) => inTransaction((session) => workspaces().leave({ session, userId, workspaceId: id }));

		expect(await leave("ada")).toBe(true);
		expect(await leave("ada")).toBe(false);
		expect(await leave("owner")).toBe(false);
		expect((await workspaces().findById(id))?.members).toEqual([{ role: "owner", userId: "owner" }]);
	});

	it("puts a member back once, and says when the workspace is gone", async () => {
		const { id } = await workspaces().create({ name: "Home", ownerId: "owner" });
		const add = (workspaceId: string) =>
			inTransaction((session) => workspaces().addMember({ role: "viewer", session, userId: "ada", workspaceId }));

		expect(await add(id)).toBe(true);
		expect(await add(id)).toBe(true);
		expect((await workspaces().findById(id))?.members).toEqual([
			{ role: "owner", userId: "owner" },
			{ role: "viewer", userId: "ada" },
		]);
		expect(await add(new Types.ObjectId().toHexString())).toBe(false);
	});

	it("deletes only the workspaces nobody else is in", async () => {
		const alone = await workspaces().create({ name: "Alone", ownerId: "ada" });
		const shared = await workspaces().create({ name: "Shared", ownerId: "ada" });
		const others = await workspaces().create({ name: "Others", ownerId: "grace" });
		await join(shared.id, "grace");

		expect(await inTransaction((session) => workspaces().deleteSolo({ session, userId: "ada" }))).toEqual([alone.id]);
		expect(await workspaces().findById(alone.id)).toBeUndefined();
		expect(await workspaces().findById(shared.id)).toBeDefined();
		expect(await workspaces().findById(others.id)).toBeDefined();
	});

	it("suspends open invitations and resumes the same ones", async () => {
		const { id } = await workspaces().create({ name: "Home", ownerId: "ada" });
		const other = await workspaces().create({ name: "Other", ownerId: "grace" });
		const open = await invite(id, "open@example.com");
		const revoked = await invite(id, "revoked@example.com");
		await invitations().revoke({ id: revoked.id, now: shift(DELETED_AT, -1), workspaceId: id });
		const used = await invite(id, "used@example.com");
		await getInvitationModel(connection).updateOne({ _id: used.id }, { $set: { usedAt: DELETED_AT } });
		await invite(other.id, "elsewhere@example.com");
		const pending = async (workspaceId: string) =>
			(await invitations().listPending({ now: DELETED_AT, workspaceId })).map((invitation) => invitation.id);
		const change = (step: "resumeForWorkspaces" | "suspendForWorkspaces") =>
			inTransaction((session) => invitations()[step]({ at: DELETED_AT, session, workspaceIds: [id] }));

		await change("suspendForWorkspaces");
		expect(await pending(id)).toEqual([]);
		expect(await pending(other.id)).toHaveLength(1);
		expect((await getInvitationModel(connection).findById(used.id))?.revokedAt).toBeNull();

		await change("resumeForWorkspaces");
		expect(await pending(id)).toEqual([open.id]);
	});

	it("deletes the invitations a person got or used", async () => {
		const { id } = await workspaces().create({ name: "Home", ownerId: "grace" });
		await invite(id, "ada@example.com");
		const used = await invite(id, "old-address@example.com");
		await getInvitationModel(connection).updateOne({ _id: used.id }, { $set: { usedAt: DELETED_AT, usedBy: "ada" } });
		await invite(id, "someone@example.com");
		const remove = (email: string | undefined) =>
			inTransaction((session) => invitations().deleteForUser({ email, session, userId: "ada" }));

		await remove(undefined);
		expect(await emails()).toEqual(["ada@example.com", "someone@example.com"]);
		await remove("Ada@Example.com");
		expect(await emails()).toEqual(["someone@example.com"]);
	});
});

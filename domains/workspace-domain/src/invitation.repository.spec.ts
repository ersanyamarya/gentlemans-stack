import { createHash } from "node:crypto";
import { invitationSchema } from "@gentlemans-stack/workspace-model";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection, Types } from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { MemberAuditHook } from "./audit-hook";
import { createInvitationDomainRepository } from "./invitation.repository";
import { getInvitationModel } from "./invitation.schema";
import { createWorkspaceDomainRepository } from "./workspace.repository";
import { getWorkspaceModel } from "./workspace.schema";

const OBJECT_ID = /^[0-9a-f]{24}$/u;
const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-11-28T10:00:00.000Z");
const IN_A_WEEK = new Date(NOW.getTime() + 7 * DAY_MS);

const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

describe("createInvitationDomainRepository", () => {
	let connection: Connection;
	let replSet: MongoMemoryReplSet;

	const logger = { info: vi.fn() } as unknown as Parameters<typeof createInvitationDomainRepository>[1];

	beforeAll(async () => {
		// Accept runs in a transaction, which a standalone mongod refuses.
		replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
		connection = await createConnection(replSet.getUri(), { dbName: `invitation-domain-${process.pid}` }).asPromise();
		await getWorkspaceModel(connection).init();
		await getInvitationModel(connection).init();
	}, 60_000);

	afterEach(async () => {
		await Promise.all(Object.values(connection.collections).map((collection) => collection.deleteMany({})));
		vi.clearAllMocks();
	});

	afterAll(async () => {
		await connection?.close();
		await replSet?.stop();
	});

	const invitations = () => createInvitationDomainRepository(connection, logger);
	const workspaces = () => createWorkspaceDomainRepository(connection, logger);

	/** A workspace owned by `owner` with one pending invite for `Invitee@Example.com` as a member. */
	const seed = async (overrides: { expiresAt?: Date; role?: "admin" | "member" | "viewer"; token?: string } = {}) => {
		const workspace = await workspaces().create({ name: "Home", ownerId: "owner" });
		const token = overrides.token ?? `token-${new Types.ObjectId().toHexString()}`;
		const invitation = await invitations().create({
			email: "  Invitee@Example.com ",
			expiresAt: overrides.expiresAt ?? IN_A_WEEK,
			invitedBy: "owner",
			role: overrides.role ?? "member",
			tokenHash: hashOf(token),
			workspaceId: workspace.id,
		});
		return { invitation, token, workspaceId: workspace.id };
	};

	const rawInvitation = (id: string) => getInvitationModel(connection).collection.findOne({ _id: new Types.ObjectId(id) });
	const membersOf = async (workspaceId: string) => (await workspaces().findById(workspaceId))?.members;
	const accept = (token: string, overrides: Partial<{ email: string | undefined; now: Date; userId: string }> = {}) =>
		invitations().acceptInvitation({
			email: "invitee@example.com",
			now: NOW,
			tokenHash: hashOf(token),
			userId: "invitee",
			...overrides,
		});

	it("initializes a unique token-hash index and no TTL index", async () => {
		await getInvitationModel(connection).init();
		const indexes = await getInvitationModel(connection).collection.indexes();

		expect(logger.info).not.toHaveBeenCalled();
		expect(indexes).toEqual(expect.arrayContaining([expect.objectContaining({ key: { tokenHash: 1 }, unique: true })]));
		expect(indexes.some((index) => index.expireAfterSeconds !== undefined)).toBe(false);
	});

	describe("create", () => {
		it("stores the email lowercased and only the token hash, and returns a public invitation", async () => {
			const { invitation, token, workspaceId } = await seed();

			expect(invitationSchema.parse(invitation)).toEqual(invitation);
			expect(invitation).toEqual({
				createdAt: expect.any(String),
				email: "invitee@example.com",
				expiresAt: IN_A_WEEK.toISOString(),
				id: expect.stringMatching(OBJECT_ID),
				invitedBy: "owner",
				role: "member",
				workspaceId,
			});

			const raw = await rawInvitation(invitation.id);
			expect(raw?.tokenHash).toBe(hashOf(token));
			expect(JSON.stringify(raw)).not.toContain(token);
			expect(Object.keys(raw ?? {}).sort()).toEqual(
				[
					"__v",
					"_id",
					"createdAt",
					"email",
					"expiresAt",
					"invitedBy",
					"revokedAt",
					"role",
					"tokenHash",
					"updatedAt",
					"usedAt",
					"usedBy",
					"workspaceId",
				].sort()
			);
		});

		it("refuses a second invite with the same token hash", async () => {
			await seed({ token: "same" });

			await expect(seed({ token: "same" })).rejects.toMatchObject({ code: 11_000 });
		});
	});

	describe("listPending", () => {
		it("lists only usable invites of that workspace, oldest first", async () => {
			const { invitation: first, workspaceId } = await seed();
			const second = await invitations().create({
				email: "second@example.com",
				expiresAt: IN_A_WEEK,
				invitedBy: "owner",
				role: "viewer",
				tokenHash: hashOf("second"),
				workspaceId,
			});
			const make = (token: string, expiresAt = IN_A_WEEK) =>
				invitations().create({
					email: "x@example.com",
					expiresAt,
					invitedBy: "owner",
					role: "member",
					tokenHash: hashOf(token),
					workspaceId,
				});
			const used = await make("used");
			await getInvitationModel(connection).updateOne({ _id: used.id }, { usedAt: NOW, usedBy: "someone" });
			const revoked = await make("revoked");
			await invitations().revoke({ id: revoked.id, now: NOW, workspaceId });
			await make("expired", NOW);
			await seed();

			const pending = await invitations().listPending({ now: NOW, workspaceId });

			expect(pending.map(({ id }) => id)).toEqual([first.id, second.id]);
		});
	});

	describe("deleteForWorkspace", () => {
		it("removes that workspace's invites, used or not, and keeps another workspace's", async () => {
			const first = await seed({ token: "first" });
			await accept("first");
			const second = await seed({ token: "second" });
			await invitations().create({
				email: "a@example.com",
				expiresAt: IN_A_WEEK,
				invitedBy: "owner",
				role: "member",
				tokenHash: hashOf("extra"),
				workspaceId: first.workspaceId,
			});

			expect(await invitations().deleteForWorkspace(first.workspaceId)).toBe(2);
			expect(await rawInvitation(first.invitation.id)).toBeNull();
			expect(await rawInvitation(second.invitation.id)).not.toBeNull();
		});
	});

	describe("revoke", () => {
		it("revokes a pending invite once", async () => {
			const { invitation, workspaceId } = await seed();

			expect(await invitations().revoke({ id: invitation.id, now: NOW, workspaceId })).toEqual(invitation);
			expect((await rawInvitation(invitation.id))?.revokedAt).toEqual(NOW);
			expect(await invitations().revoke({ id: invitation.id, now: NOW, workspaceId })).toBeUndefined();
		});

		it("does not touch an invite of another workspace", async () => {
			const { invitation } = await seed();
			const other = await workspaces().create({ name: "Other", ownerId: "intruder" });

			expect(await invitations().revoke({ id: invitation.id, now: NOW, workspaceId: other.id })).toBeUndefined();
			expect((await rawInvitation(invitation.id))?.revokedAt).toBeNull();
		});

		it("does not revoke a used invite or an unknown id", async () => {
			const { invitation, token, workspaceId } = await seed();
			await accept(token);

			expect(await invitations().revoke({ id: invitation.id, now: NOW, workspaceId })).toBeUndefined();
			expect((await rawInvitation(invitation.id))?.revokedAt).toBeNull();
			expect(await invitations().revoke({ id: new Types.ObjectId().toHexString(), now: NOW, workspaceId })).toBeUndefined();
		});
	});

	describe("acceptInvitation", () => {
		it("adds the user with the invited role and marks the invite used, matching the email case-insensitively", async () => {
			const { invitation, token, workspaceId } = await seed({ role: "admin" });

			expect(await accept(token, { email: " INVITEE@example.COM" })).toEqual({ status: "accepted", workspaceId });

			expect(await membersOf(workspaceId)).toEqual([
				{ role: "owner", userId: "owner" },
				{ role: "admin", userId: "invitee" },
			]);
			const raw = await rawInvitation(invitation.id);
			expect(raw?.usedAt).toEqual(NOW);
			expect(raw?.usedBy).toBe("invitee");
		});

		it("answers not_found for an unknown token", async () => {
			await seed();

			expect(await accept("unknown")).toEqual({ status: "not_found" });
		});

		it("refuses a different email or a missing one and changes nothing", async () => {
			const { invitation, token, workspaceId } = await seed();

			expect(await accept(token, { email: "someone-else@example.com" })).toEqual({ status: "email_mismatch" });
			expect(await accept(token, { email: undefined })).toEqual({ status: "email_mismatch" });

			expect(await membersOf(workspaceId)).toEqual([{ role: "owner", userId: "owner" }]);
			expect((await rawInvitation(invitation.id))?.usedAt).toBeNull();
		});

		it("refuses at and after expiresAt", async () => {
			const { token, workspaceId } = await seed({ expiresAt: NOW });

			expect(await accept(token)).toEqual({ status: "invite_expired" });
			expect(await accept(token, { now: new Date(NOW.getTime() + 1) })).toEqual({ status: "invite_expired" });
			expect(await membersOf(workspaceId)).toEqual([{ role: "owner", userId: "owner" }]);
		});

		it("accepts just before expiresAt", async () => {
			const { token, workspaceId } = await seed({ expiresAt: new Date(NOW.getTime() + 1) });

			expect(await accept(token)).toEqual({ status: "accepted", workspaceId });
		});

		it("refuses a second accept, by the same user or another", async () => {
			const { token, workspaceId } = await seed();
			await accept(token);

			expect(await accept(token)).toEqual({ status: "invite_used" });
			expect(await accept(token, { userId: "another" })).toEqual({ status: "invite_used" });
			expect(await membersOf(workspaceId)).toEqual([
				{ role: "owner", userId: "owner" },
				{ role: "member", userId: "invitee" },
			]);
		});

		it("refuses a revoked invite", async () => {
			const { invitation, token, workspaceId } = await seed();
			await invitations().revoke({ id: invitation.id, now: NOW, workspaceId });

			expect(await accept(token)).toEqual({ status: "invite_used" });
			expect(await membersOf(workspaceId)).toEqual([{ role: "owner", userId: "owner" }]);
		});

		it("refuses an existing member and rolls the used mark back, so the invite stays usable", async () => {
			const { invitation, token, workspaceId } = await seed({ role: "viewer" });

			expect(await accept(token, { userId: "owner" })).toEqual({ status: "already_member" });

			expect(await membersOf(workspaceId)).toEqual([{ role: "owner", userId: "owner" }]);
			const raw = await rawInvitation(invitation.id);
			expect(raw?.usedAt).toBeNull();
			expect(raw?.usedBy).toBeNull();
			expect(await accept(token)).toEqual({ status: "accepted", workspaceId });
		});

		it("refuses when the workspace is gone and rolls the used mark back", async () => {
			const { invitation, token, workspaceId } = await seed();
			await workspaces().delete(workspaceId);

			expect(await accept(token)).toEqual({ status: "workspace_not_found" });
			expect((await rawInvitation(invitation.id))?.usedAt).toBeNull();
		});

		it("lets exactly one of several concurrent accepts through", async () => {
			const { token, workspaceId } = await seed();

			const results = await Promise.all([
				accept(token, { userId: "a" }),
				accept(token, { userId: "b" }),
				accept(token, { userId: "c" }),
				accept(token, { userId: "a" }),
			]);

			expect(results.filter(({ status }) => status === "accepted")).toHaveLength(1);
			expect(results.filter(({ status }) => status !== "accepted").map(({ status }) => status)).toEqual([
				"invite_used",
				"invite_used",
				"invite_used",
			]);
			expect(await membersOf(workspaceId)).toHaveLength(2);
		});

		describe("with an audit hook", () => {
			const probeRows = () =>
				connection
					.collection("audit_probe")
					.find({}, { projection: { _id: 0 } })
					.toArray();
			const writeProbe: MemberAuditHook = (change) =>
				connection.collection("audit_probe").insertOne({ after: change.after }, { session: change.session });

			it("calls it in the accept transaction with the joined role, and commits its write with the join", async () => {
				const { invitation, token, workspaceId } = await seed({ role: "viewer" });
				let inTransaction: boolean | undefined;
				const audit = vi.fn<MemberAuditHook>((change) => {
					inTransaction = change.session.inTransaction();
					return writeProbe(change);
				});

				expect(
					await invitations().acceptInvitation({
						audit,
						email: "invitee@example.com",
						now: NOW,
						tokenHash: hashOf(token),
						userId: "invitee",
					})
				).toEqual({
					status: "accepted",
					workspaceId,
				});

				expect(audit).toHaveBeenCalledOnce();
				expect(audit.mock.calls[0]?.[0]).toStrictEqual({
					after: { role: "viewer" },
					invitationId: invitation.id,
					session: expect.anything(),
					workspaceId,
				});
				expect(inTransaction).toBe(true);
				expect(await membersOf(workspaceId)).toContainEqual({ role: "viewer", userId: "invitee" });
				expect((await rawInvitation(invitation.id))?.usedAt).toEqual(NOW);
				expect(await probeRows()).toEqual([{ after: { role: "viewer" } }]);
			});

			it("leaves the invite unused, the member out and no audit write when the hook throws, and rethrows", async () => {
				const { invitation, token, workspaceId } = await seed();
				const audit: MemberAuditHook = async (change) => {
					await writeProbe(change);
					throw new Error("audit write failed");
				};

				await expect(
					invitations().acceptInvitation({
						audit,
						email: "invitee@example.com",
						now: NOW,
						tokenHash: hashOf(token),
						userId: "invitee",
					})
				).rejects.toThrow("audit write failed");

				expect(await membersOf(workspaceId)).toEqual([{ role: "owner", userId: "owner" }]);
				const raw = await rawInvitation(invitation.id);
				expect(raw?.usedAt).toBeNull();
				expect(raw?.usedBy).toBeNull();
				expect(await probeRows()).toEqual([]);
				expect(await accept(token)).toEqual({ status: "accepted", workspaceId });
			});

			it("does not call it for a refused accept", async () => {
				const { token } = await seed();
				const audit = vi.fn<MemberAuditHook>(writeProbe);
				const acceptWith = (userId: string, email = "invitee@example.com") =>
					invitations().acceptInvitation({ audit, email, now: NOW, tokenHash: hashOf(token), userId });

				expect(await acceptWith("owner")).toEqual({ status: "already_member" });
				expect(await acceptWith("invitee", "someone-else@example.com")).toEqual({ status: "email_mismatch" });

				expect(audit).not.toHaveBeenCalled();
				expect(await probeRows()).toEqual([]);
			});
		});
	});

	describe("invitations addressed to an email", () => {
		it("lists the pending invites for the email, ignoring case, used, revoked and expired ones", async () => {
			const { invitation } = await seed();
			await seed({ expiresAt: new Date(NOW.getTime() - DAY_MS) });
			const revoked = await seed();
			await invitations().revoke({ id: revoked.invitation.id, now: NOW, workspaceId: revoked.workspaceId });

			const mine = await invitations().listForEmail({ email: "INVITEE@example.com", now: NOW });

			expect(mine.map(({ id }) => id)).toEqual([invitation.id]);
			expect(await invitations().listForEmail({ email: "other@example.com", now: NOW })).toEqual([]);
			expect(await invitations().listForEmail({ email: undefined, now: NOW })).toEqual([]);
		});

		it("accepts by invitation id for the matching email only", async () => {
			const { invitation, workspaceId } = await seed({ role: "admin" });
			const byId = (email: string, userId: string) =>
				invitations().acceptInvitation({ email, invitationId: invitation.id, now: NOW, userId });

			expect(await byId("someone@example.com", "x")).toEqual({ status: "email_mismatch" });
			expect(await byId("invitee@example.com", "invitee")).toEqual({ status: "accepted", workspaceId });
			expect(await membersOf(workspaceId)).toContainEqual({ role: "admin", userId: "invitee" });
			expect(await byId("invitee@example.com", "invitee")).toEqual({ status: "invite_used" });
		});
	});
});

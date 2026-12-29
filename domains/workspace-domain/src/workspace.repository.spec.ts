import { isAppError } from "@gentlemans-stack/app-errors";
import { workspaceSchema } from "@gentlemans-stack/workspace-model";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection, Types } from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { MemberAuditHook } from "./audit-hook";
import { createWorkspaceDomainRepository } from "./workspace.repository";
import { getWorkspaceModel } from "./workspace.schema";

const objectIdPattern = /^[0-9a-f]{24}$/u;

describe("createWorkspaceDomainRepository", () => {
	let connection: Connection;
	let mongoServer: MongoMemoryReplSet;

	const initializationLogger = { info: vi.fn() } as unknown as Parameters<typeof createWorkspaceDomainRepository>[1];

	beforeAll(async () => {
		// The audit hook runs in a transaction, which a standalone mongod refuses.
		mongoServer = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
		connection = await createConnection(mongoServer.getUri(), { dbName: `workspace-domain-${process.pid}` }).asPromise();
		await getWorkspaceModel(connection).init();
	}, 60_000);

	afterEach(async () => {
		await Promise.all(Object.values(connection.collections).map((collection) => collection.deleteMany({})));
		vi.clearAllMocks();
	});

	afterAll(async () => {
		await connection?.close();
		await mongoServer?.stop();
	});

	const createRepository = () => createWorkspaceDomainRepository(connection, initializationLogger);

	/** A workspace owned by `owner` with an admin, a member and a viewer. */
	const seed = async () => {
		const repository = createRepository();
		const workspace = await repository.create({ name: "Home", ownerId: "owner" });
		const model = getWorkspaceModel(connection);
		await model.updateOne(
			{ _id: workspace.id },
			{
				$push: {
					members: {
						$each: [
							{ role: "admin", userId: "admin" },
							{ role: "member", userId: "member" },
							{ role: "viewer", userId: "viewer" },
						],
					},
				},
			}
		);
		return { repository, workspaceId: workspace.id };
	};

	const probeRows = () =>
		connection
			.collection("audit_probe")
			.find({}, { projection: { _id: 0 } })
			.toArray();

	/** A hook that records its arguments and writes a probe row through the session, optionally throwing afterwards. */
	const probeHook = (fail = false) => {
		const calls: (Parameters<MemberAuditHook>[0] & { inTransaction: boolean })[] = [];
		const hook: MemberAuditHook = async (change) => {
			calls.push({ ...change, inTransaction: change.session.inTransaction() });
			await connection
				.collection("audit_probe")
				.insertOne({ after: change.after, before: change.before }, { ignoreUndefined: true, session: change.session });
			if (fail) {
				throw new Error("audit write failed");
			}
		};
		return { calls, hook };
	};

	const roleOf = async (repository: ReturnType<typeof createRepository>, workspaceId: string, userId: string) =>
		repository.findMemberRole({ userId, workspaceId });

	it("initializes an idempotent model and a multikey index on members.userId", async () => {
		const model = getWorkspaceModel(connection);
		createRepository();

		expect(getWorkspaceModel(connection)).toBe(model);
		expect(initializationLogger.info).toHaveBeenCalledWith({ message: "Initializing Workspace Domain Repository" });
		const indexes = await model.collection.indexes();
		expect(indexes.some((index) => "members.userId" in index.key)).toBe(true);
	});

	describe("create, find and list", () => {
		it("makes the creator the only owner and returns the serialized portable shape", async () => {
			const created = await createRepository().create({ name: "Home", ownerId: "user-1" });

			expect(created.id).toMatch(objectIdPattern);
			expect(created.members).toEqual([{ role: "owner", userId: "user-1" }]);
			expect(workspaceSchema.safeParse(created).success).toBe(true);
		});

		it("lists only the workspaces a user belongs to, oldest first", async () => {
			const repository = createRepository();
			const first = await repository.create({ name: "One", ownerId: "user-1" });
			await repository.create({ name: "Other", ownerId: "user-2" });
			const third = await repository.create({ name: "Three", ownerId: "user-1" });

			const mine = await repository.listForUser("user-1");

			expect(mine.map(({ id }) => id)).toEqual([first.id, third.id]);
			expect(await repository.listForUser("nobody")).toEqual([]);
		});

		it("uses the members.userId index for the lookup", async () => {
			const repository = createRepository();
			await repository.create({ name: "One", ownerId: "user-1" });

			const plan = await getWorkspaceModel(connection).find({ "members.userId": "user-1" }).explain("queryPlanner");

			expect(JSON.stringify(plan)).toContain("IXSCAN");
		});

		it("finds by id, and returns undefined for an unknown id", async () => {
			const repository = createRepository();
			const created = await repository.create({ name: "Home", ownerId: "user-1" });

			expect(await repository.findById(created.id)).toEqual(created);
			expect(await repository.findById(new Types.ObjectId().toHexString())).toBeUndefined();
		});

		it("returns the role of a member, and undefined for a non-member or another workspace", async () => {
			const { repository, workspaceId } = await seed();

			expect(await roleOf(repository, workspaceId, "owner")).toBe("owner");
			expect(await roleOf(repository, workspaceId, "viewer")).toBe("viewer");
			expect(await roleOf(repository, workspaceId, "stranger")).toBeUndefined();
			expect(await roleOf(repository, new Types.ObjectId().toHexString(), "owner")).toBeUndefined();
		});
	});

	describe("rename and delete", () => {
		const refused = (code: string, cause?: string) => (error: unknown) =>
			isAppError(error) && error.code === code && (cause === undefined || (error.metadata as { cause?: string }).cause === cause);

		it("renames, raises the version, and refuses an unknown workspace with RESOURCE_NOT_FOUND", async () => {
			const repository = createRepository();
			const created = await repository.create({ name: "Home", ownerId: "user-1" });

			expect(created.version).toBe(0);
			expect(await repository.rename({ id: created.id, name: "Office", version: 0 })).toMatchObject({ name: "Office", version: 1 });
			await expect(repository.rename({ id: new Types.ObjectId().toHexString(), name: "x", version: 0 })).rejects.toSatisfy(
				refused("RESOURCE_NOT_FOUND")
			);
		});

		it.each([0, 2])("refuses version %i of a workspace at version 1 and keeps its name", async (version) => {
			const repository = createRepository();
			const { id } = await repository.create({ name: "Home", ownerId: "user-1" });
			await repository.rename({ id, name: "Office", version: 0 });

			await expect(repository.rename({ id, name: "Shed", version })).rejects.toSatisfy(
				refused("RESOURCE_CONFLICT", "version_outdated")
			);
			expect(await repository.findById(id)).toMatchObject({ name: "Office", version: 1 });
		});

		it("lets exactly one of two parallel renames through, also on a record stored without a version", async () => {
			const repository = createRepository();
			const { id } = await repository.create({ name: "Home", ownerId: "user-1" });
			await getWorkspaceModel(connection).collection.updateOne({ _id: new Types.ObjectId(id) }, { $unset: { version: 1 } });
			expect((await repository.findById(id))?.version).toBe(0);

			const results = await Promise.allSettled([
				repository.rename({ id, name: "first", version: 0 }),
				repository.rename({ id, name: "second", version: 0 }),
			]);

			expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
			expect((await repository.findById(id))?.version).toBe(1);
		});

		it("does not raise the version for a member change", async () => {
			const { repository, workspaceId } = await seed();

			await repository.setMemberRole({ role: "admin", userId: "member", workspaceId });

			expect((await repository.findById(workspaceId))?.version).toBe(0);
		});

		it("deletes only the sent version", async () => {
			const repository = createRepository();
			const { id } = await repository.create({ name: "Home", ownerId: "user-1" });

			await expect(repository.delete(id, { version: 3 })).rejects.toSatisfy(refused("RESOURCE_CONFLICT", "version_outdated"));
			await expect(repository.delete(id, { version: 0 })).resolves.toMatchObject({ id });
		});

		it("sees its own transaction's workspace when it explains a refusal", async () => {
			const repository = createRepository();
			const session = await connection.startSession();
			await expect(
				session.withTransaction(async () => {
					const { id } = await repository.create({ name: "Home", ownerId: "uncommitted", session });
					await repository.rename({ id, name: "Office", session, version: 5 });
				})
			).rejects.toSatisfy(refused("RESOURCE_CONFLICT", "version_outdated"));
			await session.endSession();
		});

		it("creates and renames inside the caller's transaction", async () => {
			const repository = createRepository();
			const session = await connection.startSession();
			await expect(
				session.withTransaction(async () => {
					const { id } = await repository.create({ name: "Home", ownerId: "rolled-back", session });
					await repository.rename({ id, name: "Office", session, version: 0 });
					throw new Error("abort");
				})
			).rejects.toThrow("abort");
			await session.endSession();

			expect(await repository.listForUser("rolled-back")).toEqual([]);
		});

		it("deletes, and refuses an unknown workspace with RESOURCE_NOT_FOUND", async () => {
			const repository = createRepository();
			const created = await repository.create({ name: "Home", ownerId: "user-1" });

			expect((await repository.delete(created.id)).id).toBe(created.id);
			expect(await repository.findById(created.id)).toBeUndefined();
			await expect(repository.delete(created.id)).rejects.toSatisfy(
				(error) => isAppError(error) && error.code === "RESOURCE_NOT_FOUND"
			);
		});
	});

	describe("setMemberRole", () => {
		it("changes a member's role and leaves the others alone", async () => {
			const { repository, workspaceId } = await seed();

			expect(await repository.setMemberRole({ role: "admin", userId: "member", workspaceId })).toEqual({ status: "updated" });

			expect(await roleOf(repository, workspaceId, "member")).toBe("admin");
			expect(await roleOf(repository, workspaceId, "viewer")).toBe("viewer");
			expect(await roleOf(repository, workspaceId, "owner")).toBe("owner");
		});

		it("reports an unknown member and an unknown workspace", async () => {
			const { repository, workspaceId } = await seed();

			expect(await repository.setMemberRole({ role: "viewer", userId: "stranger", workspaceId })).toEqual({
				status: "member_not_found",
			});
			expect(
				await repository.setMemberRole({ role: "viewer", userId: "member", workspaceId: new Types.ObjectId().toHexString() })
			).toEqual({ status: "not_found" });
		});

		it("refuses to demote the last owner, and leaves the workspace unchanged", async () => {
			const { repository, workspaceId } = await seed();

			expect(await repository.setMemberRole({ role: "admin", userId: "owner", workspaceId })).toEqual({ status: "last_owner" });

			expect(await roleOf(repository, workspaceId, "owner")).toBe("owner");
		});

		it("allows demoting an owner while another owner exists, then refuses for the one left", async () => {
			const { repository, workspaceId } = await seed();
			await getWorkspaceModel(connection).updateOne(
				{ _id: workspaceId, "members.userId": "admin" },
				{ $set: { "members.$.role": "owner" } }
			);

			expect(await repository.setMemberRole({ role: "member", userId: "owner", workspaceId })).toEqual({ status: "updated" });
			expect(await repository.setMemberRole({ role: "member", userId: "admin", workspaceId })).toEqual({ status: "last_owner" });
			expect(await roleOf(repository, workspaceId, "admin")).toBe("owner");
		});

		it("never leaves a workspace without an owner when two owners demote each other at once", async () => {
			const { repository, workspaceId } = await seed();
			await getWorkspaceModel(connection).updateOne(
				{ _id: workspaceId, "members.userId": "admin" },
				{ $set: { "members.$.role": "owner" } }
			);

			const results = await Promise.all([
				repository.setMemberRole({ role: "viewer", userId: "owner", workspaceId }),
				repository.setMemberRole({ role: "viewer", userId: "admin", workspaceId }),
			]);

			expect(results.filter(({ status }) => status === "updated")).toHaveLength(1);
			expect(results.filter(({ status }) => status === "last_owner")).toHaveLength(1);
			const roles = await Promise.all([roleOf(repository, workspaceId, "owner"), roleOf(repository, workspaceId, "admin")]);
			expect(roles.filter((role) => role === "owner")).toHaveLength(1);
		});

		describe("with an audit hook", () => {
			it("calls it in the change's transaction with before and after, and commits its write with the change", async () => {
				const { repository, workspaceId } = await seed();
				const { calls, hook } = probeHook();

				expect(await repository.setMemberRole({ audit: hook, role: "admin", userId: "member", workspaceId })).toEqual({
					status: "updated",
				});

				expect(calls).toHaveLength(1);
				expect(calls[0]).toEqual({
					after: { role: "admin" },
					before: { role: "member" },
					inTransaction: true,
					session: expect.anything(),
				});

				expect(await roleOf(repository, workspaceId, "member")).toBe("admin");
				expect(await probeRows()).toEqual([{ after: { role: "admin" }, before: { role: "member" } }]);
			});

			it("rolls the role change and the audit write back when the hook throws, and rethrows", async () => {
				const { repository, workspaceId } = await seed();
				const { hook } = probeHook(true);

				await expect(repository.setMemberRole({ audit: hook, role: "admin", userId: "member", workspaceId })).rejects.toThrow(
					"audit write failed"
				);

				expect(await roleOf(repository, workspaceId, "member")).toBe("member");
				expect(await probeRows()).toEqual([]);
			});

			it("does not call it for a denied change and returns the same statuses as without it", async () => {
				const { repository, workspaceId } = await seed();
				const audit = vi.fn<MemberAuditHook>();

				expect(await repository.setMemberRole({ audit, role: "admin", userId: "owner", workspaceId })).toEqual({
					status: "last_owner",
				});
				expect(await repository.setMemberRole({ audit, role: "viewer", userId: "stranger", workspaceId })).toEqual({
					status: "member_not_found",
				});
				expect(
					await repository.setMemberRole({
						audit,
						role: "viewer",
						userId: "member",
						workspaceId: new Types.ObjectId().toHexString(),
					})
				).toEqual({ status: "not_found" });

				expect(audit).not.toHaveBeenCalled();
				expect(await roleOf(repository, workspaceId, "owner")).toBe("owner");
			});
		});
	});

	describe("removeMember", () => {
		it("removes a member and keeps the rest", async () => {
			const { repository, workspaceId } = await seed();

			expect(await repository.removeMember({ userId: "viewer", workspaceId })).toEqual({ status: "updated" });

			expect(await roleOf(repository, workspaceId, "viewer")).toBeUndefined();
			expect(await roleOf(repository, workspaceId, "member")).toBe("member");
		});

		it("refuses to remove the last owner", async () => {
			const { repository, workspaceId } = await seed();

			expect(await repository.removeMember({ userId: "owner", workspaceId })).toEqual({ status: "last_owner" });

			expect(await roleOf(repository, workspaceId, "owner")).toBe("owner");
		});

		it("reports an unknown member and an unknown workspace", async () => {
			const { repository, workspaceId } = await seed();

			expect(await repository.removeMember({ userId: "stranger", workspaceId })).toEqual({ status: "member_not_found" });
			expect(await repository.removeMember({ userId: "member", workspaceId: new Types.ObjectId().toHexString() })).toEqual({
				status: "not_found",
			});
		});

		describe("with an audit hook", () => {
			it("calls it in the change's transaction with the removed role, and commits its write with the removal", async () => {
				const { repository, workspaceId } = await seed();
				const { calls, hook } = probeHook();

				expect(await repository.removeMember({ audit: hook, userId: "viewer", workspaceId })).toEqual({ status: "updated" });

				expect(calls).toHaveLength(1);
				expect(calls[0]).toStrictEqual({ before: { role: "viewer" }, inTransaction: true, session: expect.anything() });
				expect(await roleOf(repository, workspaceId, "viewer")).toBeUndefined();
				expect(await probeRows()).toEqual([{ before: { role: "viewer" } }]);
			});

			it("keeps the member and drops the audit write when the hook throws, and rethrows", async () => {
				const { repository, workspaceId } = await seed();
				const { hook } = probeHook(true);

				await expect(repository.removeMember({ audit: hook, userId: "viewer", workspaceId })).rejects.toThrow("audit write failed");

				expect(await roleOf(repository, workspaceId, "viewer")).toBe("viewer");
				expect(await probeRows()).toEqual([]);
			});

			it("does not call it for a denied removal and returns the same statuses as without it", async () => {
				const { repository, workspaceId } = await seed();
				const audit = vi.fn<MemberAuditHook>();

				expect(await repository.removeMember({ audit, userId: "owner", workspaceId })).toEqual({ status: "last_owner" });
				expect(await repository.removeMember({ audit, userId: "stranger", workspaceId })).toEqual({
					status: "member_not_found",
				});
				expect(await repository.removeMember({ audit, userId: "member", workspaceId: new Types.ObjectId().toHexString() })).toEqual(
					{ status: "not_found" }
				);

				expect(audit).not.toHaveBeenCalled();
				expect(await roleOf(repository, workspaceId, "owner")).toBe("owner");
			});
		});
	});

	describe("transferOwnership", () => {
		it("makes the target the owner and the caller an admin in one update", async () => {
			const { repository, workspaceId } = await seed();

			expect(await repository.transferOwnership({ fromUserId: "owner", toUserId: "member", workspaceId })).toEqual({
				status: "updated",
			});

			expect(await roleOf(repository, workspaceId, "member")).toBe("owner");
			expect(await roleOf(repository, workspaceId, "owner")).toBe("admin");
			const workspace = await repository.findById(workspaceId);
			expect(workspace?.members.filter(({ role }) => role === "owner")).toHaveLength(1);
		});

		it("refuses when the caller is not an owner", async () => {
			const { repository, workspaceId } = await seed();

			expect(await repository.transferOwnership({ fromUserId: "admin", toUserId: "member", workspaceId })).toEqual({
				status: "not_owner",
			});
			expect(await roleOf(repository, workspaceId, "owner")).toBe("owner");
		});

		it("refuses a target who is not a member, and an unknown workspace", async () => {
			const { repository, workspaceId } = await seed();

			expect(await repository.transferOwnership({ fromUserId: "owner", toUserId: "stranger", workspaceId })).toEqual({
				status: "member_not_found",
			});
			expect(
				await repository.transferOwnership({
					fromUserId: "owner",
					toUserId: "member",
					workspaceId: new Types.ObjectId().toHexString(),
				})
			).toEqual({ status: "not_found" });
			expect(await roleOf(repository, workspaceId, "owner")).toBe("owner");
		});
	});
});

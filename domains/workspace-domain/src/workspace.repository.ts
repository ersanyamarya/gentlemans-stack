import { AppError } from "@gentlemans-stack/app-errors";
import { matchVersion } from "@gentlemans-stack/mongodb-connector/record-version";
import { createRunInTransaction } from "@gentlemans-stack/mongodb-connector/transaction";
import type { Workspace, WorkspaceRole } from "@gentlemans-stack/workspace-model";
import { workspaceSchema } from "@gentlemans-stack/workspace-model";
import type { Log } from "evlog";
import type { ClientSession, Connection } from "mongoose";
import type { MemberAuditHook } from "./audit-hook";
import type { WorkspaceDocument } from "./workspace.schema";
import { getWorkspaceModel } from "./workspace.schema";

const toWorkspace = (document: WorkspaceDocument): Workspace =>
	workspaceSchema.parse({
		createdAt: document.createdAt.toISOString(),
		id: document._id.toHexString(),
		members: document.members.map(({ role, userId }) => ({ role, userId })),
		name: document.name,
		version: document.version,
	});

/** What a member change did. Only `updated` changed anything; the others say why nothing did. */
export type MemberChangeResult = { status: "last_owner" | "member_not_found" | "not_found" | "updated" };
export type TransferOwnershipResult = { status: "member_not_found" | "not_found" | "not_owner" | "updated" };
/** Owner is never set through `setMemberRole`: ownership moves only through `transferOwnership`. */
export type AssignableRole = Exclude<WorkspaceRole, "owner">;

/**
 * Matches a workspace where changing `userId` cannot leave it without an owner: either that member is not an owner, or
 * a different member is. This is part of the update filter, so the check and the write are one atomic operation.
 */
const keepsAnOwner = (userId: string) => ({
	$or: [
		{ members: { $elemMatch: { role: { $ne: "owner" }, userId } } },
		{ members: { $elemMatch: { role: "owner", userId: { $ne: userId } } } },
	],
});

export const createWorkspaceDomainRepository = (mongooseConnection: Connection, logger: Log) => {
	logger.info({ message: "Initializing Workspace Domain Repository" });
	const WorkspaceModel = getWorkspaceModel(mongooseConnection);

	const runInTransaction = createRunInTransaction(mongooseConnection);

	const explainMemberMiss = async (workspaceId: string, userId: string, session?: ClientSession): Promise<MemberChangeResult> => {
		const document = await WorkspaceModel.findById(workspaceId).session(session ?? null);
		if (!document) {
			return { status: "not_found" };
		}
		return { status: document.members.some((member) => member.userId === userId) ? "last_owner" : "member_not_found" };
	};

	/** Why a write filtered by version matched nothing: the workspace is gone, or someone else changed it. */
	const versionMiss = async (id: string, session?: ClientSession) =>
		(await WorkspaceModel.exists({ _id: id }).session(session ?? null))
			? new AppError("RESOURCE_CONFLICT", { cause: "version_outdated", resource: "workspace" })
			: new AppError("RESOURCE_NOT_FOUND", { resource: "workspace" });

	/**
	 * Runs a guarded member update. Without `audit` it is one plain update. With `audit` it runs in a transaction: the
	 * previous role is read in the session, the update is applied in it, and only an applied update calls the hook, so the
	 * change and the audit row commit or abort together. A hook throw aborts both and propagates.
	 */
	const changeMember = async ({
		after,
		apply,
		audit,
		userId,
		workspaceId,
	}: {
		after?: { role: WorkspaceRole };
		apply: (session?: ClientSession) => Promise<boolean>;
		audit?: MemberAuditHook;
		userId: string;
		workspaceId: string;
	}): Promise<MemberChangeResult> => {
		if (!audit) {
			return (await apply()) ? { status: "updated" } : explainMemberMiss(workspaceId, userId);
		}
		return runInTransaction(async (session): Promise<MemberChangeResult> => {
			const current = await WorkspaceModel.findOne(
				{ _id: workspaceId, "members.userId": userId },
				{ members: { $elemMatch: { userId } } }
			).session(session);
			const role = current?.members[0]?.role;
			if (role === undefined || !(await apply(session))) {
				return explainMemberMiss(workspaceId, userId, session);
			}
			await audit({ ...(after && { after }), before: { role }, session });
			return { status: "updated" };
		});
	};

	/** One guarded write: it matches nothing when `userId` is not a member, or is the last owner. */
	const pullMember = async (workspaceId: string, userId: string, session?: ClientSession): Promise<boolean> => {
		const result = await WorkspaceModel.updateOne(
			{ _id: workspaceId, "members.userId": userId, ...keepsAnOwner(userId) },
			{ $pull: { members: { userId } } },
			{ session }
		);
		return result.modifiedCount === 1;
	};

	return {
		/** Puts a member back with the role they had. `false` when the workspace is gone. Adding a member twice changes nothing. */
		addMember: async ({
			role,
			session,
			userId,
			workspaceId,
		}: {
			role: WorkspaceRole;
			session: ClientSession;
			userId: string;
			workspaceId: string;
		}): Promise<boolean> => {
			await WorkspaceModel.updateOne(
				{ _id: workspaceId, "members.userId": { $ne: userId } },
				{ $push: { members: { role, userId } } },
				{ session }
			);
			return (await WorkspaceModel.exists({ _id: workspaceId }).session(session)) !== null;
		},

		create: async ({ name, ownerId, session }: { name: string; ownerId: string; session?: ClientSession }): Promise<Workspace> => {
			const [document] = await WorkspaceModel.create([{ members: [{ role: "owner", userId: ownerId }], name }], { session });
			// biome-ignore lint/style/noNonNullAssertion: one document in gives one document out.
			return toWorkspace(document!);
		},

		/** With `version`, deletes only that version of the workspace. */
		delete: async (id: string, { version }: { version?: number } = {}): Promise<Workspace> => {
			const document = await WorkspaceModel.findOneAndDelete({ _id: id, ...matchVersion(version) });
			if (!document) {
				throw await versionMiss(id);
			}
			return toWorkspace(document);
		},

		/** Deletes the workspaces that have `userId` as their only member, and returns their ids. */
		deleteSolo: async ({ session, userId }: { session: ClientSession; userId: string }): Promise<string[]> => {
			const solo = await WorkspaceModel.find({ "members.userId": userId, members: { $size: 1 } }).session(session);
			const ids = solo.map(toWorkspace).map(({ id }) => id);
			await WorkspaceModel.deleteMany({ _id: { $in: ids } }, { session });
			return ids;
		},

		findById: async (id: string): Promise<Workspace | undefined> => {
			const document = await WorkspaceModel.findById(id);
			return document ? toWorkspace(document) : undefined;
		},

		/** The caller's role in one workspace, or `undefined` when they are not a member (or it does not exist). */
		findMemberRole: async ({
			userId,
			workspaceId,
		}: {
			userId: string;
			workspaceId: string;
		}): Promise<WorkspaceRole | undefined> => {
			const document = await WorkspaceModel.findOne(
				{ _id: workspaceId, "members.userId": userId },
				{ members: { $elemMatch: { userId } } }
			);
			return document?.members[0]?.role;
		},

		/** Takes a member out inside the caller's transaction. `false` when they are not a member, or are the last owner. */
		leave: ({ session, userId, workspaceId }: { session: ClientSession; userId: string; workspaceId: string }): Promise<boolean> =>
			pullMember(workspaceId, userId, session),

		listForUser: async (userId: string, { session }: { session?: ClientSession } = {}): Promise<Workspace[]> => {
			const documents = await WorkspaceModel.find({ "members.userId": userId })
				.sort({ createdAt: 1 })
				.session(session ?? null);
			return documents.map(toWorkspace);
		},

		/** With `audit`, runs in a transaction (needs a replica set) and calls it with the removed member's `before` role. */
		removeMember: ({
			audit,
			userId,
			workspaceId,
		}: {
			audit?: MemberAuditHook;
			userId: string;
			workspaceId: string;
		}): Promise<MemberChangeResult> =>
			changeMember({
				apply: (session) => pullMember(workspaceId, userId, session),
				audit,
				userId,
				workspaceId,
			}),

		/** Renames the workspace if it is still at `version`, and raises the version in the same write. */
		rename: async ({
			id,
			name,
			session,
			version,
		}: {
			id: string;
			name: string;
			session?: ClientSession;
			version: number;
		}): Promise<Workspace> => {
			const document = await WorkspaceModel.findOneAndUpdate(
				{ _id: id, ...matchVersion(version) },
				{ $inc: { version: 1 }, $set: { name } },
				{ returnDocument: "after", session }
			);
			if (!document) {
				throw await versionMiss(id, session);
			}
			return toWorkspace(document);
		},

		/** With `audit`, runs in a transaction (needs a replica set) and calls it with the `before` and `after` roles. */
		setMemberRole: ({
			audit,
			role,
			userId,
			workspaceId,
		}: {
			audit?: MemberAuditHook;
			role: AssignableRole;
			userId: string;
			workspaceId: string;
		}): Promise<MemberChangeResult> =>
			changeMember({
				after: { role },
				apply: async (session) => {
					const result = await WorkspaceModel.updateOne(
						{ _id: workspaceId, "members.userId": userId, ...keepsAnOwner(userId) },
						{ $set: { "members.$[member].role": role } },
						{ arrayFilters: [{ "member.userId": userId }], session }
					);
					return result.modifiedCount === 1 || result.matchedCount === 1;
				},
				audit,
				userId,
				workspaceId,
			}),

		/** Makes `toUserId` the owner and `fromUserId` an admin in one update; `fromUserId` must currently be an owner. */
		transferOwnership: async ({
			fromUserId,
			toUserId,
			workspaceId,
		}: {
			fromUserId: string;
			toUserId: string;
			workspaceId: string;
		}): Promise<TransferOwnershipResult> => {
			const result = await WorkspaceModel.updateOne(
				{
					_id: workspaceId,
					members: {
						$all: [{ $elemMatch: { role: "owner", userId: fromUserId } }, { $elemMatch: { userId: toUserId } }],
					},
				},
				{ $set: { "members.$[from].role": "admin", "members.$[to].role": "owner" } },
				{ arrayFilters: [{ "from.userId": fromUserId }, { "to.userId": toUserId }] }
			);
			if (result.matchedCount === 1) {
				return { status: "updated" };
			}
			const document = await WorkspaceModel.findById(workspaceId);
			if (!document) {
				return { status: "not_found" };
			}
			const isOwner = document.members.some((member) => member.userId === fromUserId && member.role === "owner");
			return { status: isOwner ? "member_not_found" : "not_owner" };
		},
	};
};

export type WorkspaceDomainRepository = ReturnType<typeof createWorkspaceDomainRepository>;

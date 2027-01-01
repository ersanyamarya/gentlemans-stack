import { createRunInTransaction } from "@gentlemans-stack/mongodb-connector/transaction";
import type { InvitableRole, Invitation } from "@gentlemans-stack/workspace-model";
import { invitationSchema } from "@gentlemans-stack/workspace-model";
import type { Log } from "evlog";
import type { ClientSession, Connection } from "mongoose";
import type { MemberAuditHook } from "./audit-hook";
import type { InvitationDocument } from "./invitation.schema";
import { getInvitationModel } from "./invitation.schema";
import { getWorkspaceModel } from "./workspace.schema";

const toInvitation = (document: InvitationDocument): Invitation =>
	invitationSchema.parse({
		createdAt: document.createdAt.toISOString(),
		email: document.email,
		expiresAt: document.expiresAt.toISOString(),
		id: document._id.toHexString(),
		invitedBy: document.invitedBy,
		role: document.role,
		workspaceId: document.workspaceId.toHexString(),
	});

const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** Why an accept changed nothing, or the workspace it joined. Only `accepted` wrote anything. */
export type AcceptInvitationResult =
	| { status: "accepted"; workspaceId: string }
	| { status: "already_member" | "email_mismatch" | "invite_expired" | "invite_used" | "not_found" | "workspace_not_found" };

/** An invite is found by the hash of its link token, or by its id when the invitee accepts from their own list. */
type AcceptTarget = { invitationId?: never; tokenHash: string } | { invitationId: string; tokenHash?: never };

type AcceptRefusal = Exclude<AcceptInvitationResult, { status: "accepted" }>["status"];

// Marks an error thrown only to roll the accept transaction back, carrying the refusal to report.
const ROLLBACK = Symbol("invitation-accept-rollback");
type RollbackError = Error & { [ROLLBACK]: AcceptRefusal };
const rollback = (status: AcceptRefusal): RollbackError =>
	Object.assign(new Error(`Invitation accept rolled back: ${status}`), { [ROLLBACK]: status });
const isRollback = (error: unknown): error is RollbackError => error instanceof Error && ROLLBACK in error;

/** Why a found invite cannot be accepted by `email` at `now`, checked before anything is written. */
const refusalBeforeWrite = (
	invitation: InvitationDocument,
	{ email, now }: { email: string | undefined; now: Date }
): AcceptRefusal | undefined => {
	if (invitation.usedAt || invitation.revokedAt) {
		return "invite_used";
	}
	if (invitation.expiresAt.getTime() <= now.getTime()) {
		return "invite_expired";
	}
	if (email === undefined || invitation.email !== normalizeEmail(email)) {
		return "email_mismatch";
	}
	return undefined;
};

export const createInvitationDomainRepository = (mongooseConnection: Connection, logger: Log) => {
	logger.info({ message: "Initializing Invitation Domain Repository" });
	const InvitationModel = getInvitationModel(mongooseConnection);
	const WorkspaceModel = getWorkspaceModel(mongooseConnection);
	const runInTransaction = createRunInTransaction(mongooseConnection);

	return {
		/**
		 * Joins `userId` to the invite's workspace and marks the invite used, both in one transaction. A refusal before the
		 * first write returns; one after it (already a member, workspace gone) throws inside the transaction so the used mark
		 * rolls back and the invite stays usable. The conditional updates, not the first read, decide: a concurrent accept or
		 * revoke makes MongoDB retry the transaction, which then sees the invite used. `audit` is called after the join, in the
		 * same transaction, with the joined role as `after`; a throw from it rolls back the join and the used mark and propagates.
		 */
		acceptInvitation: async ({
			audit,
			email,
			invitationId,
			now,
			tokenHash,
			userId,
		}: {
			audit?: MemberAuditHook;
			/** The signed-in user's email; `undefined` never matches. */
			email: string | undefined;
			now: Date;
			userId: string;
		} & AcceptTarget): Promise<AcceptInvitationResult> => {
			try {
				return await runInTransaction(async (dbSession): Promise<AcceptInvitationResult> => {
					const invitation = await InvitationModel.findOne(tokenHash === undefined ? { _id: invitationId } : { tokenHash }).session(
						dbSession
					);
					if (!invitation) {
						return { status: "not_found" };
					}
					const refusal = refusalBeforeWrite(invitation, { email, now });
					if (refusal) {
						return { status: refusal };
					}

					const marked = await InvitationModel.updateOne(
						{ _id: invitation._id, expiresAt: { $gt: now }, revokedAt: null, usedAt: null },
						{ $set: { usedAt: now, usedBy: userId } },
						{ session: dbSession }
					);
					if (marked.modifiedCount !== 1) {
						return { status: "invite_used" };
					}

					const joined = await WorkspaceModel.updateOne(
						{ _id: invitation.workspaceId, "members.userId": { $ne: userId } },
						{ $push: { members: { role: invitation.role, userId } } },
						{ session: dbSession }
					);
					if (joined.modifiedCount !== 1) {
						const workspaceExists = await WorkspaceModel.exists({ _id: invitation.workspaceId }).session(dbSession);
						throw rollback(workspaceExists ? "already_member" : "workspace_not_found");
					}
					await audit?.({
						after: { role: invitation.role },
						invitationId: invitation._id.toHexString(),
						session: dbSession,
						workspaceId: invitation.workspaceId.toHexString(),
					});
					return { status: "accepted", workspaceId: invitation.workspaceId.toHexString() };
				});
			} catch (error) {
				if (isRollback(error)) {
					return { status: error[ROLLBACK] };
				}
				throw error;
			}
		},

		create: async ({
			email,
			expiresAt,
			invitedBy,
			role,
			tokenHash,
			workspaceId,
		}: {
			email: string;
			expiresAt: Date;
			invitedBy: string;
			role: InvitableRole;
			tokenHash: string;
			workspaceId: string;
		}): Promise<Invitation> =>
			toInvitation(
				await InvitationModel.create({ email: normalizeEmail(email), expiresAt, invitedBy, role, tokenHash, workspaceId })
			),

		/** Removes what a person's erased account leaves: invites sent to their address, and the ones they used. */
		deleteForUser: async ({
			email,
			session,
			userId,
		}: {
			email: string | undefined;
			session: ClientSession;
			userId: string;
		}): Promise<void> => {
			const ofUser = [{ usedBy: userId }, ...(email === undefined ? [] : [{ email: normalizeEmail(email) }])];
			await InvitationModel.deleteMany({ $or: ofUser }, { session });
		},

		/** Removes every invite of a deleted workspace, used or not, and returns how many there were. */
		deleteForWorkspace: async (workspaceId: string, { session }: { session?: ClientSession } = {}): Promise<number> => {
			const { deletedCount } = await InvitationModel.deleteMany({ workspaceId }, { session });
			return deletedCount;
		},

		/** Invites addressed to `email` that can still be accepted at `now`. Newest first. */
		listForEmail: async ({ email, now }: { email: string | undefined; now: Date }): Promise<Invitation[]> => {
			if (email === undefined) {
				return [];
			}
			const documents = await InvitationModel.find({
				email: normalizeEmail(email),
				expiresAt: { $gt: now },
				revokedAt: null,
				usedAt: null,
			}).sort({ createdAt: -1 });
			return documents.map(toInvitation);
		},

		/** Invites of one workspace that can still be accepted at `now`: not used, not revoked, not expired. Oldest first. */
		listPending: async ({ now, workspaceId }: { now: Date; workspaceId: string }): Promise<Invitation[]> => {
			const documents = await InvitationModel.find({
				expiresAt: { $gt: now },
				revokedAt: null,
				usedAt: null,
				workspaceId,
			}).sort({ createdAt: 1 });
			return documents.map(toInvitation);
		},

		/** Undoes `suspendForWorkspaces` for the invites it revoked at exactly `at`. */
		resumeForWorkspaces: async ({
			at,
			session,
			workspaceIds,
		}: {
			at: Date;
			session: ClientSession;
			workspaceIds: string[];
		}): Promise<void> => {
			await InvitationModel.updateMany(
				{ revokedAt: at, workspaceId: { $in: workspaceIds } },
				{ $set: { revokedAt: null } },
				{ session }
			);
		},

		/**
		 * Revokes an unused, unrevoked invite of that workspace. `undefined` when there is none: an unknown id, one from
		 * another workspace, or one already used or revoked.
		 */
		revoke: async ({ id, now, workspaceId }: { id: string; now: Date; workspaceId: string }): Promise<Invitation | undefined> => {
			const document = await InvitationModel.findOneAndUpdate(
				{ _id: id, revokedAt: null, usedAt: null, workspaceId },
				{ $set: { revokedAt: now } },
				{ returnDocument: "after" }
			);
			return document ? toInvitation(document) : undefined;
		},

		/** Revokes every open invite of these workspaces, so nobody joins one whose only member deleted their account. */
		suspendForWorkspaces: async ({
			at,
			session,
			workspaceIds,
		}: {
			at: Date;
			session: ClientSession;
			workspaceIds: string[];
		}): Promise<void> => {
			await InvitationModel.updateMany(
				{ revokedAt: null, usedAt: null, workspaceId: { $in: workspaceIds } },
				{ $set: { revokedAt: at } },
				{ session }
			);
		},
	};
};

export type InvitationDomainRepository = ReturnType<typeof createInvitationDomainRepository>;

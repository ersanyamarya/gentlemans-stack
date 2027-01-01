import type { AppleAccess } from "@gentlemans-stack/workspace-model";
import type { Log } from "evlog";
import type { ClientSession, Connection } from "mongoose";
import type { AccountDeletionPersistence, LeftWorkspace } from "./account-deletion.schema";
import { getAccountDeletionModel } from "./account-deletion.schema";

export type AccountDeletion = Omit<AccountDeletionPersistence, "_id"> & { userId: string };

const toAccountDeletion = ({ _id, ...record }: AccountDeletionPersistence): AccountDeletion => ({ ...record, userId: _id });

/**
 * The accounts that are deleted but not erased yet. A record is what blocks an account: writing it deletes the account, and
 * removing it gives the account back. The dates stay `Date`s, because these records never leave iam-service.
 */
export const createAccountDeletionDomainRepository = (mongooseConnection: Connection, logger: Log) => {
	logger.info({ message: "Initializing Account Deletion Domain Repository" });
	const AccountDeletionModel = getAccountDeletionModel(mongooseConnection);

	return {
		/**
		 * Starts erasing an account whose time has come, or carries on with one a crash left behind. `undefined` when the account is
		 * not due. Only this or `restore` can win, because both are one write on the same record.
		 */
		claimForPurge: async ({ now, userId }: { now: Date; userId: string }): Promise<AccountDeletion | undefined> => {
			const record = await AccountDeletionModel.findOneAndUpdate(
				{ _id: userId, purgeAt: { $lte: now } },
				{ $set: { purgeStartedAt: now } },
				{ returnDocument: "after" }
			).lean();
			return record ? toAccountDeletion(record) : undefined;
		},

		create: async ({
			deletedAt,
			leftWorkspaces,
			purgeAt,
			session,
			userId,
		}: {
			deletedAt: Date;
			leftWorkspaces: LeftWorkspace[];
			purgeAt: Date;
			session: ClientSession;
			userId: string;
		}): Promise<AccountDeletion> => {
			const [document] = await AccountDeletionModel.create([{ _id: userId, deletedAt, leftWorkspaces, purgeAt }], { session });
			// biome-ignore lint/style/noNonNullAssertion: one document in gives one document out.
			return toAccountDeletion(document!.toObject());
		},

		find: async (userId: string, { session }: { session?: ClientSession } = {}): Promise<AccountDeletion | undefined> => {
			const record = await AccountDeletionModel.findById(userId)
				.session(session ?? null)
				.lean();
			return record ? toAccountDeletion(record) : undefined;
		},

		/** Forgets an erased account: the last step of a purge. */
		finishPurge: async (userId: string): Promise<void> => {
			await AccountDeletionModel.deleteOne({ _id: userId, purgeStartedAt: { $ne: null } });
		},

		/** The ids of the accounts to erase, the longest overdue first. */
		listDue: async (now: Date): Promise<string[]> => {
			const records = await AccountDeletionModel.find({ purgeAt: { $lte: now } }, { _id: 1 })
				.sort({ purgeAt: 1 })
				.lean();
			return records.map(({ _id }) => _id);
		},

		/** Lifts exactly the deletion made at `deletedAt`, and returns it. `undefined` when it is over, due or being erased. */
		restore: async ({
			deletedAt,
			now,
			session,
			userId,
		}: {
			deletedAt: Date;
			now: Date;
			session: ClientSession;
			userId: string;
		}): Promise<AccountDeletion | undefined> => {
			const record = await AccountDeletionModel.findOneAndDelete(
				{ _id: userId, deletedAt, purgeAt: { $gt: now }, purgeStartedAt: null },
				{ session }
			).lean();
			return record ? toAccountDeletion(record) : undefined;
		},

		setAppleAccess: async ({ appleAccess, userId }: { appleAccess: AppleAccess; userId: string }): Promise<void> => {
			await AccountDeletionModel.updateOne({ _id: userId }, { $set: { appleAccess } });
		},
	};
};

export type AccountDeletionDomainRepository = ReturnType<typeof createAccountDeletionDomainRepository>;

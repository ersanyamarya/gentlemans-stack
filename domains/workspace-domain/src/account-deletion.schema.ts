import type { AppleAccess, WorkspaceRole } from "@gentlemans-stack/workspace-model";
import { APPLE_ACCESS_STATES, WORKSPACE_ROLES } from "@gentlemans-stack/workspace-model";
import type { Model } from "mongoose";
import mongoose from "mongoose";

const { Schema } = mongoose;

/** A shared workspace the person left with their account, and the role they get back on a restore. */
export type LeftWorkspace = { name: string; role: WorkspaceRole; workspaceId: string };

export type AccountDeletionPersistence = {
	/** The user's id, so an account can only be deleted once at a time. */
	_id: string;
	appleAccess: AppleAccess;
	deletedAt: Date;
	leftWorkspaces: LeftWorkspace[];
	/** Kept as a date, so a later change of the restore period does not change what this person was told. */
	purgeAt: Date;
	/** Set when the erasing starts. From then on the account cannot be restored. */
	purgeStartedAt: Date | null;
};

export type AccountDeletionMongooseModel = Model<AccountDeletionPersistence>;

const accountDeletionSchema = new Schema<AccountDeletionPersistence, AccountDeletionMongooseModel>(
	{
		_id: { required: true, type: String },
		appleAccess: { default: "pending", enum: APPLE_ACCESS_STATES, required: true, type: String },
		deletedAt: { required: true, type: Date },
		leftWorkspaces: {
			default: [],
			type: [
				new Schema<LeftWorkspace>(
					{
						name: { required: true, type: String },
						role: { enum: WORKSPACE_ROLES, required: true, type: String },
						workspaceId: { required: true, type: String },
					},
					{ _id: false }
				),
			],
		},
		purgeAt: { required: true, type: Date },
		purgeStartedAt: { default: null, type: Date },
	},
	{ autoCreate: true, autoIndex: true, collection: "accountDeletions" }
);

// The purge reads the accounts that are due.
accountDeletionSchema.index({ purgeAt: 1 });

export const getAccountDeletionModel = (mongooseConnection: mongoose.Connection): AccountDeletionMongooseModel =>
	(mongooseConnection.models.AccountDeletion as AccountDeletionMongooseModel) ||
	mongooseConnection.model<AccountDeletionPersistence, AccountDeletionMongooseModel>("AccountDeletion", accountDeletionSchema);

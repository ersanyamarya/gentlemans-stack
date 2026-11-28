import { INVITABLE_ROLES, type InvitableRole } from "@gentlemans-stack/workspace-model";
import mongoose, { type HydratedDocument, type Model, type Types } from "mongoose";

const { Schema } = mongoose;

export type InvitationPersistence = {
	createdAt: Date;
	/** Stored lowercased, and compared lowercased on accept. */
	email: string;
	expiresAt: Date;
	invitedBy: string;
	revokedAt: Date | null;
	role: InvitableRole;
	/** SHA-256 of the token, hex. The plaintext token is never stored. */
	tokenHash: string;
	updatedAt: Date;
	usedAt: Date | null;
	usedBy: string | null;
	workspaceId: Types.ObjectId;
};

export type InvitationDocument = HydratedDocument<InvitationPersistence>;
export type InvitationMongooseModel = Model<InvitationPersistence>;

const invitationSchema = new Schema<InvitationPersistence, InvitationMongooseModel>(
	{
		email: { lowercase: true, required: true, trim: true, type: String },
		// Deliberately no TTL index: an expired invite must still be found, so accept can answer `invite_expired`.
		expiresAt: { required: true, type: Date },
		invitedBy: { required: true, type: String },
		revokedAt: { default: null, type: Date },
		role: { enum: INVITABLE_ROLES, required: true, type: String },
		tokenHash: { required: true, type: String },
		usedAt: { default: null, type: Date },
		usedBy: { default: null, type: String },
		workspaceId: { required: true, type: Schema.Types.ObjectId },
	},
	{ autoCreate: true, autoIndex: true, collection: "workspaceInvitations", timestamps: true }
);

// Accept looks an invite up by its token hash; unique so one token can never name two invites.
invitationSchema.index({ tokenHash: 1 }, { unique: true });
// The pending list of one workspace, oldest first. Key order is the index order, so it is not sorted alphabetically.
// biome-ignore assist/source/useSortedKeys: workspaceId must lead the compound index
invitationSchema.index({ workspaceId: 1, createdAt: 1 });

export const getInvitationModel = (mongooseConnection: mongoose.Connection): InvitationMongooseModel =>
	(mongooseConnection.models.WorkspaceInvitation as InvitationMongooseModel) ||
	mongooseConnection.model<InvitationPersistence, InvitationMongooseModel>("WorkspaceInvitation", invitationSchema);

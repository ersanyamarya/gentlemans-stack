import type { Workspace } from "@gentlemans-stack/workspace-model";
import { WORKSPACE_ROLES } from "@gentlemans-stack/workspace-model";
import type { HydratedDocument, Model } from "mongoose";
import mongoose from "mongoose";

const { Schema } = mongoose;

export type WorkspacePersistence = Omit<Workspace, "createdAt" | "id"> & {
	createdAt: Date;
	updatedAt: Date;
};

export type WorkspaceDocument = HydratedDocument<WorkspacePersistence>;
export type WorkspaceMongooseModel = Model<WorkspacePersistence>;

const memberSchema = new Schema<Workspace["members"][number]>(
	{
		role: { enum: WORKSPACE_ROLES, required: true, type: String },
		userId: { required: true, type: String },
	},
	{ _id: false }
);

const workspaceSchema = new Schema<WorkspacePersistence, WorkspaceMongooseModel>(
	{
		members: { default: [], type: [memberSchema] },
		name: { required: true, type: String },
		// A record stored before this field existed reads as 0 (`matchVersion`).
		version: { default: 0, required: true, type: Number },
	},
	{ autoCreate: true, autoIndex: true, collection: "workspaces", timestamps: true }
);

// "My workspaces" is a lookup by member: a multikey index keeps it off a collection scan.
workspaceSchema.index({ "members.userId": 1 });

export const getWorkspaceModel = (mongooseConnection: mongoose.Connection): WorkspaceMongooseModel =>
	(mongooseConnection.models.Workspace as WorkspaceMongooseModel) ||
	mongooseConnection.model<WorkspacePersistence, WorkspaceMongooseModel>("Workspace", workspaceSchema);

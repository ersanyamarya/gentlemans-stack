import type { AuditAction, AuditChanges, AuditContext, AuditOutcome, AuditTarget } from "@gentlemans-stack/audit-model";
import { AUDIT_ACTIONS, AUDIT_OUTCOMES } from "@gentlemans-stack/audit-model";
import mongoose, { type HydratedDocument, type Model } from "mongoose";

const { Schema } = mongoose;

export type AuditEventPersistence = {
	action: AuditAction;
	actor: { email?: string; id?: string; name?: string; type: "system" | "user" };
	at: Date;
	changes?: AuditChanges;
	context: AuditContext;
	outcome: AuditOutcome;
	target?: AuditTarget;
	workspaceId?: string;
};

export type AuditEventDocument = HydratedDocument<AuditEventPersistence>;
export type AuditEventMongooseModel = Model<AuditEventPersistence>;

const SECONDS_PER_DAY = 86_400;

/** Built per connection so a retention period can add a TTL index. Rows are never updated, so there is no `updatedAt`. */
const createAuditEventSchema = (retentionDays: number | undefined) => {
	const schema = new Schema<AuditEventPersistence, AuditEventMongooseModel>(
		{
			action: { enum: AUDIT_ACTIONS, required: true, type: String },
			actor: {
				_id: false,
				required: true,
				type: new Schema(
					{
						email: String,
						id: String,
						name: String,
						type: { enum: ["system", "user"], required: true, type: String },
					},
					{ _id: false }
				),
			},
			at: { default: () => new Date(), immutable: true, required: true, type: Date },
			changes: { type: Schema.Types.Mixed },
			context: { required: true, type: Schema.Types.Mixed },
			outcome: { enum: AUDIT_OUTCOMES, required: true, type: String },
			target: { type: Schema.Types.Mixed },
			workspaceId: String,
		},
		{ autoCreate: true, autoIndex: true, collection: "audit_events", minimize: false, timestamps: false }
	);

	// The activity list: a workspace's newest events, optionally narrowed to one action or one actor.
	// biome-ignore assist/source/useSortedKeys: workspaceId must lead the compound index
	schema.index({ workspaceId: 1, at: -1 });
	// biome-ignore assist/source/useSortedKeys: workspaceId must lead the compound index
	schema.index({ workspaceId: 1, action: 1, at: -1 });
	schema.index({ "actor.id": 1, at: -1 });
	if (retentionDays !== undefined) {
		schema.index({ at: 1 }, { expireAfterSeconds: retentionDays * SECONDS_PER_DAY, name: "at_ttl" });
	}
	return schema;
};

export const getAuditEventModel = (mongooseConnection: mongoose.Connection, retentionDays?: number): AuditEventMongooseModel =>
	(mongooseConnection.models.AuditEvent as AuditEventMongooseModel) ||
	mongooseConnection.model<AuditEventPersistence, AuditEventMongooseModel>("AuditEvent", createAuditEventSchema(retentionDays));

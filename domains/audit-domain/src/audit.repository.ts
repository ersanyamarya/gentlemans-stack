import type { AuditEvent, AuditEventInput, AuditListQuery, AuditPage } from "@gentlemans-stack/audit-model";
import { auditEventInputSchema, auditEventSchema, auditListQuerySchema, pickAllowedChanges } from "@gentlemans-stack/audit-model";
import type { Log } from "evlog";
import type { ClientSession, Connection } from "mongoose";
import { Types } from "mongoose";
import type { AuditEventDocument } from "./audit.schema";
import { getAuditEventModel } from "./audit.schema";

export type AuditRepositoryOptions = {
	/** Rows older than this many days are deleted by a TTL index. Keep everything when omitted. */
	retentionDays?: number;
};

const toAuditEvent = (document: AuditEventDocument): AuditEvent =>
	auditEventSchema.parse({
		action: document.action,
		actor: document.actor,
		at: document.at.toISOString(),
		changes: document.changes ?? undefined,
		context: document.context,
		id: document._id.toHexString(),
		outcome: document.outcome,
		target: document.target ?? undefined,
		workspaceId: document.workspaceId ?? undefined,
	});

/** A cursor is the last row's time and id, so paging stays stable while new rows arrive at the top. */
const encodeCursor = (document: AuditEventDocument) =>
	Buffer.from(`${document.at.getTime()}_${document._id.toHexString()}`).toString("base64url");

const decodeCursor = (cursor: string): { at: Date; id: Types.ObjectId } | undefined => {
	const [time, id] = Buffer.from(cursor, "base64url").toString().split("_");
	const at = new Date(Number(time));
	return Number.isNaN(at.getTime()) || !id || !Types.ObjectId.isValid(id) ? undefined : { at, id: new Types.ObjectId(id) };
};

/**
 * The audit log is append-only: the repository has `record` and `list`, and nothing that deletes a row or changes what happened.
 * `anonymizeUser` alone edits rows, to take a person's details out once their account is erased.
 * Pass the caller's `session` to `record` so the row commits or aborts with the change it describes.
 */
export const createAuditDomainRepository = (mongooseConnection: Connection, logger: Log, options: AuditRepositoryOptions = {}) => {
	logger.info({ message: "Initializing Audit Domain Repository" });
	const AuditEventModel = getAuditEventModel(mongooseConnection, options.retentionDays);

	return {
		/**
		 * Keeps every row about an erased person, without the name, addresses and browser it held. `workspaceIds` are the workspaces
		 * that go with the account: their rows also lose the changed values, which can hold what the person wrote.
		 */
		anonymizeUser: async ({
			email,
			session,
			userId,
			workspaceIds,
		}: {
			email: string | undefined;
			session?: ClientSession;
			userId: string;
			workspaceIds: string[];
		}): Promise<void> => {
			await AuditEventModel.updateMany(
				{ "actor.id": userId },
				{ $unset: { "actor.email": 1, "actor.name": 1, "context.ip": 1, "context.userAgent": 1 } },
				{ session }
			);
			await AuditEventModel.updateMany(
				{ workspaceId: { $in: workspaceIds } },
				{ $unset: { changes: 1, "target.label": 1 } },
				{ session }
			);
			if (email !== undefined) {
				// An invitation's row names the invited address as it was typed, so the case can differ.
				await AuditEventModel.updateMany(
					{ "target.label": email },
					{ $unset: { "target.label": 1 } },
					{ collation: { locale: "en", strength: 2 }, session }
				);
			}
		},
		/** Newest first. A malformed `cursor` is ignored and the first page is returned. */
		list: async (rawQuery: AuditListQuery): Promise<AuditPage> => {
			const { action, actorId, cursor, limit, workspaceId } = auditListQuerySchema.parse(rawQuery);
			const position = cursor ? decodeCursor(cursor) : undefined;
			const documents = await AuditEventModel.find({
				...(action ? { action } : {}),
				...(actorId ? { "actor.id": actorId } : {}),
				...(position ? { $or: [{ at: { $lt: position.at } }, { _id: { $lt: position.id }, at: position.at }] } : {}),
				workspaceId,
			})
				.sort({ _id: -1, at: -1 })
				.limit(limit + 1);
			const page = documents.slice(0, limit);
			const last = page.at(-1);
			return {
				items: page.map(toAuditEvent),
				...(documents.length > limit && last ? { nextCursor: encodeCursor(last) } : {}),
			};
		},
		/** Writes one event. `changes` keep only the fields the action allows; see `AUDIT_CHANGE_FIELDS`. */
		record: async (event: AuditEventInput, { session }: { session?: ClientSession } = {}): Promise<AuditEvent> => {
			const input = auditEventInputSchema.parse(event);
			const changes = pickAllowedChanges(input.action, input.changes);
			const [document] = await AuditEventModel.create([{ ...input, at: new Date(), changes }], { session });
			if (!document) {
				throw new Error("The audit event was not stored.");
			}
			return toAuditEvent(document);
		},
	};
};

export type AuditDomainRepository = ReturnType<typeof createAuditDomainRepository>;

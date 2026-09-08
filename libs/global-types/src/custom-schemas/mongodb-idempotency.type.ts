import { createHash } from "node:crypto";
import { type MongoObjectId, mongoObjectIdSchema } from "./mongodb.type";

/**
 * Deterministically derives a MongoObjectId from a namespace and an idempotency/operation id.
 * Hashing the same namespace+operationId pair always yields the same ObjectId, which lets retried
 * client requests resolve to the same underlying document instead of creating duplicates.
 *
 * Node-only (uses `node:crypto`) — kept in its own module, separate from `mongodb.type.ts`, so
 * browser bundles that pull in `mongoObjectIdSchema` (e.g. via a contracts package) never resolve
 * `node:crypto`.
 */
export const operationIdToObjectId = (namespace: string, operationId: string): MongoObjectId =>
	mongoObjectIdSchema.parse(createHash("sha256").update(`${namespace}:${operationId}`).digest("hex").slice(0, 24));

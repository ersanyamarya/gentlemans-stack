import type { RateLimitProvider } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import type { Connection, Model } from "mongoose";
import mongoose from "mongoose";

const { Schema } = mongoose;

export type RateLimitDocument = {
	_id: string;
	count: number;
	/** End of the window. MongoDB's TTL index deletes the row once this has passed. */
	expiresAt: Date;
};

export type RateLimitMongooseModel = Model<RateLimitDocument>;

const rateLimitSchema = new Schema<RateLimitDocument>(
	{
		_id: { required: true, type: String },
		count: { required: true, type: Number },
		expiresAt: { required: true, type: Date },
	},
	{ collection: "rateLimits", versionKey: false }
);
rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const getRateLimitModel = (mongooseConnection: Connection): RateLimitMongooseModel =>
	(mongooseConnection.models.RateLimit as RateLimitMongooseModel | undefined) ??
	mongooseConnection.model<RateLimitDocument, RateLimitMongooseModel>("RateLimit", rateLimitSchema);

export type MongoRateLimitProviderConfig = Readonly<{
	now: (() => number) | undefined;
}>;

/**
 * Window counts in MongoDB. One `findOneAndUpdate` with an aggregation-pipeline update either starts a new window (no
 * row, or an expired one) or adds one to the live window, so concurrent hits on the same key cannot read the same count.
 */
export const createMongoRateLimitProvider = (
	mongooseConnection: Connection,
	config: MongoRateLimitProviderConfig = { now: undefined }
): RateLimitProvider => {
	const model = getRateLimitModel(mongooseConnection);
	const now = config.now ?? Date.now;

	return {
		hit: async (key, windowMs) => {
			const currentTime = now();
			const windowIsLive = { $gt: ["$expiresAt", new Date(currentTime)] };
			const row = await model
				.findOneAndUpdate(
					{ _id: key },
					[
						{
							$set: {
								count: { $cond: [windowIsLive, { $add: ["$count", 1] }, 1] },
								expiresAt: { $cond: [windowIsLive, "$expiresAt", new Date(currentTime + windowMs)] },
							},
						},
					],
					{ projection: { count: 1, expiresAt: 1 }, returnDocument: "after", updatePipeline: true, upsert: true }
				)
				.lean()
				.exec();
			if (!row) {
				throw new Error("Rate limit upsert returned no row");
			}
			return { count: row.count, resetAt: row.expiresAt.getTime() };
		},
	};
};

/** Builds the TTL index now instead of leaving it to Mongoose's lazy autoIndex, so old windows are always cleaned up. */
export const ensureRateLimitIndexes = async (mongooseConnection: Connection): Promise<void> => {
	await getRateLimitModel(mongooseConnection).createIndexes();
};

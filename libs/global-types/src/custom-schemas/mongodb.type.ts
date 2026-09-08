import { ObjectId } from "bson";
import type { Types } from "mongoose";
import { z } from "zod";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

/**
 * Zod schema for validating MongoDB ObjectId.
 * This schema accepts either a string representation of an ObjectId or an instance of ObjectId (from bson or mongoose).
 * It transforms valid string representations into ObjectId instances.
 */
export const mongoObjectIdSchema = z
	.union([
		z.string().regex(OBJECT_ID_REGEX, "Invalid MongoDB ObjectId format"),
		z.custom<ObjectId | Types.ObjectId>(
			(val: unknown) =>
				val !== null && typeof val === "object" && typeof (val as { toHexString: () => string }).toHexString === "function",
			"Invalid ObjectId instance"
		),
	])
	.transform((val) => {
		// If it is already an object (like a Mongoose Types.ObjectId), return it as-is
		if (typeof val !== "string") {
			return val as unknown as Types.ObjectId;
		}

		// Only create a new BSON ObjectId if the incoming value was a string from the frontend
		return new ObjectId(val) as unknown as Types.ObjectId;
	})
	.meta({ id: "MongoObjectId" });

export const generateObjectId = (): Types.ObjectId => new ObjectId() as unknown as Types.ObjectId;

export type MongoObjectId = z.infer<typeof mongoObjectIdSchema>;

import { z } from "zod";
import { mongoObjectIdSchema } from "./mongodb.type";

/**
 * Transforms a comma-separated string into a trimmed string array.
 * Returns an empty array for empty input.
 */
const toStringArray = (val: string): string[] => {
	if (val === "") {
		return [];
	}
	return val.split(",").map((item) => item.trim());
};

/**
 * Zod schema for transforming a string into an array of trimmed strings.
 */
export const stringArrayTransformSchema = z
	.string()
	.transform(toStringArray)
	.refine((val) => Array.isArray(val), { message: "Invalid string array" });

/**
 * Zod schema for coercing values to numbers with custom error messages.
 */
export const numberTransformSchema = z.coerce.number({
	error: "Invalid number",
});

export const mutationResultZodSchema = z
	.object({
		_ids: z.array(mongoObjectIdSchema),
		success: z.boolean(),
	})
	.meta({ id: "MutationResult" });

export type MutationResult = z.infer<typeof mutationResultZodSchema>;

export const toMutationResult = (affectedIds: MutationResult["_ids"], success: boolean): MutationResult => ({
	_ids: success ? affectedIds : [],
	success,
});

export const paginationRequestZodSchema = z
	.object({
		limit: z.coerce.number().int().min(1).max(100).default(20),
		page: z.coerce.number().int().min(1).default(1),
	})
	.meta({ id: "PaginationRequest" });

export type PaginationRequest = z.infer<typeof paginationRequestZodSchema>;

export const paginationResponseZodSchema = z
	.object({
		limit: z.number().int().min(1),
		page: z.number().int().min(1),
		total: z.number().int().min(0),
		totalPages: z.number().int().min(0),
	})
	.meta({ id: "PaginationResponse" });

export type PaginationResponse = z.infer<typeof paginationResponseZodSchema>;

export const deleteManyZodSchema = z
	.object({
		_ids: z.array(mongoObjectIdSchema).min(1, "At least one id is required"),
	})
	.meta({ id: "DeleteMany" });

export type DeleteManyEntity = z.infer<typeof deleteManyZodSchema>;

/**
 * Set of string values considered as true.
 */
const TRUTHY_VALUES = new Set(["true", "True", "t", "T", "1"]);

/**
 * Set of string values considered as false.
 */
const FALSY_VALUES = new Set(["false", "False", "f", "F", "0"]);

/**
 * Converts string representations of booleans to boolean values.
 * Accepts 'true', 'True', 't', 'T', '1' as true and 'false', 'False', 'f', 'F', '0' as false.
 * Returns original value otherwise.
 */
const toBoolean = (val: string): boolean | string => {
	if (TRUTHY_VALUES.has(val)) {
		return true;
	}
	if (FALSY_VALUES.has(val)) {
		return false;
	}
	return val;
};

/**
 * Zod schema for transforming a string to a boolean.
 */
export const booleanTransformSchema = z
	.string()
	.transform(toBoolean)
	.refine((val) => typeof val === "boolean", { message: "Invalid boolean" });

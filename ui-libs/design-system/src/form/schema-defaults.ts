import type { z } from "zod";
import { describeSchema } from "./describe-schema";

/**
 * The value an empty field starts with: `""` for text and a required enum, `false`, `[]`, a recursive object, the
 * schema's `.default(...)`, and `undefined` for a number, a date and an optional enum (their fields hold `undefined`
 * when empty).
 */
export const defaultValueOf = (schema: z.ZodType): unknown => {
	const info = describeSchema(schema);
	if (info.hasDefault) {
		return info.defaultValue;
	}
	switch (info.base) {
		case "string":
			return "";
		case "boolean":
			return false;
		case "array":
			return [];
		case "enum":
			return info.optional ? undefined : "";
		case "literal":
			return info.options?.[0];
		case "union": {
			const [first] = info.union?.options ?? [];
			return first ? defaultValueOf(first) : undefined;
		}
		case "object":
			return Object.fromEntries(Object.entries(info.shape ?? {}).map(([key, field]) => [key, defaultValueOf(field)]));
		default:
			return undefined;
	}
};

/** `defaultValueOf` for a whole form schema, typed as its input. A number or date entry is `undefined`, which its input lacks. */
export const schemaDefaults = <T extends z.ZodObject>(schema: T): z.input<T> => defaultValueOf(schema) as z.input<T>;

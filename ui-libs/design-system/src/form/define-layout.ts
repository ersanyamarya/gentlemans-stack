import type { z } from "zod";
import { describeSchema } from "./describe-schema";
import type { Text } from "./form-meta";

/** Every dotted path in a values type: `name`, `address`, `address.city`. Arrays are leaves (their rows have no paths). */
export type Paths<T, Prefix extends string = ""> = T extends Date | readonly unknown[]
	? never
	: T extends object
		? { [K in keyof T & string]: `${Prefix}${K}` | Paths<NonNullable<T[K]>, `${Prefix}${K}.`> }[keyof T & string]
		: never;

type FieldLayout<Values> = {
	/** Show the field only while this is true; hidden, it unmounts and resets to its default. */
	visibleWhen?: (values: Values) => boolean;
};

export type LayoutStep<P extends string = string> = {
	description?: Text;
	/** Top-level fields, groups or nested paths on this step. */
	fields: readonly P[];
	id: string;
	title: Text;
};

export type Layout<S extends z.ZodObject> = {
	fields?: { [P in Paths<z.input<S>>]?: FieldLayout<z.input<S>> };
	/** Fields side by side: `["name", "age"]` is one row, `"bio"` a row of its own. Others follow in schema order. */
	rows?: readonly (Paths<z.input<S>> | readonly Paths<z.input<S>>[])[];
	steps?: readonly LayoutStep<Paths<z.input<S>>>[];
};

/** The layout without the schema's types, which is what the renderer reads. */
export type AnyLayout = {
	fields?: Readonly<Record<string, FieldLayout<never> | undefined>>;
	rows?: readonly (string | readonly string[])[];
	steps?: readonly LayoutStep[];
};

/**
 * Types a layout against its schema: a path that does not exist, or a `visibleWhen` reading a field the values lack,
 * fails to compile. It returns the layout unchanged.
 */
export const defineLayout = <S extends z.ZodObject>(_schema: S, layout: Layout<S>): Layout<S> => layout;

/** Group paths become their leaf paths (`address` → `address.line`, ...); anything else, an array included, stays as is. */
export const leafPaths = (schema: z.ZodType, paths: readonly string[], prefix = ""): string[] =>
	paths.flatMap((path) => {
		const [head = "", ...rest] = path.split(".");
		const field = describeSchema(schema).shape?.[head];
		const full = `${prefix}${head}`;
		if (!field) {
			return [`${prefix}${path}`];
		}
		if (rest.length > 0) {
			return leafPaths(field, [rest.join(".")], `${full}.`);
		}
		const info = describeSchema(field);
		return info.widget === "group" && info.shape ? leafPaths(field, Object.keys(info.shape), `${full}.`) : [full];
	});

import type { z } from "zod";
import type { FormMeta, FormWidget } from "./form-meta";
import { readFormMeta } from "./form-meta";

/** The slice of a Zod 4 schema definition the walker reads. Zod exposes it as `schema.def`, typed per schema class. */
type Def = {
	checks?: { _zod: { def: { check: string; maximum?: number; minimum?: number } } }[];
	defaultValue?: unknown;
	discriminator?: string;
	element?: z.ZodType;
	entries?: Record<string, string>;
	in?: z.ZodType;
	innerType?: z.ZodType;
	options?: z.ZodType[];
	out?: z.ZodType;
	type: string;
	values?: unknown[];
};

const defOf = (schema: z.ZodType): Def => schema.def as unknown as Def;

/** Limits taken from the schema's own checks. */
export type SchemaChecks = { max?: number; maxLength?: number; min?: number; minLength?: number };

export type SchemaInfo = {
	/** The Zod type name of the unwrapped schema: `string`, `number`, `boolean`, `date`, `enum`, `array`, `object`, ... */
	base: string;
	checks: SchemaChecks;
	defaultValue: unknown;
	/** An array's element schema. */
	element?: z.ZodType;
	/** A string format such as `email` or `url`. */
	format?: string;
	hasDefault: boolean;
	/** Our meta, the outermost key winning: `ui.text(z.string().optional())` over `.optional()` over the base. */
	meta: FormMeta;
	/** Not required: `.optional()`, `.nullable()` or `.default()` somewhere in the chain. */
	optional: boolean;
	/** An enum's values. */
	options?: readonly string[];
	/** An object's fields. */
	shape?: Record<string, z.ZodType>;
	/** A `z.discriminatedUnion`: the key that tells the branches apart, and the branches. */
	union?: { discriminator: string; options: z.ZodObject[] };
	/** The widget from the meta, else inferred from the type; `undefined` for a type with no widget. */
	widget?: FormWidget;
};

const WRAPPERS = new Set(["catch", "nonoptional", "readonly"]);

const arrayWidget = (element: z.ZodType | undefined): FormWidget => {
	const type = element ? defOf(element).type : "string";
	if (type === "object") {
		return "array";
	}
	return type === "enum" ? "multiSelect" : "tags";
};

const inferWidget = (base: string, element: z.ZodType | undefined): FormWidget | undefined => {
	switch (base) {
		case "string":
			return "text";
		case "number":
			return "number";
		case "boolean":
			return "switch";
		case "date":
			return "date";
		case "enum":
			return "select";
		case "object":
		case "union":
			return "group";
		case "array":
			return arrayWidget(element);
		default:
			return undefined;
	}
};

const stringChecks = (schema: z.ZodType): SchemaChecks => {
	const { maxLength, minLength } = schema as z.ZodString;
	return { ...(maxLength === null ? {} : { maxLength }), ...(minLength === null ? {} : { minLength }) };
};

const numberChecks = (schema: z.ZodType): SchemaChecks => {
	const { maxValue, minValue } = schema as z.ZodNumber;
	return { ...(maxValue === null ? {} : { max: maxValue }), ...(minValue === null ? {} : { min: minValue }) };
};

const arrayChecks = (def: Def): SchemaChecks => {
	const checks: SchemaChecks = {};
	for (const { _zod } of def.checks ?? []) {
		if (_zod.def.check === "min_length" && _zod.def.minimum !== undefined) {
			checks.min = _zod.def.minimum;
		}
		if (_zod.def.check === "max_length" && _zod.def.maximum !== undefined) {
			checks.max = _zod.def.maximum;
		}
	}
	return checks;
};

type Unwrapped = {
	defaultValue: unknown;
	format: string | undefined;
	hasDefault: boolean;
	meta: FormMeta;
	node: z.ZodType;
	optional: boolean;
};

const DEFAULTING = new Set(["default", "prefault"]);
const OPTIONAL = new Set(["default", "nullable", "optional", "prefault"]);

/** Walks in through the wrappers (optional, nullable, default, pipe, readonly) to the schema that has the type. */
const unwrap = (schema: z.ZodType): Unwrapped => {
	const out: Unwrapped = { defaultValue: undefined, format: undefined, hasDefault: false, meta: {}, node: schema, optional: false };
	while (true) {
		out.meta = { ...readFormMeta(out.node), ...out.meta };
		const def = defOf(out.node);
		if (OPTIONAL.has(def.type) && def.innerType) {
			out.optional = true;
			if (DEFAULTING.has(def.type)) {
				out.hasDefault = true;
				out.defaultValue = def.defaultValue;
			}
			out.node = def.innerType;
		} else if (def.type === "pipe" && def.in && def.out) {
			out.meta = { ...readFormMeta(def.out), ...out.meta };
			out.format = (def.out as z.ZodString).format ?? out.format;
			out.node = def.in;
		} else if (WRAPPERS.has(def.type) && def.innerType) {
			out.node = def.innerType;
		} else {
			return out;
		}
	}
};

/** The parts of the description that depend on the base type. */
const describeBase = (node: z.ZodType): Pick<SchemaInfo, "checks" | "element" | "format" | "options" | "shape" | "union"> => {
	const def = defOf(node);
	switch (def.type) {
		case "string":
			return { checks: stringChecks(node), format: (node as z.ZodString).format ?? undefined };
		case "number":
			return { checks: numberChecks(node) };
		case "array":
			return { checks: arrayChecks(def), element: def.element };
		case "enum":
			return { checks: {}, options: Object.values(def.entries ?? {}) };
		case "object":
			return { checks: {}, shape: (node as z.ZodObject).shape as Record<string, z.ZodType> };
		case "literal":
			return { checks: {}, options: (def.values ?? []).map(String) };
		case "union":
			return def.discriminator
				? { checks: {}, union: { discriminator: def.discriminator, options: (def.options ?? []) as z.ZodObject[] } }
				: { checks: {} };
		default:
			return { checks: {} };
	}
};

/**
 * What a form needs to know about one field's schema: its type, limits, options, default and meta. It looks through
 * `optional`, `nullable`, `default` and `pipe` wrappers. For a pipe such as `z.string().min(1).pipe(z.email())` the value
 * type and limits come from the input side and the `format` from the output side.
 */
export const describeSchema = (schema: z.ZodType): SchemaInfo => {
	const { defaultValue, format, hasDefault, meta, node, optional } = unwrap(schema);
	const base = describeBase(node);
	const info: SchemaInfo = {
		...base,
		base: defOf(node).type,
		defaultValue,
		format: base.format ?? format,
		hasDefault,
		meta,
		optional,
	};
	const widget = meta.widget ?? inferWidget(info.base, info.element);
	if (widget) {
		info.widget = widget;
	}
	return info;
};

import type { z } from "zod";
import type { ShowErrors } from "./field-error";

/** Text that follows the locale: it runs at render time, so `() => m.key()` reads the current language. */
export type Text = () => string;

export type FormWidget =
	| "array"
	| "date"
	| "datetime"
	| "group"
	| "multiSelect"
	| "number"
	| "password"
	| "select"
	| "switch"
	| "tags"
	| "text"
	| "textarea";

/** An option of a select or multi-select. Without `options` in the meta, an enum's own values are the options. */
export type MetaOption = { label: Text; value: string };

type Common = {
	/** Help text under the field. Not named `description`: Zod's own `description` is a plain string. */
	hint?: Text;
	label: Text;
	showErrors?: ShowErrors;
};

export type TextMeta = Common & { autoComplete?: string; placeholder?: Text };
export type TextareaMeta = Common & { counter?: boolean; placeholder?: Text };
export type PasswordMeta = Common & { autoComplete?: string; placeholder?: Text };
export type NumberMeta = Common & { placeholder?: Text; step?: number };
export type SelectMeta = Common & { options?: readonly MetaOption[]; placeholder?: Text };
export type SwitchMeta = Common;
export type DateMeta = Common & { placeholder?: Text };
export type TagsMeta = Common & { placeholder?: Text; suggestions?: readonly string[] };
export type MultiSelectMeta = Common & { options?: readonly MetaOption[]; placeholder?: Text };
export type ArrayMeta = Common & { addLabel?: Text };
export type GroupMeta = Common;

/** Every key a form schema can carry in its `.meta()`. The helpers in `ui` type the keys each widget accepts. */
export type FormMeta = Partial<Common> & {
	addLabel?: Text;
	autoComplete?: string;
	counter?: boolean;
	options?: readonly MetaOption[];
	placeholder?: Text;
	step?: number;
	suggestions?: readonly string[];
	widget?: FormWidget;
};

const FORM_META_KEYS = [
	"addLabel",
	"autoComplete",
	"counter",
	"hint",
	"label",
	"options",
	"placeholder",
	"showErrors",
	"step",
	"suggestions",
	"widget",
] as const;

/** Only our own keys from a schema's `.meta()`: Zod's `id`, `title` and `description` are ignored. */
export const readFormMeta = (schema: z.ZodType): FormMeta => {
	const raw: Record<string, unknown> = schema.meta() ?? {};
	const picked: Record<string, unknown> = {};
	for (const key of FORM_META_KEYS) {
		if (key in raw) {
			picked[key] = raw[key];
		}
	}
	return picked as FormMeta;
};

// Each helper accepts the schemas whose input suits its widget (so `ui.number(z.string())` fails to compile) and returns the
// same schema with the meta attached. `.meta()` makes a new schema: the source is untouched, and it never copies an `id`.
type TextInput = z.ZodType<unknown, string | undefined>;
type NumberInput = z.ZodType<unknown, number | undefined>;
type BooleanInput = z.ZodType<unknown, boolean | undefined>;
type DateInput = z.ZodType<unknown, Date | undefined>;
type StringListInput = z.ZodType<unknown, readonly string[] | undefined>;
type ListInput = z.ZodType<unknown, readonly unknown[] | undefined>;
type ObjectInput = z.ZodType<unknown, Record<string, unknown> | undefined>;

const attach = <T extends z.ZodType>(schema: T, widget: FormWidget, meta: object): T => schema.meta({ ...meta, widget });

/**
 * Typed form meta for a Zod schema. Use it as the outermost call of a field (`ui.text(z.string().min(1), { label })`):
 * `.meta(x).optional()` loses the meta on the outer schema, while `ui.*` over `.optional()` keeps it where the builder looks.
 */
export const ui = {
	array: <T extends ListInput>(schema: T, meta: ArrayMeta): T => attach(schema, "array", meta),
	date: <T extends DateInput>(schema: T, meta: DateMeta): T => attach(schema, "date", meta),
	datetime: <T extends DateInput>(schema: T, meta: DateMeta): T => attach(schema, "datetime", meta),
	group: <T extends ObjectInput>(schema: T, meta: GroupMeta): T => attach(schema, "group", meta),
	multiSelect: <T extends StringListInput>(schema: T, meta: MultiSelectMeta): T => attach(schema, "multiSelect", meta),
	number: <T extends NumberInput>(schema: T, meta: NumberMeta): T => attach(schema, "number", meta),
	password: <T extends TextInput>(schema: T, meta: PasswordMeta): T => attach(schema, "password", meta),
	select: <T extends TextInput>(schema: T, meta: SelectMeta): T => attach(schema, "select", meta),
	switch: <T extends BooleanInput>(schema: T, meta: SwitchMeta): T => attach(schema, "switch", meta),
	tags: <T extends StringListInput>(schema: T, meta: TagsMeta): T => attach(schema, "tags", meta),
	text: <T extends TextInput>(schema: T, meta: TextMeta): T => attach(schema, "text", meta),
	textarea: <T extends TextInput>(schema: T, meta: TextareaMeta): T => attach(schema, "textarea", meta),
};

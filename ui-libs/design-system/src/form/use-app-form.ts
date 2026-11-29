import { createFormHook } from "@tanstack/react-form";
import { useMemo } from "react";
import type { z } from "zod";
import {
	BoundArrayField,
	BoundDateField,
	BoundDateTimeField,
	BoundMultiSelectField,
	BoundNumberField,
	BoundPasswordField,
	BoundSelectField,
	BoundTagsField,
	BoundTextField,
	BoundToggleField,
} from "./bound-fields";
import { fieldContext, formContext } from "./contexts";
import { FormDialogBound, FormElement, SubmitButton } from "./form-components";
import { FormWizard } from "./form-wizard";
import { schemaDefaults } from "./schema-defaults";

const forms = createFormHook({
	fieldComponents: {
		Array: BoundArrayField,
		Date: BoundDateField,
		DateTime: BoundDateTimeField,
		MultiSelect: BoundMultiSelectField,
		Number: BoundNumberField,
		Password: BoundPasswordField,
		Select: BoundSelectField,
		Tags: BoundTagsField,
		Text: BoundTextField,
		Toggle: BoundToggleField,
	},
	fieldContext,
	formComponents: { Dialog: FormDialogBound, Form: FormElement, SubmitButton, Wizard: FormWizard },
	formContext,
});

const { useAppForm: useBaseAppForm } = forms;
export const { withFieldGroup, withForm } = forms;

const SCHEMAS = new WeakMap<object, z.ZodObject>();

/** The schema a form was built from with `useAppForm({ schema })`, if any. */
export const schemaOfForm = (form: object): z.ZodObject | undefined => SCHEMAS.get(form);

type SchemaFormOptions<S extends z.ZodObject> = {
	/** Overrides the schema's empty values, for example the record being edited. */
	defaultValues?: Partial<z.input<S>>;
	onSubmit?: (args: { formApi: { reset: () => void }; value: z.input<S> }) => unknown;
	/** Validates on every change and gives each field its empty value; `<SchemaFields />` renders it. */
	schema: S;
};

type AnyOptions = { defaultValues?: object; schema?: z.ZodObject };

/** One unconditional hook call, so the schema form and the classic form obey the rules of hooks alike. */
const useAppFormImpl = (options: AnyOptions) => {
	const { schema } = options;
	const emptyValues = useMemo(() => (schema ? schemaDefaults(schema) : undefined), [schema]);
	const { defaultValues, schema: _schema, ...rest } = options;
	const form = useBaseAppForm(
		(schema ? { ...rest, defaultValues: { ...emptyValues, ...defaultValues }, validators: { onChange: schema } } : options) as never
	);
	if (schema) {
		SCHEMAS.set(form, schema);
	}
	return form;
};

/**
 * `useAppForm` is TanStack Form's `useForm` plus the design-system fields (`field.Array` (add, remove and reorder rows), `field.Text`, `field.Password`, `field.MultiSelect`, `field.Tags`, `field.Number`,
 * `field.Select`, `field.Toggle`, `field.Date`, `field.DateTime`) and the form parts `form.Form`, `form.SubmitButton` and `form.Dialog` (a `FormDialog` wired to the form) and `form.Wizard` (a multi-step form that validates one step at a time).
 *
 * Every field takes an optional `showErrors` (`"blur" | "change" | "submit"`): when its error appears. Unset, it shows once the
 * field was touched or a submit was attempted. Pair it with field-level `validators` on `form.AppField` to also choose when
 * the field validates, for example `<form.AppField name="email" validators={{ onBlur: z.email() }}>` with
 * `<field.Text showErrors="blur" />`: validated and shown on blur. Every mode also shows errors after a submit attempt.
 *
 * With a `schema` (a Zod 4 object annotated with `ui.*`) it derives `defaultValues` and `validators: { onChange: schema }`,
 * and `<SchemaFields />` renders the fields: `useAppForm({ schema, onSubmit })`. Without one it is the classic form above.
 */
export const useAppForm = useAppFormImpl as unknown as (<S extends z.ZodObject>(
	options: SchemaFormOptions<S>
) => ReturnType<
	typeof useBaseAppForm<
		z.input<S>,
		undefined,
		S,
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		unknown
	>
>) &
	typeof useBaseAppForm;

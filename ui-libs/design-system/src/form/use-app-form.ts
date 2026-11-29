import { createFormHook } from "@tanstack/react-form";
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

/**
 * `useAppForm` is TanStack Form's `useForm` plus the design-system fields (`field.Array` (add, remove and reorder rows), `field.Text`, `field.Password`, `field.MultiSelect`, `field.Tags`, `field.Number`,
 * `field.Select`, `field.Toggle`, `field.Date`, `field.DateTime`) and the form parts `form.Form`, `form.SubmitButton` and `form.Dialog` (a `FormDialog` wired to the form) and `form.Wizard` (a multi-step form that validates one step at a time).
 *
 * Every field takes an optional `showErrors` (`"blur" | "change" | "submit"`): when its error appears. Unset, it shows once the
 * field was touched or a submit was attempted. Pair it with field-level `validators` on `form.AppField` to also choose when
 * the field validates, for example `<form.AppField name="email" validators={{ onBlur: z.email() }}>` with
 * `<field.Text showErrors="blur" />`: validated and shown on blur. Every mode also shows errors after a submit attempt.
 */
export const { useAppForm, withFieldGroup, withForm } = createFormHook({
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

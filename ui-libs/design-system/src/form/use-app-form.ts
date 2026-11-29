import { createFormHook } from "@tanstack/react-form";
import {
	BoundArrayField,
	BoundDateField,
	BoundDateTimeField,
	BoundNumberField,
	BoundPasswordField,
	BoundSelectField,
	BoundTextField,
	BoundToggleField,
} from "./bound-fields";
import { fieldContext, formContext } from "./contexts";
import { FormDialogBound, FormElement, SubmitButton } from "./form-components";

/**
 * `useAppForm` is TanStack Form's `useForm` plus the design-system fields (`field.Array` (add, remove and reorder rows), `field.Text`, `field.Password`, `field.Number`,
 * `field.Select`, `field.Toggle`, `field.Date`, `field.DateTime`) and the form parts `form.Form`, `form.SubmitButton` and `form.Dialog` (a `FormDialog` wired to the form).
 */
export const { useAppForm, withForm } = createFormHook({
	fieldComponents: {
		Array: BoundArrayField,
		Date: BoundDateField,
		DateTime: BoundDateTimeField,
		Number: BoundNumberField,
		Password: BoundPasswordField,
		Select: BoundSelectField,
		Text: BoundTextField,
		Toggle: BoundToggleField,
	},
	fieldContext,
	formComponents: { Dialog: FormDialogBound, Form: FormElement, SubmitButton },
	formContext,
});

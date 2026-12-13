import { useStore } from "@tanstack/react-form";
import type { ComponentProps, FormEvent } from "react";
import { useCallback } from "react";
import { ActionButton } from "../components/ui/action-button";
import type { FormDialogProps } from "../components/ui/form-dialog";
import { FormDialog } from "../components/ui/form-dialog";
import { useFormContext } from "./contexts";

/** A `<form>` whose submit runs the TanStack form's own `handleSubmit`; native validation is off, the schema decides. */
export const FormElement = (props: Omit<ComponentProps<"form">, "onSubmit">) => {
	const form = useFormContext();
	const handleSubmit = useCallback(
		(event: FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			event.stopPropagation();
			form.handleSubmit();
		},
		[form]
	);

	// `method="post"`: a submit before hydration must never put field values (a password) in the URL.
	return <form method="post" noValidate {...props} onSubmit={handleSubmit} />;
};

/** A submit `ActionButton` that is pending while the form submits. */
export const SubmitButton = (props: Omit<ComponentProps<typeof ActionButton>, "pending" | "type">) => {
	const form = useFormContext();
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

	return <ActionButton {...props} pending={isSubmitting} type="submit" />;
};

/** A `FormDialog` wired to the form: it submits through `handleSubmit` and shows the pending state while `onSubmit` runs. */
export const FormDialogBound = (props: Omit<FormDialogProps, "onSubmit" | "pending">) => {
	const form = useFormContext();
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
	const handleSubmit = useCallback(() => form.handleSubmit(), [form]);

	return <FormDialog {...props} onSubmit={handleSubmit} pending={isSubmitting} />;
};

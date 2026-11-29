import { defineLayout, SchemaFields, ui, useAppForm } from "@gentlemans-stack/design-system/form";
import { z } from "zod";
import { schemaFieldsLabels } from "../../lib/form-labels";
import { requiredText } from "../../lib/form-schemas";
import { useFormDialog } from "../../lib/use-form-dialog";
import { m } from "../../paraglide/messages.js";

const passwordSchema = z.object({
	password: ui.password(requiredText(), { autoComplete: "current-password", label: () => m.account_password_current() }),
});

const layout = defineLayout(passwordSchema, { rows: ["password"] });

type Props = {
	/** Runs with the typed password; a rejection keeps the form filled for a retry. */
	onConfirm: (password: string) => Promise<unknown>;
	submitLabel: string;
	variant?: "default" | "destructive";
};

/** Asks for the current password before a sensitive change (turn on or off two-factor, delete the account). */
export const PasswordConfirmForm = ({ onConfirm, submitLabel, variant = "default" }: Props) => {
	const onSubmit = useFormDialog({ submit: (value: { password: string }) => onConfirm(value.password) });
	const form = useAppForm({ onSubmit, schema: passwordSchema });

	return (
		<form.AppForm>
			<form.Form className="flex flex-col gap-4">
				<SchemaFields labels={schemaFieldsLabels()} layout={layout} />
				<div>
					<form.SubmitButton variant={variant}>{submitLabel}</form.SubmitButton>
				</div>
			</form.Form>
		</form.AppForm>
	);
};

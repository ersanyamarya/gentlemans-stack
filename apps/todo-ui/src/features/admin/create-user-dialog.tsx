import { Button, toast } from "@gentlemans-stack/design-system";
import { defineLayout, SchemaFields, ui, useAppForm } from "@gentlemans-stack/design-system/form";
import { USER_NAME_MAX_LENGTH } from "@gentlemans-stack/workspace-model";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { z } from "zod";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { schemaFieldsLabels } from "../../lib/form-labels";
import { email, password, requiredText } from "../../lib/form-schemas";
import { useFormDialog } from "../../lib/use-form-dialog";
import { m } from "../../paraglide/messages.js";
import { USERS_KEY } from "./use-admin-action";

const createUserSchema = z.object({
	email: ui.text(email(), { label: () => m.admin_users_email() }),
	name: ui.text(requiredText({ max: USER_NAME_MAX_LENGTH }), { label: () => m.admin_users_name() }),
	password: ui.password(password(), { autoComplete: "new-password", label: () => m.admin_create_password() }),
	role: ui.select(z.enum(["admin", "user"]).default("user"), {
		label: () => m.admin_users_role(),
		options: [
			{ label: () => "user", value: "user" },
			{ label: () => "admin", value: "admin" },
		],
	}),
});

type CreateUserInput = z.input<typeof createUserSchema>;

// The keys are sorted alphabetically; the rows keep the order the dialog always had.
const createUserLayout = defineLayout(createUserSchema, { rows: ["name", "email", "password", "role"] });

export const CreateUserDialog = () => {
	const queryClient = useQueryClient();
	const [open, setOpen] = useState(false);
	const create = useMutation({
		mutationFn: (values: { email: string; name: string; password: string; role: "admin" | "user" }) =>
			unwrap(authClient.admin.createUser(values)),
		onSuccess: async () => {
			toast.success(m.admin_create_done());
			setOpen(false);
			await queryClient.invalidateQueries({ queryKey: USERS_KEY });
		},
	});
	// The failure shows as the inline alert below (`create.isError`); the typed values stay for a retry.
	const onSubmit = useFormDialog({
		submit: (value: CreateUserInput) =>
			create.mutateAsync({
				email: value.email.trim(),
				name: value.name.trim(),
				password: value.password,
				role: value.role === "admin" ? "admin" : "user",
			}),
	});
	const form = useAppForm({ onSubmit, schema: createUserSchema });

	// Closing clears the password and drops a failed attempt, as unmounting the old form did.
	const handleOpenChange = useCallback(
		(next: boolean) => {
			setOpen(next);
			create.reset();
			form.reset();
		},
		[create, form]
	);

	return (
		<form.AppForm>
			<form.Dialog
				onOpenChange={handleOpenChange}
				open={open}
				submitLabel={m.admin_create_submit()}
				title={m.admin_create_title()}
				trigger={<Button>{m.admin_create_open()}</Button>}
			>
				<SchemaFields labels={schemaFieldsLabels()} layout={createUserLayout} />
				{create.isError ? (
					<p className="text-destructive text-sm" role="alert">
						{m.admin_create_error()}
					</p>
				) : null}
			</form.Dialog>
		</form.AppForm>
	);
};

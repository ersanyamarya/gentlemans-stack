import { Button, toast } from "@gentlemans-stack/design-system";
import { useAppForm } from "@gentlemans-stack/design-system/form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { z } from "zod";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { passwordVisibilityLabels } from "../../lib/form-labels";
import { email, password, requiredText } from "../../lib/form-schemas";
import { useFormDialog } from "../../lib/use-form-dialog";
import { m } from "../../paraglide/messages.js";
import { USERS_KEY } from "./use-admin-action";

const NAME_MAX_LENGTH = 100;
const PASSWORD_MIN_LENGTH = 8;

const createUserSchema = z.object({
	email: email(),
	name: requiredText({ max: NAME_MAX_LENGTH }),
	password: password({ min: PASSWORD_MIN_LENGTH }),
	role: z.enum(["admin", "user"]),
});

const ROLE_OPTIONS = [
	{ label: "user", value: "user" },
	{ label: "admin", value: "admin" },
];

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
		submit: (value: { email: string; name: string; password: string; role: string }) =>
			create.mutateAsync({
				email: value.email.trim(),
				name: value.name.trim(),
				password: value.password,
				role: value.role === "admin" ? "admin" : "user",
			}),
	});
	const form = useAppForm({
		defaultValues: { email: "", name: "", password: "", role: "user" },
		onSubmit,
		validators: { onChange: createUserSchema },
	});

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
				<form.AppField name="name">
					{(field) => <field.Text label={m.admin_users_name()} maxLength={NAME_MAX_LENGTH} />}
				</form.AppField>
				<form.AppField name="email">{(field) => <field.Text label={m.admin_users_email()} type="email" />}</form.AppField>
				<form.AppField name="password">
					{(field) => (
						<field.Password
							autoComplete="new-password"
							label={m.admin_create_password()}
							visibilityLabels={passwordVisibilityLabels()}
						/>
					)}
				</form.AppField>
				<form.AppField name="role">{(field) => <field.Select label={m.admin_users_role()} options={ROLE_OPTIONS} />}</form.AppField>
				{create.isError ? (
					<p className="text-destructive text-sm" role="alert">
						{m.admin_create_error()}
					</p>
				) : null}
			</form.Dialog>
		</form.AppForm>
	);
};

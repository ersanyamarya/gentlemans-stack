import { toast } from "@gentlemans-stack/design-system";
import { useAppForm } from "@gentlemans-stack/design-system/form";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { passwordVisibilityLabels } from "../../lib/form-labels";
import { password, requiredText } from "../../lib/form-schemas";
import { useFormDialog } from "../../lib/use-form-dialog";
import { m } from "../../paraglide/messages.js";

const PASSWORD_MIN_LENGTH = 8;

const passwordSchema = z
	.object({
		confirmPassword: z.string(),
		currentPassword: requiredText(),
		newPassword: password({ min: PASSWORD_MIN_LENGTH }),
		revokeOtherSessions: z.boolean(),
	})
	.refine((values) => values.newPassword === values.confirmPassword, {
		error: () => m.account_password_mismatch(),
		path: ["confirmPassword"],
	});

const defaultValues = { confirmPassword: "", currentPassword: "", newPassword: "", revokeOtherSessions: true };

export const PasswordForm = () => {
	const change = useMutation({
		mutationFn: (values: { currentPassword: string; newPassword: string; revokeOtherSessions: boolean }) =>
			unwrap(authClient.changePassword(values)),
		onSuccess: () => toast.success(m.account_password_saved()),
	});
	// The failure shows as the inline alert below (`change.isError`); the typed values stay for a retry.
	const onSubmit = useFormDialog({
		submit: (value: typeof defaultValues) =>
			change.mutateAsync({
				currentPassword: value.currentPassword,
				newPassword: value.newPassword,
				revokeOtherSessions: value.revokeOtherSessions,
			}),
	});
	const form = useAppForm({ defaultValues, onSubmit, validators: { onChange: passwordSchema } });

	return (
		<form.AppForm>
			<form.Form className="flex flex-col gap-4">
				<form.AppField name="currentPassword">
					{(field) => (
						<field.Password
							autoComplete="current-password"
							label={m.account_password_current()}
							visibilityLabels={passwordVisibilityLabels()}
						/>
					)}
				</form.AppField>
				<form.AppField name="newPassword">
					{(field) => (
						<field.Password
							autoComplete="new-password"
							label={m.account_password_new()}
							visibilityLabels={passwordVisibilityLabels()}
						/>
					)}
				</form.AppField>
				<form.AppField name="confirmPassword">
					{(field) => (
						<field.Password
							autoComplete="new-password"
							label={m.account_password_confirm()}
							visibilityLabels={passwordVisibilityLabels()}
						/>
					)}
				</form.AppField>
				<form.AppField name="revokeOtherSessions">
					{(field) => <field.Toggle control="switch" label={m.account_password_revoke_others()} />}
				</form.AppField>
				{change.isError ? (
					<p className="text-destructive text-sm" role="alert">
						{m.account_password_error()}
					</p>
				) : null}
				<form.SubmitButton>{m.account_password_submit()}</form.SubmitButton>
			</form.Form>
		</form.AppForm>
	);
};

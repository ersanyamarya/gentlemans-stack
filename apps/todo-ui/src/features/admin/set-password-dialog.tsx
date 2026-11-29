import { useAppForm } from "@gentlemans-stack/design-system/form";
import { useCallback } from "react";
import { z } from "zod";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { passwordVisibilityLabels } from "../../lib/form-labels";
import { password } from "../../lib/form-schemas";
import { useFormDialog } from "../../lib/use-form-dialog";
import { m } from "../../paraglide/messages.js";
import type { UserDialogProps } from "./admin-user";
import { useAdminAction } from "./use-admin-action";

const PASSWORD_MIN_LENGTH = 8;

const setPasswordSchema = z
	.object({ confirmPassword: z.string(), newPassword: password({ min: PASSWORD_MIN_LENGTH }) })
	.refine((values) => values.newPassword === values.confirmPassword, {
		error: () => m.account_password_mismatch(),
		path: ["confirmPassword"],
	});

/** The fields unmount with the dialog, so the password never outlives it. It is never logged. */
export const SetPasswordDialog = ({ onOpenChange, open, user }: UserDialogProps) => {
	const close = useCallback(() => onOpenChange(false), [onOpenChange]);
	const setPassword = useAdminAction({
		mutationFn: (newPassword: string) => unwrap(authClient.admin.setUserPassword({ newPassword, userId: user.id })),
		onDone: close,
		success: m.admin_password_done(),
	});
	const onSubmit = useFormDialog({
		reset: false,
		submit: (value: { confirmPassword: string; newPassword: string }) => setPassword.mutateAsync(value.newPassword),
	});
	const form = useAppForm({
		defaultValues: { confirmPassword: "", newPassword: "" },
		onSubmit,
		validators: { onChange: setPasswordSchema },
	});

	return (
		<form.AppForm>
			<form.Dialog
				onOpenChange={onOpenChange}
				open={open}
				submitLabel={m.admin_password_submit()}
				title={m.admin_password_title({ email: user.email })}
			>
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
			</form.Dialog>
		</form.AppForm>
	);
};

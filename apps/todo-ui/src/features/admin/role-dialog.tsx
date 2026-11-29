import { useAppForm } from "@gentlemans-stack/design-system/form";
import { useCallback } from "react";
import { z } from "zod";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";
import type { UserDialogProps } from "./admin-user";
import { useAdminAction } from "./use-admin-action";

const roleSchema = z.object({ role: z.enum(["admin", "user"]) });

const ROLE_OPTIONS = [
	{ label: "user", value: "user" },
	{ label: "admin", value: "admin" },
];

export const RoleDialog = ({ onOpenChange, open, user }: UserDialogProps) => {
	const close = useCallback(() => onOpenChange(false), [onOpenChange]);
	const setRole = useAdminAction({
		mutationFn: (role: "admin" | "user") => unwrap(authClient.admin.setRole({ role, userId: user.id })),
		onDone: close,
		success: m.admin_role_done(),
	});
	const form = useAppForm({
		defaultValues: { role: user.role === "admin" ? "admin" : "user" },
		onSubmit: async ({ value }) => {
			try {
				await setRole.mutateAsync(value.role === "admin" ? "admin" : "user");
			} catch {
				// `useAdminAction` already toasted the failure; the dialog stays open so the admin can retry.
			}
		},
		validators: { onChange: roleSchema },
	});

	return (
		<form.AppForm>
			<form.Dialog
				onOpenChange={onOpenChange}
				open={open}
				submitLabel={m.admin_role_submit()}
				title={m.admin_role_title({ email: user.email })}
			>
				<form.AppField name="role">{(field) => <field.Select label={m.admin_users_role()} options={ROLE_OPTIONS} />}</form.AppField>
			</form.Dialog>
		</form.AppForm>
	);
};

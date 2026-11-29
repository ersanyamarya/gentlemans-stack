import { ConfirmDialog } from "@gentlemans-stack/design-system";
import { useCallback } from "react";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";
import type { UserDialogProps } from "./admin-user";
import { useAdminAction } from "./use-admin-action";

/** Removing is permanent, so the button stays disabled until the user's email is typed. */
export const RemoveUserDialog = ({ onOpenChange, open, user }: UserDialogProps) => {
	const close = useCallback(() => onOpenChange(false), [onOpenChange]);
	const remove = useAdminAction({
		mutationFn: () => unwrap(authClient.admin.removeUser({ userId: user.id })),
		onDone: close,
		success: m.admin_remove_done(),
	});
	const handleRemove = useCallback(() => remove.mutateAsync(undefined), [remove]);
	const typeToConfirm = { label: m.admin_remove_confirm_label(), value: user.email };

	return (
		<ConfirmDialog
			confirmLabel={m.admin_remove_submit()}
			description={m.admin_remove_description()}
			onConfirm={handleRemove}
			onOpenChange={onOpenChange}
			open={open}
			title={m.admin_remove_title({ email: user.email })}
			typeToConfirm={typeToConfirm}
		/>
	);
};

import { ActionButton, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@gentlemans-stack/design-system";
import { useCallback } from "react";
import { NativeSelect } from "../../components/native-select";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";
import type { UserDialogProps } from "./admin-user";
import { useAdminAction } from "./use-admin-action";

export const RoleDialog = ({ onOpenChange, open, user }: UserDialogProps) => {
	const close = useCallback(() => onOpenChange(false), [onOpenChange]);
	const setRole = useAdminAction({
		mutationFn: (role: "admin" | "user") => unwrap(authClient.admin.setRole({ role, userId: user.id })),
		onDone: close,
		success: m.admin_role_done(),
	});
	const handleSubmit = useCallback(
		(event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			setRole.mutate(new FormData(event.currentTarget).get("role") === "admin" ? "admin" : "user");
		},
		[setRole]
	);

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{m.admin_role_title({ email: user.email })}</DialogTitle>
				</DialogHeader>
				<form className="flex flex-col gap-4" onSubmit={handleSubmit}>
					<NativeSelect aria-label={m.admin_users_role()} defaultValue={user.role === "admin" ? "admin" : "user"} name="role">
						<option value="user">user</option>
						<option value="admin">admin</option>
					</NativeSelect>
					<DialogFooter>
						<ActionButton pending={setRole.isPending} type="submit">
							{m.admin_role_submit()}
						</ActionButton>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
};

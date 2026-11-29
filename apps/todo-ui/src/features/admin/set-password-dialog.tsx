import {
	ActionButton,
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	Input,
	Label,
} from "@gentlemans-stack/design-system";
import { useCallback, useState } from "react";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";
import type { UserDialogProps } from "./admin-user";
import { useAdminAction } from "./use-admin-action";

/** The fields unmount with the dialog, so the password never outlives it. It is never logged. */
export const SetPasswordDialog = ({ onOpenChange, open, user }: UserDialogProps) => {
	const [mismatch, setMismatch] = useState(false);
	const close = useCallback(() => onOpenChange(false), [onOpenChange]);
	const setPassword = useAdminAction({
		mutationFn: (newPassword: string) => unwrap(authClient.admin.setUserPassword({ newPassword, userId: user.id })),
		onDone: close,
		success: m.admin_password_done(),
	});
	const handleSubmit = useCallback(
		(event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			const form = new FormData(event.currentTarget);
			const newPassword = String(form.get("newPassword"));
			if (newPassword !== String(form.get("confirmPassword"))) {
				setMismatch(true);
				return;
			}
			setMismatch(false);
			setPassword.mutate(newPassword);
		},
		[setPassword]
	);

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{m.admin_password_title({ email: user.email })}</DialogTitle>
				</DialogHeader>
				<form className="flex flex-col gap-4" onSubmit={handleSubmit}>
					<div className="flex flex-col gap-2">
						<Label htmlFor="admin-password-new">{m.account_password_new()}</Label>
						<Input autoComplete="new-password" id="admin-password-new" minLength={8} name="newPassword" required type="password" />
					</div>
					<div className="flex flex-col gap-2">
						<Label htmlFor="admin-password-confirm">{m.account_password_confirm()}</Label>
						<Input
							autoComplete="new-password"
							id="admin-password-confirm"
							minLength={8}
							name="confirmPassword"
							required
							type="password"
						/>
					</div>
					{mismatch ? (
						<p className="text-destructive text-sm" role="alert">
							{m.account_password_mismatch()}
						</p>
					) : null}
					<DialogFooter>
						<ActionButton pending={setPassword.isPending} type="submit">
							{m.admin_password_submit()}
						</ActionButton>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
};

import { ActionButton, Input, Label, Switch, toast } from "@gentlemans-stack/design-system";
import { useMutation } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";

export const PasswordForm = () => {
	const [revokeOtherSessions, setRevokeOtherSessions] = useState(true);
	const [mismatch, setMismatch] = useState(false);
	const change = useMutation({
		mutationFn: (values: { currentPassword: string; newPassword: string }) =>
			unwrap(authClient.changePassword({ ...values, revokeOtherSessions })),
		onSuccess: () => toast.success(m.account_password_saved()),
	});

	const handleSubmit = useCallback(
		(event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			const target = event.currentTarget;
			const form = new FormData(target);
			const newPassword = String(form.get("newPassword"));
			if (newPassword !== String(form.get("confirmPassword"))) {
				setMismatch(true);
				return;
			}
			setMismatch(false);
			change.mutate({ currentPassword: String(form.get("currentPassword")), newPassword }, { onSuccess: () => target.reset() });
		},
		[change]
	);

	return (
		<form className="flex flex-col gap-4" onSubmit={handleSubmit}>
			<div className="flex flex-col gap-2">
				<Label htmlFor="password-current">{m.account_password_current()}</Label>
				<Input autoComplete="current-password" id="password-current" name="currentPassword" required type="password" />
			</div>
			<div className="flex flex-col gap-2">
				<Label htmlFor="password-new">{m.account_password_new()}</Label>
				<Input autoComplete="new-password" id="password-new" minLength={8} name="newPassword" required type="password" />
			</div>
			<div className="flex flex-col gap-2">
				<Label htmlFor="password-confirm">{m.account_password_confirm()}</Label>
				<Input autoComplete="new-password" id="password-confirm" minLength={8} name="confirmPassword" required type="password" />
			</div>
			<div className="flex items-center gap-2">
				<Switch checked={revokeOtherSessions} id="password-revoke" onCheckedChange={setRevokeOtherSessions} />
				<Label htmlFor="password-revoke">{m.account_password_revoke_others()}</Label>
			</div>
			{mismatch ? (
				<p className="text-destructive text-sm" role="alert">
					{m.account_password_mismatch()}
				</p>
			) : null}
			{change.isError ? (
				<p className="text-destructive text-sm" role="alert">
					{m.account_password_error()}
				</p>
			) : null}
			<ActionButton pending={change.isPending} type="submit">
				{m.account_password_submit()}
			</ActionButton>
		</form>
	);
};

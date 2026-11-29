import { toast } from "@gentlemans-stack/design-system";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";
import { AccountBlock } from "./account-section";
import { PasswordConfirmForm } from "./password-confirm-form";

export const DeletePanel = () => {
	const navigate = useNavigate();
	const handleConfirm = useCallback(
		async (password: string) => {
			try {
				await unwrap(authClient.deleteUser({ password }));
			} catch (error) {
				toast.error(m.account_delete_error());
				throw error;
			}
			toast.success(m.account_delete_done());
			await navigate({ to: "/" });
		},
		[navigate]
	);

	return (
		<AccountBlock description={m.account_delete_description()} title={m.account_delete_title()}>
			<div className="rounded-lg border border-destructive/40 bg-destructive-container/40 p-5">
				<PasswordConfirmForm onConfirm={handleConfirm} submitLabel={m.account_delete_submit()} variant="destructive" />
			</div>
		</AccountBlock>
	);
};

import {
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	toast,
} from "@gentlemans-stack/design-system";
import { useMutation } from "@tanstack/react-query";
import { useCallback } from "react";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";
import { localizeHref } from "../../paraglide/runtime.js";
import type { UserDialogProps } from "./admin-user";

/** A full page load, so nothing cached for the admin (queries, the route context's role) is shown to the impersonated user. */
export const ImpersonateDialog = ({ onOpenChange, open, user }: UserDialogProps) => {
	const impersonate = useMutation({
		mutationFn: () => unwrap(authClient.admin.impersonateUser({ userId: user.id })),
		onError: () => toast.error(m.admin_action_error()),
		onSuccess: () => window.location.assign(localizeHref("/dashboard")),
	});
	const handleImpersonate = useCallback(() => impersonate.mutate(), [impersonate]);

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{m.admin_impersonate_title({ email: user.email })}</DialogTitle>
					<DialogDescription>{m.admin_impersonate_description()}</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button disabled={impersonate.isPending} onClick={handleImpersonate}>
						{m.admin_impersonate_submit()}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};

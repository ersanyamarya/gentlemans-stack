import {
	ActionButton,
	Dialog,
	DialogContent,
	DialogDescription,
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

/** Removing is permanent, so the button stays disabled until the user's email is typed. */
export const RemoveUserDialog = ({ onOpenChange, open, user }: UserDialogProps) => {
	const [typed, setTyped] = useState("");
	const close = useCallback(() => onOpenChange(false), [onOpenChange]);
	const remove = useAdminAction({
		mutationFn: () => unwrap(authClient.admin.removeUser({ userId: user.id })),
		onDone: close,
		success: m.admin_remove_done(),
	});
	const handleChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => setTyped(event.target.value), []);
	const handleRemove = useCallback(() => remove.mutateAsync(undefined), [remove]);

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{m.admin_remove_title({ email: user.email })}</DialogTitle>
					<DialogDescription>{m.admin_remove_description()}</DialogDescription>
				</DialogHeader>
				<div className="flex flex-col gap-2">
					<Label htmlFor="remove-confirm">{m.admin_remove_confirm_label()}</Label>
					<Input id="remove-confirm" onChange={handleChange} value={typed} />
				</div>
				<DialogFooter>
					<ActionButton disabled={typed !== user.email} onAction={handleRemove} variant="destructive">
						{m.admin_remove_submit()}
					</ActionButton>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};

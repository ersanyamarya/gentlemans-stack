import { ActionButton, Dialog, DialogContent, DialogHeader, DialogTitle, EmptyState, toast } from "@gentlemans-stack/design-system";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";
import { SessionsTable } from "../sessions/sessions-table";
import type { UserDialogProps } from "./admin-user";

export const UserSessionsDialog = ({ onOpenChange, open, user }: UserDialogProps) => {
	const queryClient = useQueryClient();
	const key = ["admin", "user-sessions", user.id];
	const sessions = useQuery({
		enabled: open,
		queryFn: () => unwrap(authClient.admin.listUserSessions({ userId: user.id })),
		queryKey: key,
	});
	const onSuccess = async () => {
		toast.success(m.account_sessions_revoked());
		await queryClient.invalidateQueries({ queryKey: key });
	};
	const revokeOne = useMutation({
		mutationFn: (sessionToken: string) => unwrap(authClient.admin.revokeUserSession({ sessionToken })),
		onSuccess,
	});
	const revokeAll = useMutation({
		mutationFn: () => unwrap(authClient.admin.revokeUserSessions({ userId: user.id })),
		onSuccess,
	});
	const handleRevokeAll = useCallback(() => revokeAll.mutateAsync(), [revokeAll]);
	const rows = sessions.data?.sessions ?? [];

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle>{m.admin_sessions_title({ email: user.email })}</DialogTitle>
				</DialogHeader>
				{sessions.isPending ? <p className="text-muted-foreground">{m.account_sessions_loading()}</p> : null}
				{sessions.isError ? <p className="text-destructive">{m.account_sessions_error()}</p> : null}
				{sessions.data && rows.length === 0 ? <EmptyState title={m.account_sessions_empty()} /> : null}
				{rows.length > 0 ? (
					<>
						<SessionsTable onRevoke={revokeOne.mutateAsync} sessions={rows} />
						<div>
							<ActionButton
								confirm={{
									cancelLabel: m.common_cancel(),
									confirmLabel: m.admin_sessions_revoke_all(),
									description: m.admin_sessions_revoke_all_description(),
									title: m.admin_sessions_revoke_all_title(),
								}}
								onAction={handleRevokeAll}
								variant="destructive"
							>
								{m.admin_sessions_revoke_all()}
							</ActionButton>
						</div>
					</>
				) : null}
			</DialogContent>
		</Dialog>
	);
};

import {
	ActionButton,
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	toast,
} from "@gentlemans-stack/design-system";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { describeDevice } from "../../lib/device";
import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";
import type { UserDialogProps } from "./admin-user";

type UserSession = {
	createdAt: Date | string;
	expiresAt: Date | string;
	id: string;
	ipAddress?: string | null;
	token: string;
	userAgent?: string | null;
};

const formatDate = (value: Date | string) => new Date(value).toLocaleString(getLocale());

const SessionRow = ({ onRevoke, session }: { onRevoke: (token: string) => Promise<unknown>; session: UserSession }) => {
	// The token only identifies the session to revoke it; it is never rendered.
	const handleConfirm = useCallback(() => onRevoke(session.token), [onRevoke, session.token]);
	return (
		<TableRow>
			<TableCell>{describeDevice(session.userAgent)}</TableCell>
			<TableCell>{session.ipAddress ?? "-"}</TableCell>
			<TableCell>{formatDate(session.createdAt)}</TableCell>
			<TableCell>{formatDate(session.expiresAt)}</TableCell>
			<TableCell>
				<ActionButton
					confirm={{
						cancelLabel: m.common_cancel(),
						confirmLabel: m.account_sessions_revoke(),
						description: m.account_sessions_revoke_description(),
						title: m.account_sessions_revoke_title(),
					}}
					onAction={handleConfirm}
					size="sm"
					variant="outline"
				>
					{m.account_sessions_revoke()}
				</ActionButton>
			</TableCell>
		</TableRow>
	);
};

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
				{sessions.data && rows.length === 0 ? <p className="text-muted-foreground">{m.account_sessions_empty()}</p> : null}
				{rows.length > 0 ? (
					<>
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>{m.account_sessions_device()}</TableHead>
									<TableHead>{m.account_sessions_ip()}</TableHead>
									<TableHead>{m.account_sessions_created()}</TableHead>
									<TableHead>{m.account_sessions_expires()}</TableHead>
									<TableHead />
								</TableRow>
							</TableHeader>
							<TableBody>
								{rows.map((session) => (
									<SessionRow key={session.id} onRevoke={revokeOne.mutateAsync} session={session} />
								))}
							</TableBody>
						</Table>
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

import {
	ActionButton,
	Badge,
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

const SESSIONS_KEY = ["account", "sessions"];

const formatDate = (value: Date | string) => new Date(value).toLocaleString(getLocale());

type SessionRowProps = {
	isCurrent: boolean;
	onRevoke: (token: string) => Promise<unknown>;
	session: {
		createdAt: Date | string;
		expiresAt: Date | string;
		id: string;
		ipAddress?: string | null;
		token: string;
		userAgent?: string | null;
	};
};

const SessionRow = ({ isCurrent, onRevoke, session }: SessionRowProps) => {
	const handleConfirm = useCallback(() => onRevoke(session.token), [onRevoke, session.token]);

	return (
		<TableRow>
			<TableCell className="flex items-center gap-2">
				{describeDevice(session.userAgent)}
				{isCurrent ? <Badge>{m.account_sessions_current()}</Badge> : null}
			</TableCell>
			<TableCell>{session.ipAddress ?? "-"}</TableCell>
			<TableCell>{formatDate(session.createdAt)}</TableCell>
			<TableCell>{formatDate(session.expiresAt)}</TableCell>
			<TableCell>
				{isCurrent ? null : (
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
				)}
			</TableCell>
		</TableRow>
	);
};

export const SessionList = () => {
	const queryClient = useQueryClient();
	const { data: current } = authClient.useSession();
	const sessions = useQuery({ queryFn: () => unwrap(authClient.listSessions()), queryKey: SESSIONS_KEY });
	const onSuccess = async () => {
		toast.success(m.account_sessions_revoked());
		await queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
	};
	const revokeOne = useMutation({ mutationFn: (token: string) => unwrap(authClient.revokeSession({ token })), onSuccess });
	const revokeOthers = useMutation({ mutationFn: () => unwrap(authClient.revokeOtherSessions()), onSuccess });

	const handleRevokeOthers = useCallback(() => revokeOthers.mutateAsync(), [revokeOthers]);

	if (sessions.isPending) {
		return <p className="text-muted-foreground">{m.account_sessions_loading()}</p>;
	}
	if (sessions.isError) {
		return <p className="text-destructive">{m.account_sessions_error()}</p>;
	}
	if (sessions.data.length === 0) {
		return <p className="text-muted-foreground">{m.account_sessions_empty()}</p>;
	}

	return (
		<div className="flex flex-col gap-4">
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
					{sessions.data.map((session) => (
						// The token only identifies the session to revoke it; it is never rendered.
						<SessionRow
							isCurrent={session.token === current?.session.token}
							key={session.id}
							onRevoke={revokeOne.mutateAsync}
							session={session}
						/>
					))}
				</TableBody>
			</Table>
			<div>
				<ActionButton
					confirm={{
						cancelLabel: m.common_cancel(),
						confirmLabel: m.account_sessions_revoke_others(),
						description: m.account_sessions_revoke_others_description(),
						title: m.account_sessions_revoke_others_title(),
					}}
					onAction={handleRevokeOthers}
					variant="destructive"
				>
					{m.account_sessions_revoke_others()}
				</ActionButton>
			</div>
		</div>
	);
};

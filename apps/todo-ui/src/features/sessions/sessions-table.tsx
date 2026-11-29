import {
	ActionButton,
	Badge,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@gentlemans-stack/design-system";
import { useCallback } from "react";
import { describeDevice } from "../../lib/device";
import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";

type SessionInfo = {
	createdAt: Date | string;
	expiresAt: Date | string;
	id: string;
	ipAddress?: string | null;
	token: string;
	userAgent?: string | null;
};

const formatDate = (value: Date | string) => new Date(value).toLocaleString(getLocale());

type SessionRowProps = { isCurrent: boolean; onRevoke: (token: string) => Promise<unknown>; session: SessionInfo };

const SessionRow = ({ isCurrent, onRevoke, session }: SessionRowProps) => {
	// The token only identifies the session to revoke it; it is never rendered.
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

type SessionsTableProps = {
	/** The signed-in session's token: that row is marked "current" and cannot be revoked here. Omit for another user's sessions. */
	currentToken?: string;
	onRevoke: (token: string) => Promise<unknown>;
	sessions: readonly SessionInfo[];
};

/** A user's sessions with a revoke button per row; shared by the account page and the admin user-sessions dialog. */
export const SessionsTable = ({ currentToken, onRevoke, sessions }: SessionsTableProps) => (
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
			{sessions.map((session) => (
				<SessionRow isCurrent={session.token === currentToken} key={session.id} onRevoke={onRevoke} session={session} />
			))}
		</TableBody>
	</Table>
);

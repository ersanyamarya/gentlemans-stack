import { ActionButton, Button, EmptyState, toast } from "@gentlemans-stack/design-system";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";
import { SessionsTable } from "../sessions/sessions-table";

const SESSIONS_KEY = ["account", "sessions"];
const NOT_FRESH = /not fresh/iu;

/** `onReauth` runs after sign-out when the session is too old to list devices; the page sends the user to the login. */
export const SessionList = ({ onReauth }: { onReauth: () => Promise<unknown> }) => {
	const queryClient = useQueryClient();
	const { data: current } = authClient.useSession();
	const sessions = useQuery({ queryFn: () => unwrap(authClient.listSessions()), queryKey: SESSIONS_KEY, retry: false });
	const onSuccess = async () => {
		toast.success(m.account_sessions_revoked());
		await queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
	};
	const revokeOne = useMutation({ mutationFn: (token: string) => unwrap(authClient.revokeSession({ token })), onSuccess });
	const revokeOthers = useMutation({ mutationFn: () => unwrap(authClient.revokeOtherSessions()), onSuccess });

	const handleRevokeOthers = useCallback(() => revokeOthers.mutateAsync(), [revokeOthers]);
	const handleReauth = useCallback(async () => {
		await authClient.signOut();
		await onReauth();
	}, [onReauth]);

	if (sessions.isPending) {
		return <p className="text-muted-foreground">{m.account_sessions_loading()}</p>;
	}
	if (sessions.isError) {
		// Better Auth lists devices only for a session younger than a day ("Session is not fresh").
		if (NOT_FRESH.test(sessions.error.message)) {
			return (
				<div className="flex flex-col items-start gap-3">
					<p className="max-w-prose text-sm text-pretty">{m.account_sessions_stale()}</p>
					<Button onClick={handleReauth} variant="outline">
						{m.account_sessions_reauth()}
					</Button>
				</div>
			);
		}
		return <p className="text-destructive">{m.account_sessions_error()}</p>;
	}
	if (sessions.data.length === 0) {
		return <EmptyState title={m.account_sessions_empty()} />;
	}

	return (
		<div className="flex flex-col gap-4">
			<SessionsTable currentToken={current?.session.token} onRevoke={revokeOne.mutateAsync} sessions={sessions.data} />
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

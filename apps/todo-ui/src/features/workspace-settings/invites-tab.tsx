import { ActionButton, Button, toast } from "@gentlemans-stack/design-system";
import type { Workspace } from "@gentlemans-stack/workspace-model";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { iamOrpc } from "../../lib/iam-orpc";
import { m } from "../../paraglide/messages.js";
import { InviteDialog } from "./invite-dialog";
import { roleLabel } from "./role-label";
import { showWorkspaceError } from "./workspace-error";

const MS_PER_DAY = 86_400_000;

const InviteRow = ({
	invitation,
	workspaceId,
}: {
	invitation: { email: string; expiresAt: string; id: string; role: Parameters<typeof roleLabel>[0] };
	workspaceId: string;
}) => {
	const queryClient = useQueryClient();
	const revoke = useMutation(
		iamOrpc.invitations.revoke.mutationOptions({
			onError: showWorkspaceError,
			onSuccess: async () => {
				toast.success(m.ws_invites_revoked());
				await queryClient.invalidateQueries({ queryKey: iamOrpc.invitations.key() });
			},
		})
	);
	const handleRevoke = useCallback(
		() => revoke.mutateAsync({ invitationId: invitation.id, workspaceId }),
		[invitation.id, revoke, workspaceId]
	);
	const days = Math.max(1, Math.ceil((new Date(invitation.expiresAt).getTime() - Date.now()) / MS_PER_DAY));

	return (
		<li className="flex items-center gap-4 px-4 py-3">
			<span className="min-w-0 flex-1 truncate font-medium text-sm">{invitation.email}</span>
			<span className="w-24 text-sm">{roleLabel(invitation.role)}</span>
			<span className="w-44 text-muted-foreground text-sm">{m.ws_invites_pending({ days })}</span>
			<ActionButton onAction={handleRevoke} size="sm" variant="outline">
				{m.ws_invites_revoke()}
			</ActionButton>
		</li>
	);
};

export const InvitesTab = ({ workspace }: { workspace: Workspace }) => {
	const invitations = useQuery(iamOrpc.invitations.list.queryOptions({ input: { workspaceId: workspace.id } }));
	const [open, setOpen] = useState(false);
	const handleOpen = useCallback(() => setOpen(true), []);

	return (
		<div className="flex flex-col gap-3">
			<div className="flex justify-end">
				<Button onClick={handleOpen}>
					<Plus />
					{m.ws_invite_button()}
				</Button>
			</div>
			{invitations.data?.length ? (
				<ul className="flex flex-col divide-y rounded-lg border">
					{invitations.data.map((invitation) => (
						<InviteRow invitation={invitation} key={invitation.id} workspaceId={workspace.id} />
					))}
				</ul>
			) : (
				<p className="text-muted-foreground text-sm">{m.ws_invites_empty()}</p>
			)}
			<p className="text-muted-foreground text-sm">{m.ws_invites_note()}</p>
			{open ? <InviteDialog onOpenChange={setOpen} open workspaceId={workspace.id} /> : null}
		</div>
	);
};

import { ActionButton, toast } from "@gentlemans-stack/design-system";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { iamOrpc } from "../../lib/iam-orpc";
import { m } from "../../paraglide/messages.js";
import { roleLabel } from "../workspace-settings/role-label";
import { showWorkspaceError } from "../workspace-settings/workspace-error";
import { useActiveWorkspace } from "./active-workspace";

type MyInvitation = { id: string; role: Parameters<typeof roleLabel>[0]; workspaceName: string };

const InvitationRow = ({ invitation, onJoin }: { invitation: MyInvitation; onJoin: (id: string) => Promise<unknown> }) => {
	const handleJoin = useCallback(() => onJoin(invitation.id), [invitation.id, onJoin]);

	return (
		<li className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
			<span>{m.invite_pending({ role: roleLabel(invitation.role), workspace: invitation.workspaceName })}</span>
			<ActionButton onAction={handleJoin} size="sm">
				{m.invite_join()}
			</ActionButton>
		</li>
	);
};

/** Invitations addressed to the signed-in user's email, shown at the top of the dashboard until they join. */
export const PendingInvitations = () => {
	const queryClient = useQueryClient();
	const { setActiveId } = useActiveWorkspace();
	const invitations = useQuery(iamOrpc.invitations.listMine.queryOptions());
	const accept = useMutation(
		iamOrpc.invitations.acceptMine.mutationOptions({
			onError: showWorkspaceError,
			onSuccess: async (workspace) => {
				await queryClient.invalidateQueries({ queryKey: iamOrpc.key() });
				setActiveId(workspace.id);
				toast.success(m.invite_joined({ workspace: workspace.name }));
			},
		})
	);
	const handleJoin = useCallback((invitationId: string) => accept.mutateAsync({ invitationId }), [accept]);

	if (!invitations.data?.length) {
		return null;
	}

	return (
		<section aria-label={m.invite_pending_title()} className="flex flex-col rounded-lg border bg-card shadow-xs">
			<h2 className="border-b px-4 py-2 font-medium text-sm">{m.invite_pending_title()}</h2>
			<ul className="flex flex-col divide-y">
				{invitations.data.map((invitation) => (
					<InvitationRow invitation={invitation} key={invitation.id} onJoin={handleJoin} />
				))}
			</ul>
		</section>
	);
};

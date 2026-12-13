import { ActionButton, Button, EmptyState, toast } from "@gentlemans-stack/design-system";
import type { ColumnDef } from "@gentlemans-stack/design-system/data-table";
import { DataTable } from "@gentlemans-stack/design-system/data-table";
import type { Workspace } from "@gentlemans-stack/workspace-model";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { iamOrpc } from "../../lib/iam-orpc";
import { m } from "../../paraglide/messages.js";
import { InviteDialog } from "./invite-dialog";
import { roleLabel } from "./role-label";
import { showWorkspaceError } from "./workspace-error";

const MS_PER_DAY = 86_400_000;

const invitationId = (invitation: { id: string }) => invitation.id;

type Invitation = { email: string; expiresAt: string; id: string; role: Parameters<typeof roleLabel>[0] };

const daysLeft = (invitation: Invitation) =>
	Math.max(1, Math.ceil((new Date(invitation.expiresAt).getTime() - Date.now()) / MS_PER_DAY));

const RevokeCell = ({ invitation, workspaceId }: { invitation: Invitation; workspaceId: string }) => {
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

	return (
		<ActionButton onAction={handleRevoke} size="sm" variant="outline">
			{m.ws_invites_revoke()}
		</ActionButton>
	);
};

const columnsFor = (workspaceId: string): ColumnDef<Invitation>[] => [
	{
		accessorKey: "email",
		cell: ({ row }) => <span className="font-medium">{row.original.email}</span>,
		header: () => m.ws_col_email(),
	},
	{ accessorFn: (invitation) => roleLabel(invitation.role), header: () => m.ws_col_role(), id: "role" },
	{
		accessorFn: (invitation) => daysLeft(invitation),
		cell: ({ row }) => <span className="text-muted-foreground">{m.ws_invites_pending({ days: daysLeft(row.original) })}</span>,
		header: () => m.ws_col_status(),
		id: "status",
	},
	{
		cell: ({ row }) => <RevokeCell invitation={row.original} workspaceId={workspaceId} />,
		enableSorting: false,
		header: () => null,
		id: "actions",
	},
];

export const InvitesTab = ({ workspace }: { workspace: Workspace }) => {
	const invitations = useQuery(iamOrpc.invitations.list.queryOptions({ input: { workspaceId: workspace.id } }));
	const [open, setOpen] = useState(false);
	const handleOpen = useCallback(() => setOpen(true), []);
	const columns = useMemo(() => columnsFor(workspace.id), [workspace.id]);
	const filter = { label: m.ws_filter_invites() };

	return (
		<div className="flex flex-col gap-3">
			<div className="flex justify-end">
				<Button onClick={handleOpen}>
					<Plus />
					{m.ws_invite_button()}
				</Button>
			</div>
			<DataTable
				columns={columns}
				data={invitations.data ?? []}
				emptyState={<EmptyState title={m.ws_invites_empty()} />}
				filter={filter}
				getRowId={invitationId}
			/>
			<p className="text-muted-foreground text-sm">{m.ws_invites_note()}</p>
			{open ? <InviteDialog onOpenChange={setOpen} open workspaceId={workspace.id} /> : null}
		</div>
	);
};

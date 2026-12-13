import { ActionButton, Avatar, AvatarFallback, Badge, SelectField, toast } from "@gentlemans-stack/design-system";
import type { ColumnDef } from "@gentlemans-stack/design-system/data-table";
import { DataTable } from "@gentlemans-stack/design-system/data-table";
import type { Workspace, WorkspaceRole } from "@gentlemans-stack/workspace-model";
import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useCallback, useMemo } from "react";
import { iamOrpc } from "../../lib/iam-orpc";
import { m } from "../../paraglide/messages.js";
import { roleLabel } from "./role-label";
import { useWorkspaceAccess } from "./use-workspace-access";
import { showWorkspaceError } from "./workspace-error";

const ASSIGNABLE = ["admin", "member", "viewer"] as const;

const roleOptions = () => ASSIGNABLE.map((value) => ({ label: roleLabel(value), value }));

/** A member, or an invited email that has not joined yet (`pending`; `role` is then the role they were invited with). */
type Member = { email: string; name: string; pending?: true; role: WorkspaceRole; userId: string };

const initialsOf = (member: Member) =>
	(member.name || member.email)
		.split(" ")
		.slice(0, 2)
		.map((part) => part[0]?.toUpperCase())
		.join("");

const useMemberRefresh = () => {
	const queryClient = useQueryClient();
	return useCallback(() => queryClient.invalidateQueries({ queryKey: iamOrpc.key() }), [queryClient]);
};

const MemberCell = ({ member }: { member: Member }) => {
	const { userId } = useWorkspaceAccess();
	const isSelf = member.userId === userId;
	const label = member.name || member.email;

	return (
		<div className="flex items-center gap-3">
			<Avatar className="size-9 rounded-lg">
				<AvatarFallback className="rounded-lg">{initialsOf(member)}</AvatarFallback>
			</Avatar>
			<div className="flex min-w-0 flex-col leading-tight">
				<span className="truncate text-sm font-medium">
					{label} {isSelf ? <span className="text-muted-foreground text-xs font-normal">{m.ws_members_you()}</span> : null}
				</span>
				{member.name ? <span className="text-muted-foreground truncate text-xs">{member.email}</span> : null}
			</div>
		</div>
	);
};

const RoleCell = ({ member, workspaceId }: { member: Member; workspaceId: string }) => {
	const { can, role, userId } = useWorkspaceAccess();
	const refresh = useMemberRefresh();
	const setRole = useMutation(
		iamOrpc.members.setRole.mutationOptions({
			onError: showWorkspaceError,
			onSuccess: async () => {
				toast.success(m.ws_members_role_changed());
				await refresh();
			},
		})
	);
	const isSelf = member.userId === userId;
	// An admin cannot touch an owner; the server refuses it too, so this only avoids offering a control that cannot work.
	const locked = member.role === "owner" && role !== "owner";
	const handleRole = useCallback(
		(value: string) => setRole.mutate({ role: value as (typeof ASSIGNABLE)[number], userId: member.userId, workspaceId }),
		[member.userId, setRole, workspaceId]
	);

	if (member.pending) {
		return (
			<div className="flex items-center gap-2">
				<Badge variant="secondary">{m.ws_members_pending()}</Badge>
				<span className="text-muted-foreground text-xs">{roleLabel(member.role)}</span>
			</div>
		);
	}
	if (member.role === "owner" || !can("member:setRole") || isSelf || locked) {
		return <span className="text-sm">{roleLabel(member.role)}</span>;
	}

	return (
		<div className="w-32">
			<SelectField
				disabled={setRole.isPending}
				hideLabel
				label={m.ws_members_role_of({ name: member.name || member.email })}
				onChange={handleRole}
				options={roleOptions()}
				value={member.role}
				variant="select"
			/>
		</div>
	);
};

const RemoveCell = ({ member, workspaceId }: { member: Member; workspaceId: string }) => {
	const { can, role, userId } = useWorkspaceAccess();
	const refresh = useMemberRefresh();
	const remove = useMutation(
		iamOrpc.members.remove.mutationOptions({
			onError: showWorkspaceError,
			onSuccess: async () => {
				toast.success(m.ws_members_removed());
				await refresh();
			},
		})
	);
	const handleRemove = useCallback(
		() => remove.mutateAsync({ userId: member.userId, workspaceId }),
		[member.userId, remove, workspaceId]
	);
	const label = member.name || member.email;
	const locked = member.role === "owner" && role !== "owner";

	if (member.pending || !can("member:remove") || member.userId === userId || locked || member.role === "owner") {
		return null;
	}

	return (
		<ActionButton
			aria-label={m.ws_members_remove_label({ name: label })}
			confirm={{
				cancelLabel: m.common_cancel(),
				confirmLabel: m.ws_members_remove_submit(),
				description: m.ws_members_remove_description(),
				title: m.ws_members_remove_title({ name: label }),
			}}
			onAction={handleRemove}
			size="icon"
			variant="ghost"
		>
			<Trash2 />
		</ActionButton>
	);
};

const columnsFor = (workspaceId: string): ColumnDef<Member>[] => [
	{
		accessorFn: (member) => `${member.name} ${member.email}`.trim(),
		cell: ({ row }) => <MemberCell member={row.original} />,
		header: () => m.ws_col_member(),
		id: "member",
	},
	{
		accessorFn: (member) => (member.pending ? m.ws_members_pending() : roleLabel(member.role)),
		cell: ({ row }) => <RoleCell member={row.original} workspaceId={workspaceId} />,
		header: () => m.ws_col_role(),
		id: "role",
	},
	{
		cell: ({ row }) => <RemoveCell member={row.original} workspaceId={workspaceId} />,
		enableSorting: false,
		header: () => null,
		id: "actions",
	},
];

const memberId = (member: Member) => member.userId;

export const MembersTab = ({ workspace }: { workspace: Workspace }) => {
	const { can } = useWorkspaceAccess();
	const members = useQuery(iamOrpc.members.list.queryOptions({ input: { workspaceId: workspace.id } }));
	// Only people who may invite can list invitations; everyone else sees the joined members only.
	const invitations = useQuery(
		iamOrpc.invitations.list.queryOptions({ input: can("member:invite") ? { workspaceId: workspace.id } : skipToken })
	);
	const rows = useMemo<Member[]>(
		() => [
			...(members.data ?? []),
			...(invitations.data ?? []).map(
				(invitation): Member => ({
					email: invitation.email,
					name: "",
					pending: true,
					role: invitation.role,
					userId: `invite:${invitation.id}`,
				})
			),
		],
		[invitations.data, members.data]
	);
	const columns = useMemo(() => columnsFor(workspace.id), [workspace.id]);
	const filter = { label: m.ws_filter_members() };

	return (
		<div className="flex flex-col gap-3">
			<DataTable columns={columns} data={rows} filter={filter} getRowId={memberId} />
			<p className="text-muted-foreground text-sm">{m.ws_members_note()}</p>
		</div>
	);
};

import { Avatar, AvatarFallback, Button, toast } from "@gentlemans-stack/design-system";
import type { Workspace, WorkspaceRole } from "@gentlemans-stack/workspace-model";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useCallback } from "react";
import { ConfirmDialog } from "../../components/confirm-dialog";
import { NativeSelect } from "../../components/native-select";
import { iamOrpc } from "../../lib/iam-orpc";
import { m } from "../../paraglide/messages.js";
import { roleLabel } from "./role-label";
import { useWorkspaceAccess } from "./use-workspace-access";
import { showWorkspaceError } from "./workspace-error";

const ASSIGNABLE = ["admin", "member", "viewer"] as const;

type Member = { email: string; name: string; role: WorkspaceRole; userId: string };

const initialsOf = (member: Member) =>
	(member.name || member.email)
		.split(" ")
		.slice(0, 2)
		.map((part) => part[0]?.toUpperCase())
		.join("");

const MemberRow = ({ member, workspaceId }: { member: Member; workspaceId: string }) => {
	const queryClient = useQueryClient();
	const { can, role, userId } = useWorkspaceAccess();
	const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: iamOrpc.key() }), [queryClient]);
	const setRole = useMutation(
		iamOrpc.members.setRole.mutationOptions({
			onError: showWorkspaceError,
			onSuccess: async () => {
				toast.success(m.ws_members_role_changed());
				await refresh();
			},
		})
	);
	const remove = useMutation(
		iamOrpc.members.remove.mutationOptions({
			onError: showWorkspaceError,
			onSuccess: async () => {
				toast.success(m.ws_members_removed());
				await refresh();
			},
		})
	);
	const isSelf = member.userId === userId;
	// An admin cannot touch an owner; the server refuses it too, so this only avoids offering a control that cannot work.
	const locked = member.role === "owner" && role !== "owner";
	const handleRole = useCallback(
		(event: React.ChangeEvent<HTMLSelectElement>) =>
			setRole.mutate({ role: event.target.value as (typeof ASSIGNABLE)[number], userId: member.userId, workspaceId }),
		[member.userId, setRole, workspaceId]
	);
	const handleRemove = useCallback(
		() => remove.mutate({ userId: member.userId, workspaceId }),
		[member.userId, remove, workspaceId]
	);
	const label = member.name || member.email;

	return (
		<li className="flex items-center gap-4 px-4 py-3">
			<Avatar className="size-9 rounded-lg">
				<AvatarFallback className="rounded-lg">{initialsOf(member)}</AvatarFallback>
			</Avatar>
			<div className="flex min-w-0 flex-1 flex-col leading-tight">
				<span className="truncate font-medium text-sm">
					{label} {isSelf ? <span className="font-normal text-muted-foreground text-xs">{m.ws_members_you()}</span> : null}
				</span>
				<span className="truncate text-muted-foreground text-xs">{member.email}</span>
			</div>
			{member.role === "owner" || !can("member:setRole") || isSelf || locked ? (
				<span className="w-32 text-sm">{roleLabel(member.role)}</span>
			) : (
				<NativeSelect
					aria-label={m.ws_members_role_of({ name: label })}
					className="w-32"
					disabled={setRole.isPending}
					onChange={handleRole}
					value={member.role}
				>
					{ASSIGNABLE.map((value) => (
						<option key={value} value={value}>
							{roleLabel(value)}
						</option>
					))}
				</NativeSelect>
			)}
			{can("member:remove") && !isSelf && !locked && member.role !== "owner" ? (
				<ConfirmDialog
					confirmLabel={m.ws_members_remove_submit()}
					description={m.ws_members_remove_description()}
					onConfirm={handleRemove}
					title={m.ws_members_remove_title({ name: label })}
				>
					<Button aria-label={m.ws_members_remove_label({ name: label })} size="icon" variant="ghost">
						<Trash2 />
					</Button>
				</ConfirmDialog>
			) : (
				<span className="size-9" />
			)}
		</li>
	);
};

export const MembersTab = ({ workspace }: { workspace: Workspace }) => {
	const members = useQuery(iamOrpc.members.list.queryOptions({ input: { workspaceId: workspace.id } }));

	return (
		<div className="flex flex-col gap-3">
			<ul className="flex flex-col divide-y rounded-lg border">
				{members.data?.map((member) => (
					<MemberRow key={member.userId} member={member} workspaceId={workspace.id} />
				))}
			</ul>
			<p className="text-muted-foreground text-sm">{m.ws_members_note()}</p>
		</div>
	);
};

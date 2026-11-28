import {
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	Input,
	Label,
	toast,
} from "@gentlemans-stack/design-system";
import type { Workspace } from "@gentlemans-stack/workspace-model";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { ConfirmDialog } from "../../components/confirm-dialog";
import { NativeSelect } from "../../components/native-select";
import { iamOrpc } from "../../lib/iam-orpc";
import { m } from "../../paraglide/messages.js";
import { useWorkspaceAccess } from "./use-workspace-access";
import { showWorkspaceError } from "./workspace-error";

const useRefresh = () => {
	const queryClient = useQueryClient();
	return useCallback(() => queryClient.invalidateQueries({ queryKey: iamOrpc.key() }), [queryClient]);
};

const NameCard = ({ workspace }: { workspace: Workspace }) => {
	const refresh = useRefresh();
	const { can } = useWorkspaceAccess();
	const [name, setName] = useState(workspace.name);
	const rename = useMutation(
		iamOrpc.workspaces.update.mutationOptions({
			onError: showWorkspaceError,
			onSuccess: async () => {
				toast.success(m.ws_name_saved());
				await refresh();
			},
		})
	);
	const handleChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => setName(event.target.value), []);
	const handleSubmit = useCallback(
		(event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			rename.mutate({ name: name.trim(), workspaceId: workspace.id });
		},
		[name, rename, workspace.id]
	);
	const editable = can("workspace:update");

	return (
		<section aria-label={m.ws_name_title()} className="flex flex-col gap-3 rounded-lg border p-5">
			<div className="flex flex-col gap-0.5">
				<h2 className="font-semibold text-base">{m.ws_name_title()}</h2>
				<p className="text-muted-foreground text-sm">{m.ws_name_description()}</p>
			</div>
			<form className="flex gap-2" onSubmit={handleSubmit}>
				<Input aria-label={m.ws_name_title()} disabled={!editable} maxLength={100} onChange={handleChange} value={name} />
				{editable ? (
					<Button disabled={!name.trim() || name.trim() === workspace.name || rename.isPending} type="submit">
						{m.ws_name_save()}
					</Button>
				) : null}
			</form>
		</section>
	);
};

const TransferCard = ({ workspace }: { workspace: Workspace }) => {
	const refresh = useRefresh();
	const { userId } = useWorkspaceAccess();
	const members = useQuery(iamOrpc.members.list.queryOptions({ input: { workspaceId: workspace.id } }));
	const [target, setTarget] = useState("");
	const transfer = useMutation(
		iamOrpc.workspaces.transferOwner.mutationOptions({
			onError: showWorkspaceError,
			onSuccess: async () => {
				toast.success(m.ws_transfer_done());
				setTarget("");
				await refresh();
			},
		})
	);
	const candidates = (members.data ?? []).filter((member) => member.userId !== userId);
	const chosen = candidates.find((member) => member.userId === target);
	const handleChange = useCallback((event: React.ChangeEvent<HTMLSelectElement>) => setTarget(event.target.value), []);
	const handleConfirm = useCallback(
		() => transfer.mutate({ userId: target, workspaceId: workspace.id }),
		[target, transfer, workspace.id]
	);

	return (
		<section aria-label={m.ws_transfer_title()} className="flex flex-col gap-3 rounded-lg border p-5">
			<div className="flex flex-col gap-0.5">
				<h2 className="font-semibold text-base">{m.ws_transfer_title()}</h2>
				<p className="text-muted-foreground text-sm">{m.ws_transfer_description()}</p>
			</div>
			<div className="flex gap-2">
				<NativeSelect aria-label={m.ws_transfer_title()} className="flex-1" onChange={handleChange} value={target}>
					<option value="">{m.ws_transfer_placeholder()}</option>
					{candidates.map((member) => (
						<option key={member.userId} value={member.userId}>
							{member.name || member.email}
						</option>
					))}
				</NativeSelect>
				<ConfirmDialog
					confirmLabel={m.ws_transfer_submit()}
					description={m.ws_transfer_confirm_description()}
					onConfirm={handleConfirm}
					title={m.ws_transfer_confirm_title({ name: chosen?.name || chosen?.email || "" })}
				>
					<Button disabled={!target || transfer.isPending} variant="outline">
						{m.ws_transfer_submit()}
					</Button>
				</ConfirmDialog>
			</div>
		</section>
	);
};

const DeleteDialog = ({
	onOpenChange,
	open,
	workspace,
}: {
	onOpenChange: (open: boolean) => void;
	open: boolean;
	workspace: Workspace;
}) => {
	const refresh = useRefresh();
	const [typed, setTyped] = useState("");
	const remove = useMutation(
		iamOrpc.workspaces.delete.mutationOptions({
			onError: showWorkspaceError,
			onSuccess: async () => {
				toast.success(m.ws_delete_done());
				onOpenChange(false);
				await refresh();
			},
		})
	);
	const handleChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => setTyped(event.target.value), []);
	const handleDelete = useCallback(() => remove.mutate({ workspaceId: workspace.id }), [remove, workspace.id]);

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{m.ws_delete_dialog_title({ name: workspace.name })}</DialogTitle>
					<DialogDescription>{m.ws_delete_dialog_description()}</DialogDescription>
				</DialogHeader>
				<div className="flex flex-col gap-2">
					<Label htmlFor="workspace-delete-confirm">{m.ws_delete_confirm_label()}</Label>
					<Input id="workspace-delete-confirm" onChange={handleChange} value={typed} />
				</div>
				<DialogFooter>
					<Button disabled={typed !== workspace.name || remove.isPending} onClick={handleDelete} variant="destructive">
						{m.ws_delete_submit()}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};

const DeleteCard = ({ workspace }: { workspace: Workspace }) => {
	const [open, setOpen] = useState(false);
	const handleOpen = useCallback(() => setOpen(true), []);

	return (
		<section
			aria-label={m.ws_delete_title()}
			className="flex items-center justify-between gap-6 rounded-lg border border-destructive/40 bg-destructive-container p-5"
		>
			<div className="flex flex-col gap-0.5">
				<h2 className="font-semibold text-base">{m.ws_delete_title()}</h2>
				<p className="text-muted-foreground text-sm">{m.ws_delete_description()}</p>
			</div>
			<Button onClick={handleOpen} variant="destructive">
				{m.ws_delete_submit()}
			</Button>
			{open ? <DeleteDialog onOpenChange={setOpen} open workspace={workspace} /> : null}
		</section>
	);
};

export const GeneralTab = ({ workspace }: { workspace: Workspace }) => {
	const { can } = useWorkspaceAccess();

	return (
		<div className="flex flex-col gap-4">
			<NameCard key={workspace.id} workspace={workspace} />
			{can("workspace:transferOwner") ? <TransferCard workspace={workspace} /> : null}
			{can("workspace:delete") ? <DeleteCard workspace={workspace} /> : null}
		</div>
	);
};

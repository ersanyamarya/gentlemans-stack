import { ActionButton, Button, ConfirmDialog, Input, SelectField, toast } from "@gentlemans-stack/design-system";
import type { Workspace } from "@gentlemans-stack/workspace-model";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { iamClient, iamOrpc } from "../../lib/iam-orpc";
import { m } from "../../paraglide/messages.js";
import { useChangeKey } from "../workspaces/use-change-key";
import { useWorkspaceAccess } from "./use-workspace-access";
import { isVersionOutdated, showWorkspaceError } from "./workspace-error";

const useRefresh = () => {
	const queryClient = useQueryClient();
	return useCallback(() => queryClient.invalidateQueries({ queryKey: iamOrpc.key() }), [queryClient]);
};

const NameCard = ({ workspace }: { workspace: Workspace }) => {
	const refresh = useRefresh();
	const { can } = useWorkspaceAccess();
	const [name, setName] = useState(workspace.name);
	// The version of the read that filled the field, not the newest one in the cache: a later change must not be overwritten.
	const [version, setVersion] = useState(workspace.version);
	// The name someone else saved, while a refused rename waits for the person to decide.
	const [theirName, setTheirName] = useState<string>();
	const { confirm, keyFor } = useChangeKey();
	const rename = useMutation({
		mutationFn: (input: { name: string; version: number; workspaceId: string }) =>
			iamClient.workspaces.update(input, { context: { idempotencyKey: keyFor(input) } }),
		onError: async (error, { workspaceId }) => {
			if (!isVersionOutdated(error)) {
				showWorkspaceError(error);
				return;
			}
			// Never sent again by itself: read the workspace, keep the typed text, and let the person save again.
			try {
				const current = await iamClient.workspaces.get({ workspaceId });
				setVersion(current.version);
				setTheirName(current.name);
				await refresh();
			} catch (readError) {
				showWorkspaceError(readError);
			}
		},
		onSuccess: async (_answer, { name: sent, workspaceId }) => {
			confirm();
			setTheirName(undefined);
			toast.success(m.ws_name_saved());
			await refresh();
			// A replayed answer can be older than the record, so the field and the version come from a new read.
			const current = await iamClient.workspaces.get({ workspaceId });
			setVersion(current.version);
			setName((typed) => (typed.trim() === sent ? current.name : typed));
		},
	});
	const handleChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => setName(event.target.value), []);
	const handleSubmit = useCallback(
		(event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			rename.mutate({ name: name.trim(), version, workspaceId: workspace.id });
		},
		[name, rename, version, workspace.id]
	);
	const editable = can("workspace:update");

	return (
		<section aria-label={m.ws_name_title()} className="flex flex-col gap-3 rounded-lg border p-5">
			<div className="flex flex-col gap-0.5">
				<h2 className="text-base font-semibold">{m.ws_name_title()}</h2>
				<p className="text-muted-foreground text-sm">{m.ws_name_description()}</p>
			</div>
			<form className="flex gap-2" onSubmit={handleSubmit}>
				<Input aria-label={m.ws_name_title()} disabled={!editable} maxLength={100} onChange={handleChange} value={name} />
				{editable ? (
					<ActionButton disabled={!name.trim() || name.trim() === workspace.name} pending={rename.isPending} type="submit">
						{m.ws_name_save()}
					</ActionButton>
				) : null}
			</form>
			{theirName === undefined ? null : (
				<p className="text-destructive text-sm" role="alert">
					{m.ws_name_outdated({ name: theirName })}
				</p>
			)}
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
	const handleConfirm = useCallback(
		() => transfer.mutateAsync({ userId: target, workspaceId: workspace.id }),
		[target, transfer, workspace.id]
	);

	return (
		<section aria-label={m.ws_transfer_title()} className="flex flex-col gap-3 rounded-lg border p-5">
			<div className="flex flex-col gap-0.5">
				<h2 className="text-base font-semibold">{m.ws_transfer_title()}</h2>
				<p className="text-muted-foreground text-sm">{m.ws_transfer_description()}</p>
			</div>
			<div className="flex gap-2">
				<div className="flex-1">
					<SelectField
						hideLabel
						label={m.ws_transfer_title()}
						onChange={setTarget}
						options={candidates.map((member) => ({ label: member.name || member.email, value: member.userId }))}
						placeholder={m.ws_transfer_placeholder()}
						value={target}
						variant="select"
					/>
				</div>
				<ActionButton
					confirm={{
						cancelLabel: m.common_cancel(),
						confirmLabel: m.ws_transfer_submit(),
						description: m.ws_transfer_confirm_description(),
						title: m.ws_transfer_confirm_title({ name: chosen?.name || chosen?.email || "" }),
					}}
					disabled={!target}
					onAction={handleConfirm}
					variant="outline"
				>
					{m.ws_transfer_submit()}
				</ActionButton>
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
	const handleDelete = useCallback(() => remove.mutateAsync({ workspaceId: workspace.id }), [remove, workspace.id]);
	const typeToConfirm = { label: m.ws_delete_confirm_label(), value: workspace.name };

	return (
		<ConfirmDialog
			confirmLabel={m.ws_delete_submit()}
			description={m.ws_delete_dialog_description()}
			onConfirm={handleDelete}
			onOpenChange={onOpenChange}
			open={open}
			title={m.ws_delete_dialog_title({ name: workspace.name })}
			typeToConfirm={typeToConfirm}
		/>
	);
};

const DeleteCard = ({ workspace }: { workspace: Workspace }) => {
	const [open, setOpen] = useState(false);
	const handleOpen = useCallback(() => setOpen(true), []);

	return (
		<section
			aria-label={m.ws_delete_title()}
			className="border-destructive/40 bg-destructive-container flex items-center justify-between gap-6 rounded-lg border p-5"
		>
			<div className="flex flex-col gap-0.5">
				<h2 className="text-base font-semibold">{m.ws_delete_title()}</h2>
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

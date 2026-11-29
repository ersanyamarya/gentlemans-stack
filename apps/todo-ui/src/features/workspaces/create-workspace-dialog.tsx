import {
	ActionButton,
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
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { iamOrpc } from "../../lib/iam-orpc";
import { m } from "../../paraglide/messages.js";
import { useActiveWorkspace } from "./active-workspace";

export const CreateWorkspaceDialog = ({ onOpenChange, open }: { onOpenChange: (open: boolean) => void; open: boolean }) => {
	const queryClient = useQueryClient();
	const { setActiveId } = useActiveWorkspace();
	const [name, setName] = useState("");
	const create = useMutation(
		iamOrpc.workspaces.create.mutationOptions({
			onError: () => toast.error(m.workspace_create_error()),
			onSuccess: async (workspace) => {
				await queryClient.invalidateQueries({ queryKey: iamOrpc.workspaces.listMine.key() });
				setActiveId(workspace.id);
				setName("");
				onOpenChange(false);
			},
		})
	);
	const handleChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => setName(event.target.value), []);
	const handleSubmit = useCallback(
		(event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			if (name.trim()) {
				create.mutate({ name: name.trim() });
			}
		},
		[create, name]
	);

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				<form className="flex flex-col gap-4" onSubmit={handleSubmit}>
					<DialogHeader>
						<DialogTitle>{m.workspace_create_title()}</DialogTitle>
						<DialogDescription>{m.workspace_create_description()}</DialogDescription>
					</DialogHeader>
					<div className="flex flex-col gap-2">
						<Label htmlFor="workspace-name">{m.workspace_name_label()}</Label>
						<Input id="workspace-name" maxLength={100} onChange={handleChange} value={name} />
					</div>
					<DialogFooter>
						<ActionButton disabled={!name.trim()} pending={create.isPending} type="submit">
							{m.workspace_create_submit()}
						</ActionButton>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
};

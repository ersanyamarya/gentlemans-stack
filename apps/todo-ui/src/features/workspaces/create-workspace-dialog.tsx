import { toast } from "@gentlemans-stack/design-system";
import { useAppForm } from "@gentlemans-stack/design-system/form";
import { WORKSPACE_NAME_MAX_LENGTH } from "@gentlemans-stack/workspace-model";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { workspaceNameSchema } from "../../lib/form-schemas";
import { iamClient, iamOrpc } from "../../lib/iam-orpc";
import { useFormDialog } from "../../lib/use-form-dialog";
import { m } from "../../paraglide/messages.js";
import { useActiveWorkspace } from "./active-workspace";
import { useChangeKey } from "./use-change-key";

const createWorkspaceSchema = z.object({ name: workspaceNameSchema });

export const CreateWorkspaceDialog = ({ onOpenChange, open }: { onOpenChange: (open: boolean) => void; open: boolean }) => {
	const queryClient = useQueryClient();
	const { setActiveId } = useActiveWorkspace();
	const { confirm, keyFor } = useChangeKey();
	const create = useMutation({
		mutationFn: (input: { name: string }) => iamClient.workspaces.create(input, { context: { idempotencyKey: keyFor(input) } }),
		onError: () => toast.error(m.workspace_create_error()),
		onSuccess: async (workspace) => {
			confirm();
			// Read again: a replayed answer can be older than the record.
			await queryClient.invalidateQueries({ queryKey: iamOrpc.workspaces.listMine.key() });
			setActiveId(workspace.id);
			onOpenChange(false);
		},
	});
	const onSubmit = useFormDialog({ submit: (value: { name: string }) => create.mutateAsync({ name: value.name.trim() }) });
	const form = useAppForm({ defaultValues: { name: "" }, onSubmit, validators: { onChange: createWorkspaceSchema } });

	return (
		<form.AppForm>
			<form.Dialog
				description={m.workspace_create_description()}
				onOpenChange={onOpenChange}
				open={open}
				submitLabel={m.workspace_create_submit()}
				title={m.workspace_create_title()}
			>
				<form.AppField name="name">
					{(field) => <field.Text label={m.workspace_name_label()} maxLength={WORKSPACE_NAME_MAX_LENGTH} />}
				</form.AppField>
			</form.Dialog>
		</form.AppForm>
	);
};

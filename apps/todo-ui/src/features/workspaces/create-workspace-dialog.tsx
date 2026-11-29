import { toast } from "@gentlemans-stack/design-system";
import { useAppForm } from "@gentlemans-stack/design-system/form";
import { WORKSPACE_NAME_MAX_LENGTH } from "@gentlemans-stack/workspace-model";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { workspaceNameSchema } from "../../lib/form-schemas";
import { iamOrpc } from "../../lib/iam-orpc";
import { m } from "../../paraglide/messages.js";
import { useActiveWorkspace } from "./active-workspace";

const createWorkspaceSchema = z.object({ name: workspaceNameSchema });

export const CreateWorkspaceDialog = ({ onOpenChange, open }: { onOpenChange: (open: boolean) => void; open: boolean }) => {
	const queryClient = useQueryClient();
	const { setActiveId } = useActiveWorkspace();
	const create = useMutation(
		iamOrpc.workspaces.create.mutationOptions({
			onError: () => toast.error(m.workspace_create_error()),
			onSuccess: async (workspace) => {
				await queryClient.invalidateQueries({ queryKey: iamOrpc.workspaces.listMine.key() });
				setActiveId(workspace.id);
				onOpenChange(false);
			},
		})
	);
	const form = useAppForm({
		defaultValues: { name: "" },
		onSubmit: async ({ formApi, value }) => {
			try {
				await create.mutateAsync({ name: value.name.trim() });
				formApi.reset();
			} catch {
				// `onError` above already toasted the failure; the form stays filled so the user can retry.
			}
		},
		validators: { onChange: createWorkspaceSchema },
	});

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

import {
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	Input,
	toast,
} from "@gentlemans-stack/design-system";
import { useAppForm } from "@gentlemans-stack/design-system/form";
import { INVITABLE_ROLES, INVITE_EMAIL_MAX_LENGTH, type InvitableRole } from "@gentlemans-stack/workspace-model";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { useCallback, useState } from "react";
import { z } from "zod";
import { email } from "../../lib/form-schemas";
import { iamOrpc } from "../../lib/iam-orpc";
import { m } from "../../paraglide/messages.js";
import { localizeHref } from "../../paraglide/runtime.js";
import { roleLabel } from "./role-label";
import { showWorkspaceError } from "./workspace-error";

const inviteSchema = z.object({ email: email({ max: INVITE_EMAIL_MAX_LENGTH }), role: z.enum(INVITABLE_ROLES) });

const roleOptions = () => INVITABLE_ROLES.map((role) => ({ label: roleLabel(role), value: role }));

type Created = { email: string; link: string; role: InvitableRole };

/** The link is built from the token only once, here: IAM stores a hash and cannot show it again. */
const inviteLink = (token: string) => `${window.location.origin}${localizeHref(`/dashboard/invite/${token}`)}`;

export const InviteDialog = ({
	onOpenChange,
	open,
	workspaceId,
}: {
	onOpenChange: (open: boolean) => void;
	open: boolean;
	workspaceId: string;
}) => {
	const queryClient = useQueryClient();
	const [created, setCreated] = useState<Created | null>(null);
	const create = useMutation(
		iamOrpc.invitations.create.mutationOptions({
			onError: showWorkspaceError,
			onSuccess: async (invitation) => {
				setCreated({ email: invitation.email, link: inviteLink(invitation.token), role: invitation.role });
				await queryClient.invalidateQueries({ queryKey: iamOrpc.invitations.key() });
			},
		})
	);
	const form = useAppForm({
		defaultValues: { email: "", role: "member" },
		onSubmit: async ({ value }) => {
			try {
				await create.mutateAsync({ email: value.email.trim(), role: value.role as InvitableRole, workspaceId });
			} catch {
				// `showWorkspaceError` already toasted the failure; the form keeps the typed values for a retry.
			}
		},
		validators: { onChange: inviteSchema },
	});
	const handleCopy = useCallback(async () => {
		if (created) {
			await navigator.clipboard.writeText(created.link);
			toast.success(m.ws_invite_copied());
		}
	}, [created]);
	const handleDone = useCallback(() => onOpenChange(false), [onOpenChange]);

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				{created ? (
					<div className="flex flex-col gap-4">
						<DialogHeader>
							<DialogTitle>{m.ws_invite_ready_title()}</DialogTitle>
							<DialogDescription>
								{m.ws_invite_ready_description({ email: created.email, role: roleLabel(created.role) })}
							</DialogDescription>
						</DialogHeader>
						<div className="flex gap-2">
							<Input aria-label={m.ws_invite_ready_title()} readOnly value={created.link} />
							<Button onClick={handleCopy}>
								<Copy />
								{m.ws_invite_copy()}
							</Button>
						</div>
						<ul className="flex flex-col gap-2 text-muted-foreground text-sm">
							<li className="flex items-center gap-2">
								<Check className="size-4" />
								{m.ws_invite_rule_once()}
							</li>
							<li className="flex items-center gap-2">
								<Check className="size-4" />
								{m.ws_invite_rule_expiry()}
							</li>
							<li className="flex items-center gap-2">
								<Check className="size-4" />
								{m.ws_invite_rule_shown_once()}
							</li>
						</ul>
						<DialogFooter>
							<Button onClick={handleDone} variant="outline">
								{m.ws_invite_done()}
							</Button>
						</DialogFooter>
					</div>
				) : (
					<form.AppForm>
						<form.Form className="flex flex-col gap-4">
							<DialogHeader>
								<DialogTitle>{m.ws_invite_form_title()}</DialogTitle>
								<DialogDescription>{m.ws_invite_form_description()}</DialogDescription>
							</DialogHeader>
							<form.AppField name="email">
								{(field) => (
									<field.Text
										autoComplete="off"
										label={m.ws_invite_email_label()}
										maxLength={INVITE_EMAIL_MAX_LENGTH}
										type="email"
									/>
								)}
							</form.AppField>
							<form.AppField name="role">
								{(field) => <field.Select label={m.ws_invite_role_label()} options={roleOptions()} />}
							</form.AppField>
							<DialogFooter>
								<form.SubmitButton>{m.ws_invite_create()}</form.SubmitButton>
							</DialogFooter>
						</form.Form>
					</form.AppForm>
				)}
			</DialogContent>
		</Dialog>
	);
};
